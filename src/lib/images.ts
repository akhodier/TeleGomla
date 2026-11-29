import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Telegram's web preview serves photos from these CDNs. We only ever download from them. */
const TELEGRAM_CDN = /(^|\.)(telesco\.pe|cdn-telegram\.org|telegram-cdn\.org|telegram\.org)$/i;

export function isTelegramCdn(url: string) {
  try {
    const u = new URL(url);
    if (process.env.TELEGRAM_PREVIEW_BASE && url.startsWith(process.env.TELEGRAM_PREVIEW_BASE)) return true; // local tests
    return u.protocol === "https:" && TELEGRAM_CDN.test(u.hostname);
  } catch {
    return false;
  }
}

async function sha1(text: string) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Copies remote Telegram CDN images into our storage bucket, so published products
 * don't depend on Telegram's links staying valid. Images already in storage are kept.
 */
export async function copyImagesToStorage(db: SupabaseClient, folder: string, images: string[]) {
  const out: string[] = [];
  for (const src of images.slice(0, 10)) {
    if (!isTelegramCdn(src)) {
      out.push(src);
      continue;
    }
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`image ${res.status}`);
      const type = res.headers.get("content-type") ?? "image/jpeg";
      if (!type.startsWith("image/")) throw new Error(`not an image: ${type}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const path = `${folder}/${await sha1(src)}.${type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg"}`;
      const { error } = await db.storage.from("product-images").upload(path, bytes, { contentType: type, upsert: true });
      if (error) throw error;
      out.push(db.storage.from("product-images").getPublicUrl(path).data.publicUrl);
    } catch (error) {
      console.error("image copy failed", src, error);
    }
  }
  return out;
}
