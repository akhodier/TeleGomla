"use client";

import { useActionState } from "react";
import { saveStore } from "./actions";

export function StoreForm({
  reseller,
  prefix,
  suffix,
}: {
  reseller: { store_name: string; store_slug: string; store_bio: string; store_whatsapp: string };
  prefix: string | null;
  suffix: string | null;
}) {
  const [state, action, pending] = useActionState(saveStore, null);
  const v = state?.values ?? reseller;
  return (
    <form action={action} className="card space-y-3 text-sm">
      <h2 className="font-bold">بيانات المتجر</h2>
      <label className="block">
        اسم المتجر
        <input name="store_name" required defaultValue={v.store_name} className="input" />
      </label>
      <label className="block">
        اسم المتجر في اللينك (إنجليزي)
        <div className="flex items-center gap-1" dir="ltr">
          {prefix && <span className="text-stone-500 text-xs">{prefix}</span>}
          <input name="store_slug" required defaultValue={v.store_slug} pattern="[a-zA-Z0-9\-]{3,30}" className="input" />
          {suffix && <span className="text-stone-500 text-xs">{suffix}</span>}
        </div>
      </label>
      <label className="block">
        نبذة قصيرة
        <textarea name="store_bio" defaultValue={v.store_bio} rows={2} maxLength={300} className="input" placeholder="فساتين وبلوزات بأحسن الأسعار" />
      </label>
      <label className="block">
        رقم واتساب للعملاء
        <input name="store_whatsapp" defaultValue={v.store_whatsapp} inputMode="tel" className="input" dir="ltr" />
      </label>
      {state?.error && <p className="text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-emerald-700">اتحفظ ✓</p>}
      <button className="btn" disabled={pending}>{pending ? "..." : "حفظ"}</button>
    </form>
  );
}
