"use client";

import { useActionState } from "react";
import { updatePassword } from "../../auth/password-actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, null);
  return (
    <form action={action} className="card space-y-3 max-w-sm mx-auto">
      <h1 className="text-xl font-bold">كلمة سر جديدة</h1>
      <div>
        <label className="label">كلمة السر الجديدة</label>
        <input name="password" type="password" minLength={8} required className="input" dir="ltr" />
      </div>
      <div>
        <label className="label">اكتبها تاني</label>
        <input name="confirm" type="password" minLength={8} required className="input" dir="ltr" />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>حفظ</button>
    </form>
  );
}
