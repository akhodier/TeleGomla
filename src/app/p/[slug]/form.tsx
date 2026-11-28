"use client";

import { useActionState } from "react";
import { OrderFields } from "@/components/order-fields";
import { placeOrder } from "./actions";

export function OrderForm({ slug, sizes, colors }: { slug: string; sizes: string[]; colors: string[] }) {
  const [state, action, pending] = useActionState(placeOrder.bind(null, slug), null);
  if (state && "code" in state) {
    return (
      <div className="card bg-emerald-50 border-emerald-200 space-y-1">
        <p className="font-bold">✅ طلبك وصل! رقم الطلب {state.code}</p>
        <p className="text-sm">هنكلمك على الموبايل لتأكيد الطلب قبل الشحن. الدفع عند الاستلام.</p>
      </div>
    );
  }
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-bold">اطلب دلوقتي - الدفع عند الاستلام</h2>
      <OrderFields sizes={sizes} colors={colors} />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state && "error" in state && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full py-2" disabled={pending}>
        {pending ? "جاري الإرسال..." : "تأكيد الطلب"}
      </button>
    </form>
  );
}
