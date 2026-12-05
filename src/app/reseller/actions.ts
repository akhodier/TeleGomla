"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createOrderFromListing, type OrderInput } from "@/lib/orders";
import { newSlug } from "@/lib/slug";
import { copyImagesToStorage } from "@/lib/images";
import { createAdminClient } from "@/lib/supabase/admin";

export async function saveListing(productId: string, formData: FormData) {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select("wholesale_price, reseller_id, status, images").eq("id", productId).single();
  if (!product) throw new Error("المنتج مش موجود");
  const price = Number(formData.get("selling_price"));
  if (!(price > Number(product.wholesale_price))) throw new Error("سعر البيع لازم يكون أعلى من سعر الجملة");
  // A draft from a channel import goes live once the reseller prices it
  if (product.reseller_id === reseller.id && product.status === "draft") {
    const images = await copyImagesToStorage(createAdminClient(), `r-${reseller.id}`, product.images);
    await supabase.from("products").update({ status: "active", images }).eq("id", productId).eq("reseller_id", reseller.id);
  }

  const { data: existing } = await supabase
    .from("listings")
    .select("id")
    .eq("reseller_id", reseller.id)
    .eq("product_id", productId)
    .maybeSingle();
  if (existing) {
    await supabase.from("listings").update({ selling_price: price }).eq("id", existing.id);
  } else {
    const { error } = await supabase
      .from("listings")
      .insert({ reseller_id: reseller.id, product_id: productId, selling_price: price, slug: newSlug() });
    if (error) throw error;
  }
  revalidatePath(`/reseller/products/${productId}`);
  redirect(`/reseller/products/${productId}#share`);
}

export async function deleteListing(listingId: string) {
  await requireRole("reseller");
  const supabase = await createClient();
  await supabase.from("listings").delete().eq("id", listingId);
  revalidatePath("/reseller/listings");
}

/** Reseller types in an order they got over chat. It starts as confirmed since they talked to the customer. */
export async function createManualOrder(_: unknown, formData: FormData) {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const listingId = String(formData.get("listing_id") ?? "");
  const { data: listing } = await supabase.from("listings").select("slug").eq("id", listingId).eq("reseller_id", reseller.id).maybeSingle();
  if (!listing) return { error: "اختار منتج من منتجاتك" };
  const result = await createOrderFromListing(listing.slug, Object.fromEntries(formData) as unknown as OrderInput, {
    confirmed: true,
    actorId: reseller.id,
    resellerId: reseller.id,
  });
  if ("error" in result) return result;
  redirect("/reseller/orders");
}

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[،,\-\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Reseller fixes the details of a product they imported from Telegram. */
export async function updateImport(productId: string, formData: FormData) {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const wholesale = Number(formData.get("wholesale_price"));
  if (!(wholesale > 0)) throw new Error("اكتب سعر الجملة اللي هتشتري بيه");
  const { error } = await supabase
    .from("products")
    .update({
      title: String(formData.get("title") ?? "").trim() || "منتج",
      description: String(formData.get("description") ?? "").trim(),
      wholesale_price: wholesale,
      sizes: list(formData.get("sizes")),
      colors: list(formData.get("colors")),
      in_stock: formData.get("in_stock") === "on",
    })
    .eq("id", productId)
    .eq("reseller_id", reseller.id);
  if (error) throw error;
  revalidatePath(`/reseller/products/${productId}`);
  revalidatePath("/reseller");
}

export async function archiveImport(productId: string) {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  await supabase.from("products").update({ status: "archived" }).eq("id", productId).eq("reseller_id", reseller.id);
  revalidatePath("/reseller");
  redirect("/reseller");
}
