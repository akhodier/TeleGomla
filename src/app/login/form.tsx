"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signIn } from "../auth/actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="card space-y-3 max-w-sm mx-auto">
      <h1 className="text-xl font-bold">تسجيل الدخول</h1>
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label className="label">البريد الإلكتروني</label>
        <input name="email" type="email" required className="input" dir="ltr" />
      </div>
      <div>
        <label className="label">كلمة السر</label>
        <input name="password" type="password" required className="input" dir="ltr" />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>دخول</button>
      <p className="text-sm text-center"><Link href="/forgot" className="underline">نسيت كلمة السر؟</Link></p>
    </form>
  );
}
