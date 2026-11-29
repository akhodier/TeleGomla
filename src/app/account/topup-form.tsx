"use client";

import { useActionState } from "react";
import { requestTopup } from "./actions";

export function TopupForm({ instructions }: { instructions: string }) {
  const [state, action, pending] = useActionState(requestTopup, null);
  return (
    <form action={action} className="space-y-2">
      <p className="text-sm text-ink/80 whitespace-pre-line">{instructions}</p>
      <div className="flex gap-2 flex-wrap">
        <input name="amount" type="number" min={20} step={1} required placeholder="المبلغ" className="input w-32" />
        <select name="method" className="input w-36" defaultValue="instapay">
          <option value="instapay">إنستاباي</option>
          <option value="wallet">محفظة موبايل</option>
        </select>
        <input name="reference" required placeholder="رقم العملية أو الرقم اللي حولت منه" className="input flex-1 min-w-48" dir="ltr" />
      </div>
      <button className="btn" disabled={pending}>ابعت طلب الشحن</button>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      {state?.ok && <p className="text-sm text-money">{state.ok}</p>}
    </form>
  );
}
