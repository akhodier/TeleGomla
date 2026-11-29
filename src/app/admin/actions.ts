"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { tg } from "@/lib/telegram/api";

async function admin() {
  const p = await requireRole("admin");
  if (p.role !== "admin") throw new Error("Admins only");
  return createAdminClient();
}

export async function setDealerApproved(dealerId: string, approved: boolean) {
  const db = await admin();
  await db.from("profiles").update({ approved }).eq("id", dealerId).eq("role", "dealer");
  revalidatePath("/admin");
}

export async function setTracking(orderId: string, formData: FormData) {
  const db = await admin();
  await db.from("orders").update({ tracking_number: String(formData.get("tracking") ?? "").trim() || null }).eq("id", orderId);
  revalidatePath("/admin");
}

export async function markPayoutPaid(payoutId: string, formData: FormData) {
  const db = await admin();
  await db
    .from("payouts")
    .update({ status: "paid", reference: String(formData.get("reference") ?? "").trim() || null })
    .eq("id", payoutId)
    .eq("status", "requested");
  revalidatePath("/admin");
}

export async function rejectPayout(payoutId: string) {
  const db = await admin();
  await db.from("payouts").update({ status: "rejected" }).eq("id", payoutId).eq("status", "requested");
  revalidatePath("/admin");
}

export async function saveSettings(formData: FormData) {
  const db = await admin();
  for (const key of ["platform_fee_per_order", "default_shipping_fee", "refusal_fee"]) {
    const v = Number(formData.get(key));
    if (Number.isFinite(v) && v >= 0) await db.from("settings").upsert({ key, value: v });
  }
  revalidatePath("/admin");
}

/** Points the Telegram bot at this site, using the token and secret saved in the host's secrets. */
export async function connectTelegramBot() {
  await admin();
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_WEBHOOK_SECRET) return;
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host")}`;
  await tg("setWebhook", {
    url: `${origin}/api/telegram/webhook`,
    secret_token: process.env.TELEGRAM_WEBHOOK_SECRET.trim(),
    allowed_updates: ["message", "channel_post", "edited_channel_post"],
  }).catch(() => undefined); // the status card below shows what Telegram reports
  revalidatePath("/admin");
}
