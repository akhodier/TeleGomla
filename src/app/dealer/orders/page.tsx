import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { OrderCard } from "@/components/order-card";
import type { Order } from "@/lib/types";

export default async function DealerOrders() {
  const dealer = await requireRole("dealer");
  // Service role with an explicit dealer filter and no customer contact columns:
  // dealers can't read orders through the API (see the orders RLS policy).
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select(
      "id, code, product_id, dealer_id, reseller_id, size, color, quantity, wholesale_price, status, tracking_number, created_at, products(title)",
    )
    .eq("dealer_id", dealer.id)
    .not("status", "in", "(new,cancelled)")
    .order("created_at", { ascending: false })
    .limit(100);
  const orders = (data ?? []) as unknown as (Order & { products: { title: string } })[];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">طلبات المحل</h1>
      <p className="text-sm text-stone-600">
        الطلبات دي اتأكدت مع العميل. اقبل الطلب وجهز الشحنة، والمنصة هتحجز مندوب الشحن وتبعتلك البوليصة.
      </p>
      {orders.map((o) => (
        <OrderCard key={o.id} order={o} role="dealer" productTitle={o.products?.title} showCustomer={false} />
      ))}
      {!orders.length && <p className="text-sm text-stone-500">لسه مفيش طلبات.</p>}
    </div>
  );
}
