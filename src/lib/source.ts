/** Where a product came from: a dealer on the platform, or a Telegram channel the reseller imported it from. */
export type SourceFields = {
  dealer_id?: string | null;
  source_chat_title?: string | null;
  source_chat_username?: string | null;
  source_message_id?: number | null;
  source_posted_at?: string | null;
  created_at?: string | null;
};

export function productSource(p: SourceFields, dealerName?: string | null) {
  const username = p.source_chat_username ?? null;
  const key = p.dealer_id ? `d:${p.dealer_id}` : username ? `u:${username.toLowerCase()}` : p.source_chat_title ? `t:${p.source_chat_title}` : "none";
  const name = p.dealer_id ? dealerName || "تاجر على المنصة" : p.source_chat_title || (username ? `@${username}` : "مصدر مش معروف");
  return {
    key,
    name,
    onPlatform: Boolean(p.dealer_id),
    username,
    channelUrl: username ? `https://t.me/${username}` : null,
    postUrl: username && p.source_message_id ? `https://t.me/${username}/${p.source_message_id}` : null,
    postedAt: p.source_posted_at ?? null,
  };
}

const DAY = 86_400_000;

/** "نزل على القناة ٣ ديسمبر (من ٤ أيام)" */
export function postedLabel(date: string | null | undefined, now = Date.now()) {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const days = Math.floor((now - d.getTime()) / DAY);
  const ago = days <= 0 ? "النهارده" : days === 1 ? "امبارح" : days === 2 ? "من يومين" : days <= 10 ? `من ${days.toLocaleString("ar-EG")} أيام` : `من ${days.toLocaleString("ar-EG")} يوم`;
  const day = d.toLocaleDateString("ar-EG", { day: "numeric", month: "short", timeZone: "Africa/Cairo" });
  return `${day} (${ago})`;
}

/** Posts older than this are worth checking with the dealer before ordering */
export function isStale(date: string | null | undefined, days = 14) {
  return Boolean(date && Date.now() - new Date(date).getTime() > days * DAY);
}

/**
 * Text a customer may see: drops lines that name the source channel or link to Telegram,
 * and hashtags, so the customer can't find the dealer and skip the reseller.
 */
export function customerSafeText(text: string, p: { source_chat_title?: string | null; source_chat_username?: string | null }) {
  const names = [p.source_chat_title, p.source_chat_username].filter((n): n is string => Boolean(n && n.trim().length >= 3)).map((n) => n.trim().toLowerCase());
  return text
    .split("\n")
    .filter((l) => {
      const low = l.toLowerCase();
      return !names.some((n) => low.includes(n)) && !/(t\.me|telegram|تليجرام|تلجرام|قناتنا|@\w)/i.test(l);
    })
    .map((l) => l.replace(/#[^\s#]+/g, "").trim())
    .filter(Boolean)
    .join("\n");
}
