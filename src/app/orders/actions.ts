"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/auth";
import { transitionsFor } from "@/lib/labels";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Order, OrderStatus } from "@/lib/types";
import { createBostaDelivery } from "@/lib/bosta";

export async function changeOrderStatus(orderId: string, to: OrderStatus, note?: string) {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  const db = createAdminClient();
  const { data: order } = await db.from("orders").select("*").eq("id", orderId).single<Order>();
  if (!order) throw new Error("Order not found");

  const role = profile.role;
  if (role === "reseller" && order.reseller_id !== profile.id) throw new Error("Not your order");
  if (role === "dealer" && order.dealer_id !== profile.id) throw new Error("Not your order");
  const allowed = transitionsFor(role, order);
  if (!allowed.includes(to)) throw new Error(`Cannot move order from ${order.status} to ${to}`);

  // Optimistic lock on the current status so two clicks can't both apply
  const { data: updated, error } = await db
    .from("orders")
    .update({ status: to })
    .eq("id", orderId)
    .eq("status", order.status)
    .select("id");
  if (error) throw error;
  if (!updated?.length) throw new Error("Order changed, refresh and try again");

  await db.from("order_events").insert({ order_id: orderId, status: to, note: note ?? null, actor_id: profile.id });
  revalidateAll();
}

/** Reseller import: the reseller has the item and says where Bosta should pick it up. */
export async function markReadyForPickup(orderId: string, formData: FormData) {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  const pickup = String(formData.get("pickup_address") ?? "").trim();
  if (pickup.length < 5) throw new Error("اكتب عنوان الاستلام");
  const db = createAdminClient();
  const { data: order } = await db.from("orders").select("reseller_id, dealer_id").eq("id", orderId).single();
  if (!order || order.dealer_id || (order.reseller_id !== profile.id && profile.role !== "admin")) throw new Error("Not your order");
  await db.from("orders").update({ pickup_address: pickup }).eq("id", orderId);
  await changeOrderStatus(orderId, "accepted", `الاستلام من: ${pickup}`);
}

/** Admin: book the courier for an accepted order, then mark it shipped. */
export async function bookCourier(orderId: string) {
  const profile = await getProfile();
  if (profile?.role !== "admin") throw new Error("Admins only");
  const db = createAdminClient();
  const { data: order } = await db.from("orders").select("*, products(title)").eq("id", orderId).single();
  if (!order || order.status !== "accepted") throw new Error("Order must be ready for pickup first");

  const booking = await createBostaDelivery(order);
  await db
    .from("orders")
    .update({ courier: booking.courier, courier_delivery_id: booking.deliveryId, tracking_number: booking.trackingNumber })
    .eq("id", orderId);
  await changeOrderStatus(orderId, "shipped", booking.note);
}

function revalidateAll() {
  revalidatePath("/reseller");
  revalidatePath("/reseller/orders");
  revalidatePath("/dealer");
  revalidatePath("/dealer/orders");
  revalidatePath("/admin");
  revalidatePath("/account");
}
