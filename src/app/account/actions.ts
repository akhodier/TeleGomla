"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function savePayoutDetails(formData: FormData) {
  const me = await getProfile();
  if (!me) return;
  const supabase = await createClient();
  await supabase
    .from("profiles")
    .update({
      full_name: String(formData.get("full_name") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim(),
      payout_method: String(formData.get("payout_method") ?? ""),
      payout_details: String(formData.get("payout_details") ?? "").trim(),
    })
    .eq("id", me.id);
  revalidatePath("/account");
}

export async function requestPayout(_: unknown, formData: FormData) {
  const me = await getProfile();
  if (!me) return { error: "سجل دخول الأول" };
  if (!me.payout_method || !me.payout_details) return { error: "اكتب بيانات التحويل الأول" };
  const supabase = await createClient();
  const amount = Number(formData.get("amount"));
  const { data: bal } = await supabase.from("balances").select("balance").eq("profile_id", me.id).maybeSingle();
  const { data: open } = await supabase.from("payouts").select("amount").eq("profile_id", me.id).eq("status", "requested");
  const available = Number(bal?.balance ?? 0) - (open ?? []).reduce((s, p) => s + Number(p.amount), 0);
  if (!(amount >= 50)) return { error: "أقل مبلغ للتحويل 50 ج.م" };
  if (amount > available) return { error: "المبلغ أكبر من رصيدك المتاح" };
  const { error } = await supabase
    .from("payouts")
    .insert({ profile_id: me.id, amount, method: me.payout_method, details: me.payout_details });
  if (error) return { error: "حصلت مشكلة" };
  revalidatePath("/account");
  return { ok: "طلب التحويل وصل، هيتحول خلال أسبوع" };
}
