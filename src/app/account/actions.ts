"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function saveProfile(formData: FormData) {
  const me = await getProfile();
  if (!me) return;
  const supabase = await createClient();
  await supabase
    .from("profiles")
    .update({
      full_name: String(formData.get("full_name") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim(),
    })
    .eq("id", me.id);
  revalidatePath("/account");
}

/** The reseller sent money by InstaPay or a wallet; the admin checks it and approves the top-up. */
export async function requestTopup(_: unknown, formData: FormData) {
  const me = await getProfile();
  if (!me) return { error: "سجل دخول الأول" };
  const amount = Number(formData.get("amount"));
  const reference = String(formData.get("reference") ?? "").trim();
  if (!(amount >= 20)) return { error: "أقل مبلغ 20 ج.م" };
  if (reference.length < 3) return { error: "اكتب رقم العملية عشان نقدر نراجعها" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("topups")
    .insert({ profile_id: me.id, amount, method: String(formData.get("method") ?? "instapay"), reference });
  if (error) return { error: "حصلت مشكلة، حاول تاني" };
  revalidatePath("/account");
  return { ok: "طلب الشحن وصل. الرصيد هيتضاف أول ما نراجع التحويل." };
}
