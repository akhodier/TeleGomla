import { COURIERS, egp, statusLabel, transitionsFor } from "@/lib/labels";
import type { Order, OrderStatus, Role } from "@/lib/types";
import { changeOrderStatus, markShipped } from "@/app/orders/actions";

const ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: "كلمت العميل وأكد",
  accepted: "قبول وتجهيز",
  shipped: "اتشحن",
  delivered: "اتسلم",
  refused: "رفض الاستلام",
  returned: "البضاعة رجعت",
  cancelled: "إلغاء",
};

export function OrderCard({
  order,
  role,
  productTitle,
  showCustomer = true,
  extra,
}: {
  order: Order;
  role: Role;
  productTitle?: string;
  showCustomer?: boolean;
  extra?: React.ReactNode;
}) {
  const selfSourced = !order.dealer_id;
  const allowed = transitionsFor(role, order);
  // Shipping goes through the courier form below, so the shipper records the tracking number
  const next = allowed.filter((s) => s !== "shipped");
  const askShipping = allowed.includes("shipped");
  const margin = (Number(order.selling_price) - Number(order.wholesale_price)) * order.quantity;
  const cod = Number(order.selling_price) * order.quantity + Number(order.shipping_fee);

  return (
    <div className="card space-y-2 text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <b dir="ltr">#{order.code}</b>
        <span className="badge">{statusLabel(order)}</span>
        {selfSourced && <span className="badge bg-signal/10 text-signal">الموزع بيجيب البضاعة</span>}
        <span className="flex-1" />
        <span className="text-ink/60">{new Date(order.created_at).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })}</span>
      </div>
      <div>
        <b>{productTitle}</b> × {order.quantity}
        {order.size && ` · مقاس ${order.size}`}
        {order.color && ` · ${order.color}`}
      </div>
      {showCustomer && (
        <div className="text-ink/80">
          {order.customer_name} ·{" "}
          <a href={`tel:${order.customer_phone}`} className="underline" dir="ltr">{order.customer_phone}</a>{" "}
          · <a href={`https://wa.me/2${order.customer_phone}`} target="_blank" rel="noreferrer" className="underline">واتساب</a>
          <br />
          {order.governorate} - {order.city} - {order.address}
          {order.notes && <><br />ملاحظات: {order.notes}</>}
        </div>
      )}
      <div className="flex gap-3 flex-wrap text-xs text-ink/70">
        {role !== "dealer" && <span>سعر البيع {egp(order.selling_price)}</span>}
        <span>جملة {egp(order.wholesale_price)}</span>
        <span>{role === "dealer" ? "حق الموزع" : "ربح الموزع"} {egp(margin)}</span>
        <span>التحصيل من العميل {egp(cod)}</span>
        {role !== "dealer" && order.status !== "new" && <span>رسوم المنصة {egp(order.platform_fee)}</span>}
        {order.tracking_number && <span>بوليصة {order.tracking_number}</span>}
      </div>
      {order.courier && <div className="text-xs">الشحن: {order.courier}</div>}
      {askShipping && (
        <form action={markShipped.bind(null, order.id)} className="flex gap-2 flex-wrap items-center">
          <select name="courier" className="input w-36" defaultValue={COURIERS[0]}>
            {COURIERS.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input name="tracking" placeholder="رقم البوليصة (لو فيه)" className="input flex-1 min-w-40" dir="ltr" />
          <button className="btn">اتشحن</button>
        </form>
      )}
      {(next.length > 0 || extra) && (
        <div className="flex gap-2 flex-wrap">
          {next.map((to) => (
            <form key={to} action={changeOrderStatus.bind(null, order.id, to, undefined)}>
              <button className={to === "cancelled" || to === "refused" ? "btn-outline text-danger" : "btn"}>
                {ACTION_LABEL[to]}
              </button>
            </form>
          ))}
          {extra}
        </div>
      )}
    </div>
  );
}
