import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanDescription, parsePost } from "../parse-post";
import { downloadFile, sendMessage, type TgMessage, type TgUpdate } from "./api";

const OUT_OF_STOCK = /^(خلص|خلصت|نفذ|نفذت|#نفذ|sold ?out|out)$/i;
const BACK_IN_STOCK = /^(متاح|رجع|#متاح|available)$/i;

export async function handleUpdate(db: SupabaseClient, update: TgUpdate, siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "") {
  const post = update.channel_post ?? update.edited_channel_post;
  if (post) return handleChannelPost(db, post, Boolean(update.edited_channel_post));
  if (update.message) return handlePrivateMessage(db, update.message, siteUrl);
}

const RESELLER_HELP = [
  "عشان تجيب منتج من أي قناة تليجرام:",
  "اعمل Forward لبوست المنتج (الصور مع الكلام والسعر) هنا للبوت.",
  "البوت هيضيفه لمنتجاتك على الموقع، وانت تحدد سعر البيع وتعمل لينك.",
  "لو القناة مانعة الـ Forward: ابعت صور المنتج هنا واكتب في الكلام الوصف وسعر الجملة.",
].join("\n");

const DEALER_HELP = [
  "لو انت تاجر وعايز تربط قناتك:",
  "1) ضيف البوت ده أدمن في قناة الجملة بتاعتك.",
  "2) انشر في القناة: /link الكود",
  "الكود موجود في لوحة التاجر على الموقع.",
  "ولو منتج خلص: اعمل رد على البوست بكلمة «خلص».",
].join("\n");

async function handlePrivateMessage(db: SupabaseClient, msg: TgMessage, siteUrl: string) {
  if (msg.chat.type !== "private") return;
  const userId = msg.from?.id ?? msg.chat.id;
  const reply = (text: string) => sendMessage(msg.chat.id, text, { reply_to_message_id: msg.message_id }).catch(() => {});
  const text = (msg.text ?? msg.caption ?? "").trim();

  // Reseller links their Telegram account: the site opens t.me/<bot>?start=CODE
  const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-Z0-9]{6,12}))?$/i);
  if (start?.[1]) {
    const { data: reseller } = await db
      .from("profiles")
      .select("id")
      .eq("telegram_link_code", start[1].toUpperCase())
      .eq("role", "reseller")
      .maybeSingle();
    if (!reseller) return reply("الكود ده مش صحيح. افتح الرابط من صفحة المنتجات على الموقع تاني.");
    await db.from("profiles").update({ telegram_user_id: null }).eq("telegram_user_id", userId);
    await db.from("profiles").update({ telegram_user_id: userId }).eq("id", reseller.id);
    return reply(`✅ حسابك اتربط.\n\n${RESELLER_HELP}`);
  }

  const { data: me } = await db
    .from("profiles")
    .select("id")
    .eq("telegram_user_id", userId)
    .eq("role", "reseller")
    .maybeSingle();
  if (!me) {
    return reply(
      ["أهلاً!", "لو انت موزع: اربط حسابك الأول من صفحة «منتجات التجار» على الموقع (زرار «اربط تليجرام»).", "", DEALER_HELP].join("\n"),
    );
  }
  if (!msg.photo?.length) return reply(RESELLER_HELP);
  await importForReseller(db, me.id, msg, siteUrl, reply);
}

