import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { OrderCard } from "@/components/order-card";
import type { Order } from "@/lib/types";

export default async function DealerOrders() {
  const dealer = await requireRole("dealer");
  // Service role with an explicit dealer filter: dealers can't read orders through the API
  // (see the orders RLS policy). The dealer ships the order, so they see the customer's
  // contact details once they accept it.
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select(
      "id, code, product_id, dealer_id, reseller_id, customer_name, customer_phone, governorate, city, address, notes, size, color, quantity, wholesale_price, selling_price, shipping_fee, status, courier, tracking_number, created_at, products(title)",
    )
    .eq("dealer_id", dealer.id)
    .not("status", "in", "(new,cancelled)")
    .order("created_at", { ascending: false })
    .limit(100);
  const orders = (data ?? []) as unknown as (Order & { products: { title: string } })[];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">طلبات المحل</h1>
      <p className="text-sm text-ink/70">
        الطلبات دي الموزع أكدها مع العميل. اقبل الطلب، واشحنه لعنوان العميل بشركة الشحن بتاعتك، واكتب رقم البوليصة. التحصيل عند الاستلام بيكون ليك، وحسابك مع الموزع على ربحه بيكون بينكم.
      </p>
      {orders.map((o) => (
        <OrderCard key={o.id} order={o} role="dealer" productTitle={o.products?.title} showCustomer={o.status !== "confirmed"} />
      ))}
      {!orders.length && <p className="text-sm text-ink/60">لسه مفيش طلبات.</p>}
    </div>
  );
}
