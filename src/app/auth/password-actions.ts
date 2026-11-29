"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile, homeFor } from "@/lib/auth";

async function siteOrigin() {
  const h = await headers();
  return process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host")}`;
}

export async function requestPasswordReset(_: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "اكتب البريد الإلكتروني" };
  const supabase = await createClient();
  const origin = await siteOrigin();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/account/password`,
  });
  // Same answer whether or not the email exists, so the form can't be used to find accounts.
  return { ok: "لو البريد ده مسجل عندنا، هيوصلك إيميل فيه رابط لتغيير كلمة السر." };
}

export async function updatePassword(_: unknown, formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "كلمة السر لازم تكون 8 حروف على الأقل" };
  if (password !== confirm) return { error: "كلمتين السر مش زي بعض" };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "مقدرناش نغير كلمة السر. اطلب رابط جديد وجرب تاني." };
  const me = await getProfile();
  redirect(me ? homeFor(me.role) : "/");
}
