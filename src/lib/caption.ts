/** Post text for one product, the same everywhere the reseller shares from. */
export function productCaption(p: { title: string; description?: string; sizes?: string[]; colors?: string[]; price: string }) {
  return [
    `✨ ${p.title}`,
    p.description ?? "",
    p.sizes?.length ? `المقاسات: ${p.sizes.join(" - ")}` : "",
    p.colors?.length ? `الألوان: ${p.colors.join(" - ")}` : "",
    `💰 السعر: ${p.price}`,
    "🚚 الدفع عند الاستلام - شحن لكل المحافظات",
  ]
    .filter(Boolean)
    .join("\n");
}
