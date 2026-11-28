"use client";

import { useActionState } from "react";
import { requestPayout } from "./actions";

export function PayoutForm({ available }: { available: number }) {
  const [state, action, pending] = useActionState(requestPayout, null);
  return (
    <form action={action} className="flex gap-2 items-start flex-wrap">
      <input name="amount" type="number" min={50} max={Math.max(available, 0)} defaultValue={Math.floor(Math.max(available, 0))} className="input w-40" />
      <button className="btn" disabled={pending || available < 50}>اطلب تحويل</button>
      {state?.error && <p className="text-sm text-red-600 w-full">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700 w-full">{state.ok}</p>}
    </form>
  );
}
