"use client";

import { useActionState } from "react";
import { saveShipping } from "./actions";

export function ShippingForm({ values, fallback }: { values: { local: number | null; other: number | null; free: number | null }; fallback: number }) {
  const [state, action, pending] = useActionState(saveShipping, null);
  return (
    <form action={action} className="card space-y-3 text-sm">
      <h2>مصاريف الشحن</h2>
      <p className="text-xs text-ink/60">
        العميل بيدفع الشحن مرة واحدة على الطلب كله مهما كان فيه منتجات. بيظهر في صفحة المنتج والسلة. لو سبت خانة فاضية هنستخدم {fallback.toLocaleString("ar-EG")} ج.م.
      </p>
      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          القاهرة والجيزة
          <input name="ship_fee_local" type="number" min={0} max={1000} inputMode="numeric" defaultValue={values.local ?? ""} placeholder={String(fallback)} className="input" />
        </label>
        <label className="block">
          باقي المحافظات
          <input name="ship_fee_other" type="number" min={0} max={1000} inputMode="numeric" defaultValue={values.other ?? ""} placeholder={String(fallback)} className="input" />
        </label>
        <label className="block">
          شحن مجاني فوق
          <input name="free_ship_over" type="number" min={1} inputMode="numeric" defaultValue={values.free ?? ""} placeholder="مفيش" className="input" />
        </label>
      </div>
      {state?.error && <p className="text-danger">{state.error}</p>}
      {state?.ok && <p className="text-money">اتحفظ ✓</p>}
      <button className="btn" disabled={pending}>{pending ? "..." : "حفظ الشحن"}</button>
    </form>
  );
}
