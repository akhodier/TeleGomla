import "server-only";

/**
 * Minimal Bosta integration. Without BOSTA_API_KEY the booking is "manual":
 * the admin books it in the Bosta dashboard and types the tracking number later.
 * Check field names against Bosta's current API docs before going live.
 */
export async function createBostaDelivery(order: {
  code: string;
  customer_name: string;
  customer_phone: string;
  governorate: string;
  city: string;
  address: string;
  quantity: number;
  selling_price: number;
  shipping_fee: number;
  products?: { title?: string } | null;
}): Promise<{ courier: string; deliveryId: string | null; trackingNumber: string | null; note: string }> {
  const key = process.env.BOSTA_API_KEY;
  const cod = Number(order.selling_price) * order.quantity + Number(order.shipping_fee);
  if (!key) {
    return { courier: "bosta-manual", deliveryId: null, trackingNumber: null, note: `احجز يدويًا على بوسطة. التحصيل ${cod} ج.م` };
  }
  const [firstName, ...rest] = order.customer_name.trim().split(/\s+/);
  const res = await fetch(`${process.env.BOSTA_API_URL ?? "https://app.bosta.co/api/v2"}/deliveries`, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: key },
    body: JSON.stringify({
      type: 10, // package delivery
      specs: { packageDetails: { itemsCount: order.quantity, description: order.products?.title ?? "طلب" } },
      cod,
      businessReference: order.code,
      dropOffAddress: { city: order.governorate, firstLine: [order.city, order.address].filter(Boolean).join(" - ") },
      receiver: { firstName, lastName: rest.join(" ") || "-", phone: order.customer_phone },
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Bosta booking failed: ${json?.message ?? res.status}`);
  const data = json.data ?? json;
  return { courier: "bosta", deliveryId: data._id ?? null, trackingNumber: data.trackingNumber ?? null, note: "تم الحجز على بوسطة" };
}