/** A reseller forwarded (or sent) a product post: save it as their own product. */
async function importForReseller(
  db: SupabaseClient,
  resellerId: string,
  msg: TgMessage,
  siteUrl: string,
  reply: (text: string) => Promise<unknown>,
) {
  const origin = msg.forward_origin?.type === "channel" ? msg.forward_origin : null;
  const chat = origin?.chat ?? msg.forward_from_chat ?? null;
  const sourceMessageId = origin?.message_id ?? msg.forward_from_message_id ?? null;
  const productLink = (id: string) => `${siteUrl}/reseller/products/${id}`;

  // The channel belongs to a dealer on the platform: point to the catalog product
  if (chat) {
    const { data: dealer } = await db.from("profiles").select("id").eq("telegram_chat_id", chat.id).eq("role", "dealer").maybeSingle();
    if (dealer) {
      if (msg.media_group_id && !msg.caption) return; // reply once per album
      const { data: post } = await db
        .from("telegram_posts")
        .select("id, media_group_id")
        .eq("chat_id", chat.id)
        .eq("message_id", sourceMessageId ?? -1)
        .maybeSingle();
      let product: { id: string } | null = null;
      if (post) {
        const q = db.from("products").select("id").eq("dealer_id", dealer.id).eq("status", "active");
        ({ data: product } = await (post.media_group_id ? q.eq("media_group_id", post.media_group_id) : q.eq("source_post_id", post.id)).maybeSingle());
      }
      return reply(
        product
          ? `التاجر ده موجود على المنصة، والمنتج في الكتالوج:\n${productLink(product.id)}`
          : "القناة دي تبع تاجر موجود على المنصة. دور على المنتج في «منتجات التجار» على الموقع.",
      );
    }
  }

  const largest = msg.photo![msg.photo!.length - 1];
  const imageUrl = await storePhoto(db, `r-${resellerId}`, largest.file_id, largest.file_unique_id);

  let existing: { id: string; images: string[] } | null = null;
  if (msg.media_group_id) {
    const { data } = await db
      .from("products")
      .select("id, images")
      .eq("reseller_id", resellerId)
      .eq("media_group_id", msg.media_group_id)
      .maybeSingle();
    existing = data;
  } else if (chat && sourceMessageId) {
    const { data } = await db
      .from("products")
      .select("id, images")
      .eq("reseller_id", resellerId)
      .eq("source_chat_id", chat.id)
      .eq("source_message_id", sourceMessageId)
      .maybeSingle();
    existing = data;
  }
  if (!existing && chat?.username && sourceMessageId) {
    // Same post imported earlier from the channel link. The link import keeps one id per
    // album, so any photo of the album (ids next to each other) matches it.
    const q = db.from("products").select("id").eq("reseller_id", resellerId).ilike("source_chat_username", chat.username);
    const { data } = await (msg.media_group_id
      ? q.gte("source_message_id", sourceMessageId - 9).lte("source_message_id", sourceMessageId + 9)
      : q.eq("source_message_id", sourceMessageId)
    ).limit(1).maybeSingle();
    if (data) {
      if (!msg.media_group_id || msg.caption) await reply(`المنتج ده عندك بالفعل:\n${productLink(data.id)}`);
      return;
    }
  }

  const caption = msg.caption?.trim() ?? "";
  const parsed = caption ? await parsePost(caption) : null;
  if (parsed && !parsed.is_product && !existing) {
    return reply("البوست ده مش شكله منتج. ابعت بوست فيه صور المنتج وسعره.");
  }
  const fields =
    parsed?.is_product
      ? {
          title: parsed.title || "منتج",
          description: cleanDescription(parsed.description),
          category: parsed.category,
          wholesale_price: parsed.wholesale_price ?? 0,
          suggested_price: parsed.suggested_price,
          sizes: parsed.sizes,
          colors: parsed.colors,
        }
      : {};

  if (existing) {
    const images = existing.images.includes(imageUrl) ? existing.images : [...existing.images, imageUrl];
    await db.from("products").update({ ...fields, images }).eq("id", existing.id);
    if (!msg.media_group_id) await reply(`المنتج ده عندك بالفعل:\n${productLink(existing.id)}`);
    return;
  }

  const row: Record<string, unknown> = {
    reseller_id: resellerId,
    dealer_id: null,
    media_group_id: msg.media_group_id ?? null,
    title: "منتج جديد",
    wholesale_price: 0,
    images: [imageUrl],
    status: "active",
    source_chat_id: chat?.id ?? null,
    source_chat_title: chat?.title ?? null,
    source_chat_username: chat?.username ?? null,
    source_message_id: sourceMessageId,
    source_posted_at: unixToIso(msg.forward_origin?.date ?? msg.forward_date ?? msg.date),
    ...fields,
  };
  const { data: created, error } = await db.from("products").insert(row).select("id").single();
  if (error?.code === "23505" && msg.media_group_id) {
    // Another photo of the same album created it first: append our image
    const { data } = await db
      .from("products")
      .select("id, images")
      .eq("reseller_id", resellerId)
      .eq("media_group_id", msg.media_group_id)
      .single();
    if (data) await db.from("products").update({ ...fields, images: [...data.images, imageUrl] }).eq("id", data.id);
    return;
  }
  if (error) throw error;
  const from = chat?.title ? ` من «${chat.title}»` : "";
  await reply(
    [
      `✅ المنتج اتضاف لمنتجاتك${from}.`,
      "افتح الرابط، راجع سعر الجملة والمقاسات، وحدد سعر البيع عشان تعمل لينك للعميل:",
      productLink(created.id),
    ].join("\n"),
  );
}

