import { customerSafeText } from "./source";

/** Post text for one product, the same everywhere the reseller shares from. */
export function productCaption(p: { title: string; description?: string; sizes?: string[]; colors?: string[]; price: string; source_chat_title?: string | null; source_chat_username?: string | null }) {
  // Customers never see the dealer's channel
  return [
    `✨ ${customerSafeText(p.title, p) || "منتج"}`,
    customerSafeText(p.description ?? "", p),
    p.sizes?.length ? `المقاسات: ${p.sizes.join(" - ")}` : "",
    p.colors?.length ? `الألوان: ${p.colors.join(" - ")}` : "",
    `💰 السعر: ${p.price}`,
    "🚚 الدفع عند الاستلام - شحن لكل المحافظات",
  ]
    .filter(Boolean)
    .join("\n");
}
