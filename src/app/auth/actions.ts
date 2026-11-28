"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor } from "@/lib/auth";
import type { Role } from "@/lib/types";

export async function signIn(_: unknown, formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error || !data.user) return { error: "البريد أو كلمة السر غلط" };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
  const next = String(formData.get("next") ?? "");
  redirect(next.startsWith("/") ? next : homeFor((profile?.role as Role) ?? "reseller"));
}

export async function signUp(_: unknown, formData: FormData) {
  const role = formData.get("role") === "dealer" ? "dealer" : "reseller";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    options: {
      data: {
        role,
        full_name: String(formData.get("full_name") ?? "").trim(),
        phone: String(formData.get("phone") ?? "").trim(),
        store_name: role === "dealer" ? String(formData.get("store_name") ?? "").trim() : null,
      },
    },
  });
  if (error) return { error: error.message };
  if (!data.session) return { ok: "تم إنشاء الحساب. افتح الإيميل لتأكيد الحساب ثم سجل دخول." };
  redirect(homeFor(role));
}