async function handleChannelPost(db: SupabaseClient, msg: TgMessage, edited: boolean) {
  const chatId = msg.chat.id;
  const text = (msg.text ?? msg.caption ?? "").trim();

  // 1) Linking: "/link ABCD1234" posted in the channel
  const link = text.match(/^\/link(?:@\w+)?\s+([A-Z0-9]{6,12})$/i);
  if (link) {
    const { data: dealer } = await db
      .from("profiles")
      .select("id")
      .eq("telegram_link_code", link[1].toUpperCase())
      .eq("role", "dealer")
      .maybeSingle();
    if (!dealer) return;
    await db.from("profiles").update({ telegram_chat_id: chatId }).eq("id", dealer.id);
    await sendMessage(chatId, "✅ القناة اتربطت بحسابك. المنتجات الجديدة هتظهر في لوحة التاجر.").catch(() => {});
    return;
  }

  const { data: dealer } = await db.from("profiles").select("id").eq("telegram_chat_id", chatId).maybeSingle();
  if (!dealer) return; // channel not linked

  // 2) Stock updates: reply "خلص" / "متاح" to a product post
  if (msg.reply_to_message && (OUT_OF_STOCK.test(text) || BACK_IN_STOCK.test(text))) {
    const replied = msg.reply_to_message;
    const { data: src } = await db
      .from("telegram_posts")
      .select("id, media_group_id")
      .eq("chat_id", chatId)
      .eq("message_id", replied.message_id)
      .maybeSingle();
    if (!src) return;
    const q = db.from("products").update({ in_stock: BACK_IN_STOCK.test(text) }).eq("dealer_id", dealer.id);
    await (src.media_group_id ? q.eq("media_group_id", src.media_group_id) : q.eq("source_post_id", src.id));
    return;
  }

  // 3) Product posts: need at least one photo
  if (!msg.photo?.length) return;
  const largest = msg.photo[msg.photo.length - 1];

  const { data: saved, error } = await db
    .from("telegram_posts")
    .upsert(
      {
        dealer_id: dealer.id,
        chat_id: chatId,
        message_id: msg.message_id,
        media_group_id: msg.media_group_id ?? null,
        caption: msg.caption ?? null,
        photo_file_ids: [largest.file_id],
      },
      { onConflict: "chat_id,message_id" },
    )
    .select("id")
    .single();
  if (error) throw error;

  const imageUrl = await storePhoto(db, dealer.id, largest.file_id, largest.file_unique_id);

  // Find the product this photo belongs to (same album, or this exact post)
  let existing: { id: string; images: string[] } | null = null;
  if (msg.media_group_id) {
    const { data } = await db
      .from("products")
      .select("id, images")
      .eq("dealer_id", dealer.id)
      .eq("media_group_id", msg.media_group_id)
      .maybeSingle();
    existing = data;
  } else {
    const { data } = await db.from("products").select("id, images").eq("source_post_id", saved.id).maybeSingle();
    existing = data;
  }

  const caption = msg.caption?.trim() ?? "";
  const parsed = caption ? await parsePost(caption) : null;
  if (parsed && !parsed.is_product) return;
  if (parsed) await db.from("telegram_posts").update({ parsed }).eq("id", saved.id);

  const fields = parsed
    ? {
        title: parsed.title || "منتج",
        description: cleanDescription(parsed.description),
        category: parsed.category,
        wholesale_price: parsed.wholesale_price ?? 0,
        suggested_price: parsed.suggested_price,
        sizes: parsed.sizes,
        colors: parsed.colors,
        source_post_id: saved.id,
      }
    : {};

  if (existing) {
    const images = existing.images.includes(imageUrl) ? existing.images : [...existing.images, imageUrl];
    // An edited caption updates details but never re-publishes or changes status
    await db.from("products").update({ ...fields, images }).eq("id", existing.id);
    return;
  }
  if (edited) return;

  // Upsert on the album id so that parallel album updates don't create duplicates
  const row: Record<string, unknown> = {
    dealer_id: dealer.id,
    media_group_id: msg.media_group_id ?? null,
    title: "منتج جديد",
    wholesale_price: 0,
    images: [imageUrl],
    status: "draft" as const,
    source_post_id: saved.id,
    source_posted_at: unixToIso(msg.date),
    ...fields,
  };
  if (msg.media_group_id) {
    const { error: insErr } = await db.from("products").insert(row);
    if (insErr?.code === "23505") {
      // Another photo of the album created it first: append our image
      const { data } = await db
        .from("products")
        .select("id, images")
        .eq("dealer_id", dealer.id)
        .eq("media_group_id", msg.media_group_id)
        .single();
      if (data) await db.from("products").update({ ...fields, images: [...data.images, imageUrl] }).eq("id", data.id);
    } else if (insErr) throw insErr;
  } else {
    const { error: insErr } = await db.from("products").insert(row);
    if (insErr) throw insErr;
  }
}

async function storePhoto(db: SupabaseClient, folder: string, fileId: string, uniqueId: string) {
  const path = `${folder}/${uniqueId}.jpg`;
  const { bytes } = await downloadFile(fileId);
  const { error } = await db.storage
    .from("product-images")
    .upload(path, bytes, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}

function unixToIso(t: number | undefined) {
  return t ? new Date(t * 1000).toISOString() : null;
}
