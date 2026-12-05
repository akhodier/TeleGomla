import "server-only";
import { z } from "zod";
import { createAdminClient } from "./supabase/admin";
import { ratesFromProfile, shippingFee } from "./shipping";

const toLatinDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export const CustomerSchema = z.object({
  customer_name: z.string().trim().min(2, "اكتب الاسم"),
  customer_phone: z
    .string()
    .trim()
    .transform((v) => toLatinDigits(v).replace(/\D/g, "").replace(/^20/, "0"))
    .refine((v) => /^01[0125]\d{8}$/.test(v), "رقم موبايل مصري غير صحيح"),
  governorate: z.string().trim().min(2, "اختار المحافظة"),
  city: z.string().trim().default(""),
  address: z.string().trim().min(5, "اكتب العنوان بالتفصيل"),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type CustomerInput = z.input<typeof CustomerSchema>;

export const LineSchema = z.object({
  slug: z.string().trim().min(1),
  size: z.string().trim().optional().nullable(),
  color: z.string().trim().optional().nullable(),
  quantity: z.coerce.number().int().min(1, "الكمية لازم تكون ١ على الأقل").max(20, "أقصى كمية ٢٠"),
});
export type LineInput = z.input<typeof LineSchema>;

/** Kept for the single-product forms: customer fields plus one product's size, color and quantity */
export type OrderInput = CustomerInput & Omit<LineInput, "slug">;

export const MAX_CART_LINES = 10;

async function setting(db: ReturnType<typeof createAdminClient>, key: string, fallback: number) {
  const { data } = await db.from("settings").select("value").eq("key", key).maybeSingle();
  return data ? Number(data.value) : fallback;
}

type ListingRow = {
  id: string; slug: string; reseller_id: string; selling_price: number;
  products: { id: string; title: string; dealer_id: string | null; wholesale_price: number; in_stock: boolean; status: string; sizes: string[]; colors: string[] } | null;
};

/**
 * Creates one order row per product for a customer's cart. All rows share a checkout_id;
 * the shipping fee sits on the first row and the platform fee is charged once per checkout.
 * Prices are copied at order time. Uses the service role.
 */
export async function createCheckout(
  linesInput: LineInput[],
  customerInput: CustomerInput,
  opts: { confirmed?: boolean; actorId?: string; resellerId?: string } = {},
): Promise<{ code: string; total: number; shipping: number } | { error: string }> {
  const parsed = CustomerSchema.safeParse(customerInput);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "بيانات ناقصة" };
  const customer = parsed.data;
  if (!linesInput.length) return { error: "السلة فاضية" };
  if (linesInput.length > MAX_CART_LINES) return { error: `أقصى عدد ${MAX_CART_LINES} منتجات في الطلب الواحد` };
  const lines = [];
  for (const l of linesInput) {
    const r = LineSchema.safeParse(l);
    if (!r.success) return { error: r.error.issues[0]?.message ?? "بيانات ناقصة" };
    lines.push(r.data);
  }

  const db = createAdminClient();
  const { data } = await db
    .from("listings")
    .select("id, slug, reseller_id, selling_price, products(id, title, dealer_id, wholesale_price, in_stock, status, sizes, colors)")
    .in("slug", [...new Set(lines.map((l) => l.slug))]);
  const bySlug = new Map(((data ?? []) as unknown as ListingRow[]).map((l) => [l.slug, l]));

  const resellers = new Set<string>();
  const rows = [];
  let subtotal = 0;
  for (const line of lines) {
    const listing = bySlug.get(line.slug);
    const p = listing?.products;
    if (!listing || !p || p.status !== "active") return { error: "فيه منتج في السلة مش متاح دلوقتي. شيله وكمل." };
    const name = `«${p.title}»`;
    if (!p.in_stock) return { error: `${name} خلص من المخزن. شيله من السلة وكمل.` };
    if (p.sizes.length && !p.sizes.includes(line.size ?? "")) return { error: `اختار مقاس ${name}` };
    if (p.colors.length && !p.colors.includes(line.color ?? "")) return { error: `اختار لون ${name}` };
    resellers.add(listing.reseller_id);
    subtotal += Number(listing.selling_price) * line.quantity;
    rows.push({ listing, p, line });
  }
  if (resellers.size !== 1) return { error: "السلة فيها منتجات من أكتر من متجر" };
  const resellerId = [...resellers][0];
  if (opts.resellerId && opts.resellerId !== resellerId) return { error: "اختار منتج من منتجاتك" };

  // Simple abuse guard: cap open orders per phone number
  const { count } = await db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("customer_phone", customer.customer_phone)
    .in("status", ["new", "confirmed", "accepted"]);
  if ((count ?? 0) + rows.length > 20) return { error: "فيه طلبات مفتوحة كتير على الرقم ده. البائع هيكلمك." };

  const { data: reseller } = await db
    .from("profiles")
    .select("ship_fee_local, ship_fee_other, free_ship_over")
    .eq("id", resellerId)
    .single();
  const shipping = shippingFee(ratesFromProfile(reseller), customer.governorate, subtotal, await setting(db, "default_shipping_fee", 70));

  const checkoutId = crypto.randomUUID();
  const status = opts.confirmed ? "confirmed" : "new";
  const { data: orders, error } = await db
    .from("orders")
    .insert(
      rows.map(({ listing, p, line }, i) => ({
        checkout_id: checkoutId,
        listing_id: listing.id,
        product_id: p.id,
        dealer_id: p.dealer_id,
        reseller_id: resellerId,
        ...customer,
        notes: customer.notes || null,
        size: line.size || null,
        color: line.color || null,
        quantity: line.quantity,
        wholesale_price: p.wholesale_price,
        selling_price: listing.selling_price,
        shipping_fee: i === 0 ? shipping : 0,
        // The platform fee is charged from the reseller's balance when the checkout is confirmed
        status,
      })),
    )
    .select("id, code, created_at");
  if (error?.message.includes("insufficient_balance")) {
    return { error: "رصيدك مش مكفي رسوم الطلب. اشحن رصيدك من صفحة «حسابي» وسجل الطلب تاني." };
  }
  if (error || !orders?.length) {
    console.error("order insert failed", error);
    return { error: "حصلت مشكلة، حاول تاني" };
  }
  await db.from("order_events").insert(
    orders.map((o) => ({
      order_id: o.id,
      status,
      actor_id: opts.actorId ?? null,
      note: opts.confirmed ? "طلب مسجل من البائع" : rows.length > 1 ? `طلب من السلة (${rows.length} منتجات)` : "طلب من صفحة المنتج",
    })),
  );
  // Rows come back in insert order; the first row's code is the customer's order number
  return { code: orders[0].code, total: subtotal + shipping, shipping };
}

/** One product, for the reseller's manual order form. */
export async function createOrderFromListing(
  slug: string,
  input: OrderInput,
  opts: { confirmed?: boolean; actorId?: string; resellerId?: string } = {},
) {
  const { size, color, quantity, ...customer } = input;
  return createCheckout([{ slug, size, color, quantity: quantity ?? 1 }], customer, opts);
}
