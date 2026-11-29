import "server-only";
import { z } from "zod";
import { createAdminClient } from "./supabase/admin";

export const OrderInputSchema = z.object({
  customer_name: z.string().trim().min(2, "اكتب الاسم"),
  customer_phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").replace(/^20/, "0"))
    .refine((v) => /^01[0125]\d{8}$/.test(v), "رقم موبايل مصري غير صحيح"),
  governorate: z.string().trim().min(2, "اختار المحافظة"),
  city: z.string().trim().default(""),
  address: z.string().trim().min(5, "اكتب العنوان بالتفصيل"),
  size: z.string().trim().optional().nullable(),
  color: z.string().trim().optional().nullable(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type OrderInput = z.input<typeof OrderInputSchema>;

async function setting(db: ReturnType<typeof createAdminClient>, key: string, fallback: number) {
  const { data } = await db.from("settings").select("value").eq("key", key).maybeSingle();
  return data ? Number(data.value) : fallback;
}

/** Creates an order for a listing, copying prices at order time. Uses the service role. */
export async function createOrderFromListing(
  slug: string,
  input: OrderInput,
  opts: { confirmed?: boolean; actorId?: string } = {},
): Promise<{ code: string } | { error: string }> {
  const parsed = OrderInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "بيانات ناقصة" };
  const v = parsed.data;

  const db = createAdminClient();
  const { data: listing } = await db
    .from("listings")
    .select("id, reseller_id, selling_price, products(id, dealer_id, wholesale_price, in_stock, status, sizes, colors)")
    .eq("slug", slug)
    .maybeSingle();
  const product = listing?.products as unknown as {
    id: string; dealer_id: string; wholesale_price: number; in_stock: boolean; status: string; sizes: string[]; colors: string[];
  } | null;
  if (!listing || !product || product.status !== "active") return { error: "المنتج ده مش متاح دلوقتي" };
  if (!product.in_stock) return { error: "المنتج ده خلص من المخزن" };
  if (product.sizes.length && !product.sizes.includes(v.size ?? "")) return { error: "اختار المقاس" };
  if (product.colors.length && !product.colors.includes(v.color ?? "")) return { error: "اختار اللون" };

  // Simple abuse guard: max 3 open orders per phone number
  const { count } = await db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("customer_phone", v.customer_phone)
    .in("status", ["new", "confirmed", "accepted"]);
  if ((count ?? 0) >= 3) return { error: "فيه طلبات مفتوحة كتير على الرقم ده. الموزع هيكلمك." };

  const { data: order, error } = await db
    .from("orders")
    .insert({
      listing_id: listing.id,
      product_id: product.id,
      dealer_id: product.dealer_id,
      reseller_id: listing.reseller_id,
      ...v,
      size: v.size || null,
      color: v.color || null,
      notes: v.notes || null,
      wholesale_price: product.wholesale_price,
      selling_price: listing.selling_price,
      shipping_fee: await setting(db, "default_shipping_fee", 70),
      // The platform fee is charged from the reseller's balance when the order is confirmed
      status: opts.confirmed ? "confirmed" : "new",
    })
    .select("id, code")
    .single();
  if (error?.message.includes("insufficient_balance")) {
    return { error: "رصيدك مش مكفي رسوم الطلب. اشحن رصيدك من صفحة «حسابي» وسجل الطلب تاني." };
  }
  if (error || !order) {
    console.error("order insert failed", error);
    return { error: "حصلت مشكلة، حاول تاني" };
  }
  await db.from("order_events").insert({
    order_id: order.id,
    status: opts.confirmed ? "confirmed" : "new",
    actor_id: opts.actorId ?? null,
    note: opts.confirmed ? "طلب مسجل من الموزع" : "طلب من صفحة المنتج",
  });
  return { code: order.code };
}
