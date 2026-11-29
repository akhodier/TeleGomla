"use client";

import { useActionState } from "react";
import Link from "next/link";
import { requestPasswordReset } from "../auth/password-actions";

export function ForgotForm({ expired }: { expired?: boolean }) {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  return (
    <form action={action} className="card space-y-3 max-w-sm mx-auto">
      <h1 className="text-xl font-bold">نسيت كلمة السر</h1>
      {expired && <p className="text-sm text-red-600">الرابط انتهى أو اتستخدم قبل كده. اطلب رابط جديد.</p>}
      <p className="text-sm text-gray-600">اكتب بريدك وهنبعتلك رابط تغير بيه كلمة السر.</p>
      <div>
        <label className="label">البريد الإلكتروني</label>
        <input name="email" type="email" required className="input" dir="ltr" />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
      <button className="btn w-full" disabled={pending}>ابعت الرابط</button>
      <p className="text-sm text-center"><Link href="/login" className="underline">رجوع لتسجيل الدخول</Link></p>
    </form>
  );
}
