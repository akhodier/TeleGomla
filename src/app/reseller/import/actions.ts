"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanDescription, parsePosts } from "@/lib/parse-post";
import { copyImagesToStorage, isTelegramCdn } from "@/lib/images";
import { ChannelPreviewError, channelUsername, fetchChannelPreview } from "@/lib/telegram/channel-preview";
import { newSlug } from "@/lib/slug";

export type ImportState = { error?: string; message?: string } | null;

/** Reads a public channel's recent posts and saves the product posts as drafts for review. */
async function importPosts(resellerId: string, username: string, before?: number) {
  const db = createAdminClient();
  const preview = await fetchChannelPreview(username, before);

  // Older pages have no channel header, so keep the name we already have
  const { data: saved } = await db.from("reseller_channels").select("title, photo_url").eq("reseller_id", resellerId).eq("username", username).maybeSingle();
  const hasHeader = preview.title !== username;
  const title = hasHeader ? preview.title : (saved?.title ?? preview.title);
  await db.from("reseller_channels").upsert(
    {
      reseller_id: resellerId,
      username,
      title,
      photo_url: hasHeader ? preview.photo : (saved?.photo_url ?? preview.photo),
      last_checked_at: new Date().toISOString(),
    },
    { onConflict: "reseller_id,username" },
  );

  const withPhotos = preview.posts.filter((p) => p.images.length && p.images.every(isTelegramCdn));
  const ids = withPhotos.map((p) => p.id);
  const { data: known } = ids.length
    ? await db
        .from("products")
        .select("source_message_id")
        .eq("reseller_id", resellerId)
        .ilike("source_chat_username", username)
        .in("source_message_id", ids)
    : { data: [] };
  const seen = new Set((known ?? []).map((k) => Number(k.source_message_id)));
  const fresh = withPhotos.filter((p) => !seen.has(p.id));

  const parsed = await parsePosts(fresh.map((p) => p.text));
  const rows = fresh
    .map((p, i) => ({ post: p, parsed: parsed[i] }))
    .filter(({ parsed }) => parsed.is_product)
    .map(({ post, parsed }) => ({
      reseller_id: resellerId,
      dealer_id: null,
      title: parsed.title || "منتج",
      description: cleanDescription(parsed.description),
      category: parsed.category,
      wholesale_price: parsed.wholesale_price ?? 0,
      suggested_price: parsed.suggested_price,
      sizes: parsed.sizes,
      colors: parsed.colors,
      images: post.images.slice(0, 10),
      status: "draft" as const,
      source_chat_title: title,
      source_chat_username: username,
      source_message_id: post.id,
      source_posted_at: post.date,
    }));
  let added = 0;
  for (const row of rows) {
    const { error } = await db.from("products").insert(row);
    if (!error) added++;
    else if (error.code !== "23505") console.error("draft insert failed", error);
  }
  const oldest = preview.posts.length ? Math.min(...preview.posts.map((p) => p.id)) : null;
  return {
    added,
    known: seen.size,
    notProducts: fresh.length - rows.length,
    oldest,
    title,
  };
}

function summary(r: Awaited<ReturnType<typeof importPosts>>) {
  const parts = [`من «${r.title}»: ${r.added} منتج جديد للمراجعة`];
  if (r.known) parts.push(`${r.known} موجودين عندك قبل كده`);
  if (r.notProducts) parts.push(`${r.notProducts} بوست مش منتجات`);
  return parts.join(" · ");
}

export async function importChannel(_: ImportState, formData: FormData): Promise<ImportState> {
  const reseller = await requireRole("reseller");
  const username = channelUsername(String(formData.get("link") ?? ""));
  if (!username) {
    return { error: "اللينك مش مفهوم. ابعت لينك قناة عامة زي https://t.me/channel_name. لو القناة خاصة (لينك فيه +) استخدم الـ Forward للبوت." };
  }
  try {
    const r = await importPosts(reseller.id, username);
    revalidatePath("/reseller/import");
    return { message: summary(r) };
  } catch (e) {
    if (e instanceof ChannelPreviewError) return { error: e.message };
    console.error("channel import failed", e);
    return { error: "حصلت مشكلة وإحنا بنقرا القناة. جرب تاني." };
  }
}

