import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { OrderCard } from "@/components/order-card";
import type { Order } from "@/lib/types";

export default async function DealerOrders() {
  const dealer = await requireRole("dealer");
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("*, products(title)")
    .eq("dealer_id", dealer.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const orders = (data ?? []) as (Order & { products: { title: string } })[];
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
