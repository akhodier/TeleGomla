import { COURIERS, egp, statusLabel, transitionsFor } from "@/lib/labels";
import type { OrderStatus } from "@/lib/types";
import type { groupByCheckout } from "@/lib/order-groups";
import { changeOrdersStatus, markOrdersShipped } from "@/app/orders/actions";
import { SourceLine } from "./source-line";

const ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: "كلمت العميل وأكد",
  delivered: "اتسلم",
  refused: "رفض الاستلام",
  returned: "البضاعة رجعت",
  cancelled: "إلغاء",
};
const ORDER: OrderStatus[] = ["confirmed", "delivered", "refused", "returned", "cancelled"];

type Group = ReturnType<typeof groupByCheckout>[number];

/** One customer's order (a cart of one or more products) as the reseller sees it. */
export function CheckoutCard({ group, dealerNames }: { group: Group; dealerNames: Record<string, string | null> }) {
  const { head, rows } = group;
  const ids = rows.map((r) => r.id);
  const allowed = new Set(rows.flatMap((r) => transitionsFor("reseller", r)));
  const statuses = [...new Set(rows.map((r) => statusLabel(r)))];
  const mixed = statuses.length > 1;

  return (
    <div className="card space-y-3 text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <b dir="ltr">#{head.code}</b>
        {!mixed && <span className="badge">{statuses[0]}</span>}
        {rows.length > 1 && <span className="badge bg-tag/40">{rows.length.toLocaleString("ar-EG")} منتجات</span>}
        <span className="flex-1" />
        <span className="text-ink/60">{new Date(head.created_at).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })}</span>
      </div>

      <div className="text-ink/80">
        <b>{head.customer_name}</b> ·{" "}
        <a href={`tel:${head.customer_phone}`} className="underline" dir="ltr">{head.customer_phone}</a>{" "}
        · <a href={`https://wa.me/2${head.customer_phone}`} target="_blank" rel="noreferrer" className="underline">واتساب</a>
        <br />
        {[head.governorate, head.city, head.address].filter(Boolean).join(" - ")}
        {head.notes && <><br />ملاحظات: {head.notes}</>}
      </div>

      <ul className="divide-y divide-ink/10 border-y border-ink/10">
        {rows.map((r) => (
          <li key={r.id} className="flex gap-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.products?.images?.[0] && <img src={r.products.images[0]} alt="" className="h-14 w-12 rounded object-cover" />}
            <div className="flex-1 min-w-0 space-y-0.5">
              <div>
                <b>{r.products?.title ?? "منتج"}</b> × {r.quantity.toLocaleString("ar-EG")}
                {r.size && ` · مقاس ${r.size}`}
                {r.color && ` · ${r.color}`}
                {mixed && <span className="badge ms-2">{statusLabel(r)}</span>}
                {r.sourced_at && r.status === "confirmed" && <span className="badge bg-money/10 text-money ms-2">اتطلب من التاجر</span>}
              </div>
              {r.products && <SourceLine p={{ ...r.products, dealer_id: r.dealer_id }} dealerName={r.dealer_id ? dealerNames[r.dealer_id] : null} className="block text-xs text-ink/60" />}
              <div className="text-xs text-ink/60">
                بيع {egp(r.selling_price)} · جملة {egp(r.wholesale_price)}
                {r.tracking_number && ` · بوليصة ${r.tracking_number}`}
                {r.courier && ` · ${r.courier}`}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex gap-3 flex-wrap text-xs text-ink/70">
        <span>المنتجات {egp(group.subtotal)}</span>
        <span>الشحن {egp(group.shipping)}</span>
        <b className="text-ink">التحصيل من العميل {egp(group.cod)}</b>
        <span className="text-money">ربحك {egp(group.profit)}</span>
        {rows.some((r) => r.status !== "new") && <span>رسوم المنصة {egp(group.fee)}</span>}
      </div>

      {allowed.has("shipped") && (
        <form action={markOrdersShipped.bind(null, ids)} className="flex gap-2 flex-wrap items-center">
          <select name="courier" className="input w-36" defaultValue={COURIERS[0]}>
            {COURIERS.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input name="tracking" placeholder="رقم البوليصة (لو فيه)" className="input flex-1 min-w-40" dir="ltr" />
          <button className="btn">اتشحن</button>
        </form>
      )}
      {ORDER.some((s) => allowed.has(s)) && (
        <div className="flex gap-2 flex-wrap">
          {ORDER.filter((s) => allowed.has(s)).map((to) => (
            <form key={to} action={changeOrdersStatus.bind(null, ids, to)}>
              <button className={to === "cancelled" || to === "refused" ? "btn-outline text-danger" : "btn"}>
                {ACTION_LABEL[to]}{rows.length > 1 && to === "confirmed" ? " (كل المنتجات)" : ""}
              </button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