/** "Check for new posts" on a saved channel, or page back with `before`. */
export async function refreshChannel(username: string, before: number | null): Promise<ImportState> {
  const reseller = await requireRole("reseller");
  try {
    const r = await importPosts(reseller.id, username, before ?? undefined);
    revalidatePath("/reseller/import");
    return { message: summary(r) };
  } catch (e) {
    if (e instanceof ChannelPreviewError) return { error: e.message };
    console.error("channel refresh failed", e);
    return { error: "حصلت مشكلة وإحنا بنقرا القناة. جرب تاني." };
  }
}

export async function removeChannel(username: string) {
  const reseller = await requireRole("reseller");
  const db = createAdminClient();
  await db.from("reseller_channels").delete().eq("reseller_id", reseller.id).eq("username", username);
  // Drafts nobody reviewed go too; published products stay
  await db.from("products").delete().eq("reseller_id", reseller.id).ilike("source_chat_username", username).eq("status", "draft");
  revalidatePath("/reseller/import");
}

export interface PublishInput {
  title: string;
  description: string;
  wholesale_price: number;
  selling_price: number;
  sizes: string[];
  colors: string[];
}

/** Reseller reviewed a draft and set a selling price: copy its photos, make it live and create the order link. */
export async function publishImport(productId: string, input: PublishInput): Promise<{ slug: string } | { error: string }> {
  const reseller = await requireRole("reseller");
  const db = createAdminClient();
  const { data: product } = await db
    .from("products")
    .select("id, images, status")
    .eq("id", productId)
    .eq("reseller_id", reseller.id)
    .maybeSingle();
  if (!product) return { error: "المنتج مش موجود" };
  const wholesale = Number(input.wholesale_price);
  const selling = Number(input.selling_price);
  if (!(wholesale > 0)) return { error: "اكتب سعر الجملة اللي هتشتري بيه" };
  if (!(selling > wholesale)) return { error: "سعر البيع لازم يكون أعلى من سعر الجملة" };

  const images = await copyImagesToStorage(db, `r-${reseller.id}`, product.images);
  if (!images.length) return { error: "مقدرناش ننزل صور المنتج من تليجرام. جرب تاني." };
  const clean = (xs: string[]) => xs.map((x) => String(x).trim()).filter(Boolean).slice(0, 30);
  const { error } = await db
    .from("products")
    .update({
      title: String(input.title ?? "").trim().slice(0, 120) || "منتج",
      description: String(input.description ?? "").trim().slice(0, 3000),
      wholesale_price: wholesale,
      sizes: clean(input.sizes ?? []),
      colors: clean(input.colors ?? []),
      images,
      status: "active",
    })
    .eq("id", productId);
  if (error) return { error: "حصلت مشكلة، حاول تاني" };

  const { data: existing } = await db.from("listings").select("slug").eq("reseller_id", reseller.id).eq("product_id", productId).maybeSingle();
  if (existing) {
    await db.from("listings").update({ selling_price: selling }).eq("reseller_id", reseller.id).eq("product_id", productId);
    return { slug: existing.slug };
  }
  const slug = newSlug();
  const { error: lErr } = await db.from("listings").insert({ reseller_id: reseller.id, product_id: productId, selling_price: selling, slug });
  if (lErr) return { error: "حصلت مشكلة، حاول تاني" };
  // No revalidatePath here: the review list keeps its own state (published rows show their share button)
  return { slug };
}

export async function skipImport(productId: string) {
  const reseller = await requireRole("reseller");
  const db = createAdminClient();
  await db.from("products").update({ status: "archived" }).eq("id", productId).eq("reseller_id", reseller.id).eq("status", "draft");
}
