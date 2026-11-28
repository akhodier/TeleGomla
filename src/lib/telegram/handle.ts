import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanDescription, parsePost } from "../parse-post";
import { downloadFile, sendMessage, type TgMessage, type TgUpdate } from "./api";

const OUT_OF_STOCK = /^(خلص|خلصت|نفذ|نفذت|#نفذ|sold ?out|out)$/i;
const BACK_IN_STOCK = /^(متاح|رجع|#متاح|available)$/i;

export async function handleUpdate(db: SupabaseClient, update: TgUpdate) {
  const post = update.channel_post ?? update.edited_channel_post;
  if (post) return handleChannelPost(db, post, Boolean(update.edited_channel_post));
  if (update.message) return handlePrivateMessage(update.message);
}

async function handlePrivateMessage(msg: TgMessage) {
  if (msg.chat.type !== "private") return;
  await sendMessage(
    msg.chat.id,
    [
      "أهلاً! عشان تربط قناتك:",
      "1) ضيف البوت ده أدمن في قناة الجملة بتاعتك.",
      "2) انشر في القناة: /link الكود",
      "الكود موجود في لوحة التاجر على الموقع.",
      "بعد كده أي بوست فيه صور وسعر هيتحول لمنتج مسودة تقدر تنشره بضغطة.",
      "ولو منتج خلص: اعمل رد على البوست بكلمة «خلص».",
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

async function storePhoto(db: SupabaseClient, dealerId: string, fileId: string, uniqueId: string) {
  const path = `${dealerId}/${uniqueId}.jpg`;
  const { bytes } = await downloadFile(fileId);
  const { error } = await db.storage
    .from("product-images")
    .upload(path, bytes, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}
