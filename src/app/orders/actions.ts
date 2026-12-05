"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/auth";
import { transitionsFor } from "@/lib/labels";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Order, OrderStatus } from "@/lib/types";
import { redirect } from "next/navigation";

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
  // Confirming charges the platform fee from the prepaid balance (see charge_order_fee)
  if (error?.message.includes("insufficient_balance")) redirect("/account?need=topup");
  if (error) throw error;
  if (!updated?.length) throw new Error("Order changed, refresh and try again");

  await db.from("order_events").insert({ order_id: orderId, status: to, note: note ?? null, actor_id: profile.id });
  revalidateAll();
}

/** Whoever ships the order (dealer, or the reseller for their own imports) records the courier and tracking number. */
export async function markShipped(orderId: string, formData: FormData) {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  const courier = String(formData.get("courier") ?? "").trim() || null;
  const tracking = String(formData.get("tracking") ?? "").trim() || null;
  const db = createAdminClient();
  const { data: order } = await db.from("orders").select("*").eq("id", orderId).single<Order>();
  if (!order || !transitionsFor(profile.role, order).includes("shipped")) throw new Error("Not allowed");
  if (profile.role === "dealer" && order.dealer_id !== profile.id) throw new Error("Not your order");
  if (profile.role === "reseller" && order.reseller_id !== profile.id) throw new Error("Not your order");
  await db.from("orders").update({ courier, tracking_number: tracking }).eq("id", orderId);
  await changeOrderStatus(orderId, "shipped", [courier, tracking].filter(Boolean).join(" - ") || undefined);
}

function revalidateAll() {
  revalidatePath("/reseller");
  revalidatePath("/reseller/orders");
  revalidatePath("/dealer");
  revalidatePath("/dealer/orders");
  revalidatePath("/admin");
  revalidatePath("/account");
}

/** Applies one status change to every order of a customer's cart that the user may move. */
export async function changeOrdersStatus(orderIds: string[], to: OrderStatus) {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  const db = createAdminClient();
  const { data } = await db.from("orders").select("*").in("id", orderIds);
  const movable = ((data ?? []) as Order[]).filter(
    (o) => owns(profile, o) && transitionsFor(profile.role, o).includes(to),
  );
  if (!movable.length) throw new Error("Nothing to change");
  for (const o of movable) await changeOrderStatus(o.id, to);
}

/** Ships every order of a cart that the user ships themselves, with one courier and tracking number. */
export async function markOrdersShipped(orderIds: string[], formData: FormData) {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  const db = createAdminClient();
  const { data } = await db.from("orders").select("*").in("id", orderIds);
  for (const o of ((data ?? []) as Order[]).filter((o) => owns(profile, o) && transitionsFor(profile.role, o).includes("shipped"))) {
    await markShipped(o.id, formData);
  }
}

/** Reseller marks orders as bought from the dealer (or undoes it). */
export async function markSourced(orderIds: string[], done: boolean) {
  const profile = await getProfile();
  if (!profile || profile.role !== "reseller") throw new Error("Not allowed");
  const db = createAdminClient();
  await db
    .from("orders")
    .update({ sourced_at: done ? new Date().toISOString() : null })
    .in("id", orderIds)
    .eq("reseller_id", profile.id);
  revalidateAll();
}

/** Reseller marks the goods as arrived from the dealer (or undoes it). */
export async function markReceived(orderIds: string[], done: boolean) {
  const profile = await getProfile();
  if (!profile || profile.role !== "reseller") throw new Error("Not allowed");
  const db = createAdminClient();
  const now = new Date().toISOString();
  await db
    .from("orders")
    .update(done ? { received_at: now } : { received_at: null })
    .in("id", orderIds)
    .eq("reseller_id", profile.id);
  // Arrived implies it was ordered
  if (done) await db.from("orders").update({ sourced_at: now }).in("id", orderIds).eq("reseller_id", profile.id).is("sourced_at", null);
  revalidateAll();
}

function owns(profile: { id: string; role: string }, o: Order) {
  if (profile.role === "reseller") return o.reseller_id === profile.id;
  if (profile.role === "dealer") return o.dealer_id === profile.id;
  return profile.role === "admin";
}
