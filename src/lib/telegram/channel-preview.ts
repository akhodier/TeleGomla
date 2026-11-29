/**
 * Reads a public Telegram channel through its web preview (https://t.me/s/<name>).
 * Telegram serves this page for public channels that allow previews; private channels
 * and channels with previews turned off return no posts.
 */

export interface PreviewPost {
  /** message id inside the channel */
  id: number;
  text: string;
  images: string[];
  date: string | null;
}

export interface ChannelPreview {
  username: string;
  title: string;
  photo: string | null;
  posts: PreviewPost[];
}

/** Accepts https://t.me/name, t.me/s/name, t.me/name/123, @name or name. Returns the lowercase username or null. */
export function channelUsername(input: string): string | null {
  if (/\s/.test(input.trim())) return null;
  const v = input.trim().replace(/^https?:\/\//i, "").replace(/^(www\.)?(t|telegram)\.(me|dog)\//i, "").replace(/^s\//i, "").replace(/^@/, "");
  const name = v.split(/[/?#\s]/)[0];
  if (name.startsWith("+") || name.toLowerCase() === "joinchat") return null; // invite links are private channels
  return /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(name) ? name.toLowerCase() : null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function htmlToText(html: string) {
  return decode(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div)>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Inner HTML of the first element with the given class, assuming no nested element of the same tag type is unbalanced. */
function innerOf(html: string, className: string): string | null {
  const open = new RegExp(`<(div|span)[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, "i").exec(html);
  if (!open) return null;
  const tag = open[1].toLowerCase();
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = open.index + open[0].length;
  let depth = 1;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(open.index + open[0].length, m.index);
  }
  return html.slice(open.index + open[0].length);
}

const bgUrls = (html: string, className: string) =>
  [...html.matchAll(new RegExp(`<a[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, "gi"))]
    .map((m) => /background-image:\s*url\(['"]?([^'")]+)['"]?\)/i.exec(m[0])?.[1])
    .filter((u): u is string => Boolean(u))
    .map(decode);

export function parseChannelPreview(html: string, username: string): ChannelPreview {
  const meta = (p: string) => decode(new RegExp(`<meta property="${p}" content="([^"]*)"`, "i").exec(html)?.[1] ?? "");
  const headerTitle = innerOf(html, "tgme_channel_info_header_title");
  const title = (headerTitle ? htmlToText(headerTitle) : "") || meta("og:title") || username;
  const photo = /<i class="tgme_page_photo_image[^"]*"[^>]*>\s*<img src="([^"]+)"/i.exec(html)?.[1] ?? (meta("og:image") || null);

  const posts: PreviewPost[] = [];
  const chunks = html.split(/<div class="tgme_widget_message_wrap/).slice(1);
  for (const chunk of chunks) {
    const post = /data-post="([^"/]+)\/(\d+)"/.exec(chunk);
    if (!post) continue;
    const textHtml = innerOf(chunk, "tgme_widget_message_text");
    const photos = bgUrls(chunk, "tgme_widget_message_photo_wrap");
    const videoThumbs = [...chunk.matchAll(/<i class="tgme_widget_message_video_thumb"[^>]*background-image:\s*url\('([^']+)'\)/gi)].map((m) => decode(m[1]));
    posts.push({
      id: Number(post[2]),
      text: textHtml ? htmlToText(textHtml) : "",
      images: [...new Set(photos.length ? photos : videoThumbs)],
      date: /<time[^>]*datetime="([^"]+)"/.exec(chunk)?.[1] ?? null,
    });
  }
  return { username, title, photo, posts };
}

export class ChannelPreviewError extends Error {}

/** Fetches recent posts (about 20 per page). Pass `before` to page back to older posts. */
export async function fetchChannelPreview(username: string, before?: number): Promise<ChannelPreview> {
  const base = process.env.TELEGRAM_PREVIEW_BASE ?? "https://t.me";
  const url = `${base}/s/${encodeURIComponent(username)}${before ? `?before=${before}` : ""}`;
  const res = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; TeleGomlaBot/1.0)", "accept-language": "ar,en;q=0.8" },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  // Channels without a public preview redirect to t.me/<name>
  if (res.status >= 300 && res.status < 400) {
    throw new ChannelPreviewError("القناة دي مش عامة أو صاحبها قافل المعاينة. استخدم الـ Forward للبوت بدلها.");
  }
  if (!res.ok) throw new ChannelPreviewError(`تليجرام رد بخطأ ${res.status}. جرب تاني بعد شوية.`);
  const preview = parseChannelPreview(await res.text(), username);
  if (!preview.posts.length && !before) {
    throw new ChannelPreviewError("مش لاقيين بوستات في القناة دي. اتأكد إن اللينك لقناة عامة.");
  }
  return preview;
}
