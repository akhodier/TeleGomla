import { ORDER_STATUS_AR, TRANSITIONS, egp } from "@/lib/labels";
import type { Order, OrderStatus, Role } from "@/lib/types";
import { changeOrderStatus } from "@/app/orders/actions";

const ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: "كلمت العميل وأكد",
  accepted: "قبول وتجهيز",
  shipped: "اتشحن",
  delivered: "اتسلم",
  refused: "رفض الاستلام",
  returned: "رجع للتاجر",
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
  const next = (TRANSITIONS[role === "admin" ? "admin" : role][order.status] ?? []).filter(
    // Admin ships through the courier button, not the plain status button
    (s) => !(role === "admin" && s === "shipped"),
  );
  const margin = (Number(order.selling_price) - Number(order.wholesale_price)) * order.quantity;
  const cod = Number(order.selling_price) * order.quantity + Number(order.shipping_fee);

  return (
    <div className="card space-y-2 text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <b dir="ltr">#{order.code}</b>
        <span className="badge">{ORDER_STATUS_AR[order.status]}</span>
        <span className="flex-1" />
        <span className="text-stone-500">{new Date(order.created_at).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })}</span>
      </div>
      <div>
        <b>{productTitle}</b> × {order.quantity}
        {order.size && ` · مقاس ${order.size}`}
        {order.color && ` · ${order.color}`}
      </div>
      {showCustomer && (
        <div className="text-stone-700">
          {order.customer_name} ·{" "}
          <a href={`tel:${order.customer_phone}`} className="underline" dir="ltr">{order.customer_phone}</a>{" "}
          · <a href={`https://wa.me/2${order.customer_phone}`} target="_blank" rel="noreferrer" className="underline">واتساب</a>
          <br />
          {order.governorate} - {order.city} - {order.address}
          {order.notes && <><br />ملاحظات: {order.notes}</>}
        </div>
      )}
      <div className="flex gap-3 flex-wrap text-xs text-stone-600">
        {role !== "dealer" && <span>سعر البيع {egp(order.selling_price)}</span>}
        <span>جملة {egp(order.wholesale_price)}</span>
        {role !== "dealer" && <span>ربح الموزع {egp(margin)}</span>}
        {role === "admin" && <span>التحصيل {egp(cod)} · رسوم المنصة {egp(order.platform_fee)}</span>}
        {order.tracking_number && <span>بوليصة {order.tracking_number}</span>}
      </div>
      {(next.length > 0 || extra) && (
        <div className="flex gap-2 flex-wrap">
          {next.map((to) => (
            <form key={to} action={changeOrderStatus.bind(null, order.id, to, undefined)}>
              <button className={to === "cancelled" || to === "refused" ? "btn-outline text-red-600" : "btn"}>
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
