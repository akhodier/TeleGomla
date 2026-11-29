import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleUpdate } from "@/lib/telegram/handle";
import type { TgUpdate } from "@/lib/telegram/api";

export const maxDuration = 26;

export async function POST(request: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const update = (await request.json()) as TgUpdate;
  try {
    await handleUpdate(createAdminClient(), update, process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin);
  } catch (error) {
    // Return 200 anyway so Telegram doesn't retry the same update forever
    console.error("telegram update failed", update.update_id, error);
  }
  return NextResponse.json({ ok: true });
}
