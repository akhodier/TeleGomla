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

export async function approveTopup(topupId: string) {
  const db = await admin();
  await db.from("topups").update({ status: "approved" }).eq("id", topupId).eq("status", "requested");
  revalidatePath("/admin");
}

export async function rejectTopup(topupId: string) {
  const db = await admin();
  await db.from("topups").update({ status: "rejected" }).eq("id", topupId).eq("status", "requested");
  revalidatePath("/admin");
}

export async function saveSettings(formData: FormData) {
  const db = await admin();
  for (const key of ["platform_fee_per_order", "free_orders", "default_shipping_fee"]) {
    const v = Number(formData.get(key));
    if (Number.isFinite(v) && v >= 0) await db.from("settings").upsert({ key, value: v });
  }
  const instructions = String(formData.get("topup_instructions") ?? "").trim();
  if (instructions) await db.from("settings").upsert({ key: "topup_instructions", value: instructions });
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
