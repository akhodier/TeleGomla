/** Store addresses. With NEXT_PUBLIC_STORE_DOMAIN set (e.g. telegomla.com) each store is <slug>.<domain>; otherwise <site>/s/<slug>. */

export const STORE_DOMAIN = (process.env.NEXT_PUBLIC_STORE_DOMAIN ?? "").trim().toLowerCase().replace(/^\.+|\.+$/g, "");

/** Subdomains a reseller can't take */
export const RESERVED_SLUGS = new Set([
  "www", "app", "api", "admin", "dashboard", "dealer", "reseller", "account", "login", "signup", "auth",
  "mail", "smtp", "static", "assets", "cdn", "help", "support", "blog", "shop", "store", "s", "p", "telegomla",
]);

export function normalizeSlug(input: string) {
  return input.trim().toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

export function slugError(slug: string): string | null {
  if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(slug)) return "اسم المتجر في اللينك لازم يكون من 3 لـ 30 حرف إنجليزي صغير أو رقم أو شرطة";
  if (RESERVED_SLUGS.has(slug)) return "الاسم ده محجوز، اختار اسم تاني";
  return null;
}

export function storeUrl(slug: string, origin: string, customDomain?: string | null) {
  if (customDomain) return `https://${customDomain}`;
  if (STORE_DOMAIN) return `https://${slug}.${STORE_DOMAIN}`;
  return `${origin}/s/${slug}`;
}

/** Order link for one product; on a store subdomain when the reseller has one. */
export function productUrl(listingSlug: string, origin: string, store?: { store_slug: string | null; custom_domain?: string | null } | null) {
  if (store?.custom_domain) return `https://${store.custom_domain}/p/${listingSlug}`;
  if (store?.store_slug && STORE_DOMAIN) return `https://${store.store_slug}.${STORE_DOMAIN}/p/${listingSlug}`;
  return `${origin}/p/${listingSlug}`;
}

/** Returns the store slug when the host is <slug>.<STORE_DOMAIN>. */
export function storeFromHost(host: string | null): string | null {
  if (!STORE_DOMAIN || !host) return null;
  const h = host.split(":")[0].toLowerCase();
  if (!h.endsWith(`.${STORE_DOMAIN}`)) return null;
  const sub = h.slice(0, -STORE_DOMAIN.length - 1);
  if (sub.includes(".") || RESERVED_SLUGS.has(sub)) return null;
  return sub;
}

/** Egyptian mobile for wa.me (2010...) */
export function waNumber(phone: string | null | undefined) {
  const d = String(phone ?? "").replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/\D/g, "");
  if (/^01\d{9}$/.test(d)) return `2${d}`;
  if (/^201\d{9}$/.test(d)) return d;
  return null;
}
