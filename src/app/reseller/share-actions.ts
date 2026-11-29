"use server";

import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/** Remembers that the reseller shared a product, so their list shows what's left to share. */
export async function markShared(listingId: string) {
  const reseller = await requireRole("reseller");
  const db = createAdminClient();
  const { data } = await db.from("listings").select("share_count").eq("id", listingId).eq("reseller_id", reseller.id).maybeSingle();
  if (!data) return;
  await db
    .from("listings")
    .update({ share_count: Number(data.share_count) + 1, last_shared_at: new Date().toISOString() })
    .eq("id", listingId)
    .eq("reseller_id", reseller.id);
}
