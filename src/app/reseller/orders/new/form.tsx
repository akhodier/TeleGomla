"use client";

import { useActionState, useState } from "react";
import { CustomerFields, ItemFields } from "@/components/order-fields";
import { createManualOrder } from "../../actions";

type Option = { id: string; title: string; sizes: string[]; colors: string[] };

export function ManualOrderForm({ listings }: { listings: Option[] }) {
  const [state, action, pending] = useActionState(createManualOrder, null);
  const [id, setId] = useState(listings[0]?.id ?? "");
  const current = listings.find((l) => l.id === id);
  return (
    <form action={action} className="card space-y-3 max-w-xl">
      <h1 className="text-xl font-bold">تسجيل طلب جالك على الشات</h1>
      <div>
        <label className="label">المنتج</label>
        <select name="listing_id" value={id} onChange={(e) => setId(e.target.value)} className="input">
          {listings.map((l) => (
            <option key={l.id} value={l.id}>{l.title}</option>
          ))}
        </select>
      </div>
      <ItemFields key={id} sizes={current?.sizes ?? []} colors={current?.colors ?? []} />
      <CustomerFields />
      <p className="text-xs text-ink/60">مصاريف الشحن بتتحسب من إعدادات الشحن في «متجري» حسب المحافظة.</p>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn" disabled={pending || !listings.length}>تسجيل الطلب (متأكد)</button>
    </form>
  );
}
