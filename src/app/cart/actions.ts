"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createCheckout, type CustomerInput, type LineInput } from "@/lib/orders";
import { ratesFromProfile, type ShipRates } from "@/lib/shipping";
import { customerSafeText } from "@/lib/source";

export type CartInfo = {
  items: Record<string, { price: number; title: string; image: string | null; available: boolean }>;
  store: { name: string | null; slug: string | null } | null;
  rates: ShipRates;
  fallback: number;
};

/** Current prices, availability and shipping fees for the slugs in the customer's cart. */
export async function cartInfo(slugs: string[]): Promise<CartInfo> {
  const db = createAdminClient();
  const { data } = await db
    .from("listings")
    .select("slug, reseller_id, selling_price, products(title, images, in_stock, status, source_chat_title, source_chat_username)")
    .in("slug", slugs.slice(0, 20));
  const items: CartInfo["items"] = {};
  let reseller: string | null = null;
  for (const l of data ?? []) {
    const p = l.products as unknown as { title: string; images: string[]; in_stock: boolean; status: string; source_chat_title: string | null; source_chat_username: string | null };
    items[l.slug] = { price: Number(l.selling_price), title: customerSafeText(p.title, p) || "منتج", image: p.images[0] ?? null, available: p.in_stock && p.status === "active" };
    reseller ??= l.reseller_id;
  }
  const { data: def } = await db.from("settings").select("value").eq("key", "default_shipping_fee").maybeSingle();
  const { data: profile } = reseller
    ? await db.from("profiles").select("store_name, store_slug, ship_fee_local, ship_fee_other, free_ship_over").eq("id", reseller).maybeSingle()
    : { data: null };
  return {
    items,
    store: profile ? { name: profile.store_name, slug: profile.store_slug } : null,
    rates: ratesFromProfile(profile),
    fallback: Number(def?.value ?? 70),
  };
}

export async function placeCart(lines: LineInput[], _: unknown, formData: FormData) {
  if (formData.get("website")) return { error: "حصلت مشكلة" }; // honeypot field for bots
  return createCheckout(lines, Object.fromEntries(formData) as unknown as CustomerInput);
}
