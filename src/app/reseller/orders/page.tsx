import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { OrderCard } from "@/components/order-card";
import type { Order } from "@/lib/types";

export default async function ResellerOrders() {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("*, products(title)")
    .eq("reseller_id", reseller.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const orders = (data ?? []) as (Order & { products: { title: string } })[];
  const pending = orders.filter((o) => o.status === "new");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-bold flex-1">طلباتي</h1>
        <Link href="/reseller/orders/new" className="btn">تسجيل طلب يدوي</Link>
      </div>
      {pending.length > 0 && (
        <p className="card bg-amber-50 border-amber-200 text-sm">
          عندك {pending.length} طلب جديد. كلم كل عميل وأكد الطلب قبل ما يروح للتاجر. ده بيقلل الرفض عند الاستلام.
        </p>
      )}
      {orders.map((o) => (
        <OrderCard key={o.id} order={o} role="reseller" productTitle={o.products?.title} />
      ))}
      {!orders.length && <p className="text-sm text-stone-500">لسه مفيش طلبات.</p>}
    </div>
  );
}
