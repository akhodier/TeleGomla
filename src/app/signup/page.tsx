"use client";

import { useActionState, useState } from "react";
import { signUp } from "../auth/actions";

export default function SignupPage() {
  const [state, action, pending] = useActionState(signUp, null);
  const [role, setRole] = useState<"reseller" | "dealer">("reseller");
  return (
    <form action={action} className="card space-y-3 max-w-sm mx-auto">
      <h1 className="text-xl font-bold">حساب جديد</h1>
      <div className="grid grid-cols-2 gap-2">
        {(["reseller", "dealer"] as const).map((r) => (
          <button
            type="button"
            key={r}
            onClick={() => setRole(r)}
            className={role === r ? "btn" : "btn-outline"}
          >
            {r === "reseller" ? "أنا موزع (ريسيلر)" : "أنا تاجر جملة"}
          </button>
        ))}
      </div>
      <input type="hidden" name="role" value={role} />
      <div>
        <label className="label">الاسم</label>
        <input name="full_name" required className="input" />
      </div>
      {role === "dealer" && (
        <div>
          <label className="label">اسم المحل / القناة</label>
          <input name="store_name" required className="input" />
        </div>
      )}
      <div>
        <label className="label">رقم الموبايل</label>
        <input name="phone" required className="input" dir="ltr" pattern="01[0125][0-9]{8}" placeholder="01xxxxxxxxx" />
      </div>
      <div>
        <label className="label">البريد الإلكتروني</label>
        <input name="email" type="email" required className="input" dir="ltr" />
      </div>
      <div>
        <label className="label">كلمة السر</label>
        <input name="password" type="password" minLength={8} required className="input" dir="ltr" />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
      <button className="btn w-full" disabled={pending}>إنشاء الحساب</button>
    </form>
  );
}
