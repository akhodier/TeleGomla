"use server";

import { createOrderFromListing, type OrderInput } from "@/lib/orders";

export async function placeOrder(slug: string, _: unknown, formData: FormData) {
  if (formData.get("website")) return { error: "حصلت مشكلة" }; // honeypot field for bots
  return createOrderFromListing(slug, Object.fromEntries(formData) as unknown as OrderInput);
}
