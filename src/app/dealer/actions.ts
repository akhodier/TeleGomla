"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,،\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

function productFields(formData: FormData) {
  return {
    title: String(formData.get("title") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim(),
    category: String(formData.get("category") ?? "fashion"),
    wholesale_price: Number(formData.get("wholesale_price") ?? 0),
    suggested_price: formData.get("suggested_price") ? Number(formData.get("suggested_price")) : null,
    sizes: list(formData.get("sizes")),
    colors: list(formData.get("colors")),
    in_stock: formData.get("in_stock") === "on",
  };
}

export async function saveProduct(productId: string, formData: FormData) {
  await requireRole("dealer");
  const supabase = await createClient();
  const fields = productFields(formData);
  const publish = formData.get("intent") === "publish";
  if (publish && !(fields.wholesale_price > 0)) throw new Error("حط سعر الجملة قبل النشر");
  const { error } = await supabase
    .from("products")
    .update({ ...fields, ...(publish ? { status: "active" } : {}) })
    .eq("id", productId);
  if (error) throw error;
  revalidatePath("/dealer");
  redirect("/dealer");
}

export async function setProductStatus(productId: string, status: "active" | "archived" | "draft") {
  await requireRole("dealer");
  const supabase = await createClient();
  await supabase.from("products").update({ status }).eq("id", productId);
  revalidatePath("/dealer");
}

export async function toggleStock(productId: string, inStock: boolean) {
  await requireRole("dealer");
  const supabase = await createClient();
  await supabase.from("products").update({ in_stock: inStock }).eq("id", productId);
  revalidatePath("/dealer");
}

export async function createProduct(formData: FormData) {
  const dealer = await requireRole("dealer");
  const admin = createAdminClient();
  const images: string[] = [];
  for (const file of formData.getAll("images")) {
    if (!(file instanceof File) || file.size === 0) continue;
    if (!file.type.startsWith("image/") || file.size > 5_000_000) continue;
    const path = `${dealer.id}/${crypto.randomUUID()}.${file.type.split("/")[1] ?? "jpg"}`;
    const { error } = await admin.storage.from("product-images").upload(path, file, { contentType: file.type });
    if (error) throw error;
    images.push(admin.storage.from("product-images").getPublicUrl(path).data.publicUrl);
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .insert({ ...productFields(formData), in_stock: true, images, dealer_id: dealer.id, status: "active" });
  if (error) throw error;
  revalidatePath("/dealer");
  redirect("/dealer");
}
