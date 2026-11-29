"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { normalizeSlug, slugError, waNumber } from "@/lib/store";

type StoreValues = { store_name: string; store_slug: string; store_bio: string; store_whatsapp: string };
export type StoreState = { error?: string; ok?: boolean; values?: StoreValues } | null;

export async function saveStore(prev: StoreState, formData: FormData): Promise<StoreState> {
  const values = Object.fromEntries(
    ["store_name", "store_slug", "store_bio", "store_whatsapp"].map((k) => [k, String(formData.get(k) ?? "")]),
  ) as StoreValues;
  const r = await save(formData);
  // React resets the form after the action, so hand back what they typed
  return { ...r, values };
}

async function save(formData: FormData): Promise<{ error?: string; ok?: boolean }> {
  const reseller = await requireRole("reseller");
  const slug = normalizeSlug(String(formData.get("store_slug") ?? ""));
  const err = slugError(slug);
  if (err) return { error: err };
  const name = String(formData.get("store_name") ?? "").trim().slice(0, 60);
  if (name.length < 2) return { error: "اكتب اسم المتجر" };
  const whatsapp = String(formData.get("store_whatsapp") ?? "").trim();
  if (whatsapp && !waNumber(whatsapp)) return { error: "رقم الواتساب لازم يكون موبايل مصري زي 01012345678" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      store_slug: slug,
      store_name: name,
      store_bio: String(formData.get("store_bio") ?? "").trim().slice(0, 300) || null,
      store_whatsapp: whatsapp || null,
    })
    .eq("id", reseller.id);
  if (error?.code === "23505") return { error: "الاسم ده مستخدم في متجر تاني، اختار اسم تاني" };
  if (error) return { error: "حصلت مشكلة، حاول تاني" };
  revalidatePath("/reseller/store");
  revalidatePath(`/s/${slug}`);
  return { ok: true };
}

export async function toggleInStore(listingId: string, inStore: boolean) {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  await supabase.from("listings").update({ in_store: inStore }).eq("id", listingId).eq("reseller_id", reseller.id);
  revalidatePath("/reseller/listings");
}
