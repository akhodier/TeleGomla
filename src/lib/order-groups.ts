import type { Order } from "./types";
import { productSource, type SourceFields } from "./source";
import { egp } from "./labels";

export type OrderProduct = SourceFields & { title: string; images: string[] };
export type OrderRow = Order & { products: OrderProduct | null };

/** Orders placed together in one cart, newest first. Older orders without a checkout stand alone. */
export function groupByCheckout(orders: OrderRow[]) {
  const groups = new Map<string, OrderRow[]>();
  for (const o of orders) {
    const key = o.checkout_id ?? o.id;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  return [...groups.entries()].map(([key, rows]) => {
    rows.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.code.localeCompare(b.code));
    // The row that carries the shipping fee is the customer's order number
    const head = rows.find((r) => Number(r.shipping_fee) > 0) ?? rows[0];
    const subtotal = rows.reduce((n, r) => n + Number(r.selling_price) * r.quantity, 0);
    const shipping = rows.reduce((n, r) => n + Number(r.shipping_fee), 0);
    const wholesale = rows.reduce((n, r) => n + Number(r.wholesale_price) * r.quantity, 0);
    const fee = rows.reduce((n, r) => n + Number(r.platform_fee), 0);
    return { key, head, rows, subtotal, shipping, cod: subtotal + shipping, profit: subtotal - wholesale, fee };
  });
}

/** Lines the reseller still has to buy, grouped by dealer / channel. */
export function groupBySource(orders: OrderRow[], dealerNames: Record<string, string | null>) {
  const groups = new Map<string, { source: ReturnType<typeof productSource>; rows: OrderRow[] }>();
  for (const o of orders) {
    const p = { ...(o.products ?? {}), dealer_id: o.dealer_id };
    const source = productSource(p, o.dealer_id ? dealerNames[o.dealer_id] : null);
    const g = groups.get(source.key) ?? { source, rows: [] };
    g.rows.push(o);
    groups.set(source.key, g);
  }
  return [...groups.values()]
    .map((g) => ({
      ...g,
      pieces: g.rows.reduce((n, r) => n + r.quantity, 0),
      wholesale: g.rows.reduce((n, r) => n + Number(r.wholesale_price) * r.quantity, 0),
      items: aggregate(g.rows),
    }))
    .sort((a, b) => b.pieces - a.pieces);
}

type Item = { title: string; size: string | null; color: string | null; qty: number; wholesale: number; postUrl: string | null; image: string | null; postedAt: string | null; codes: string[] };

/** Same product, size and colour across customers become one line with the total quantity. */
export function aggregate(rows: OrderRow[]): Item[] {
  const m = new Map<string, Item>();
  for (const r of rows) {
    const k = [r.product_id, r.size ?? "", r.color ?? ""].join("|");
    const s = productSource({ ...(r.products ?? {}), dealer_id: r.dealer_id });
    const it = m.get(k) ?? {
      title: r.products?.title ?? "منتج",
      size: r.size,
      color: r.color,
      qty: 0,
      wholesale: Number(r.wholesale_price),
      postUrl: s.postUrl,
      image: r.products?.images?.[0] ?? null,
      postedAt: s.postedAt,
      codes: [],
    };
    it.qty += r.quantity;
    it.codes.push(r.code);
    m.set(k, it);
  }
  return [...m.values()];
}

const variant = (i: { size: string | null; color: string | null }) => [i.size && `مقاس ${i.size}`, i.color].filter(Boolean).join(" - ");

/** Message to the dealer when the reseller picks the goods up / receives them. */
export function bulkOrderText(items: Item[], from: string) {
  const lines = items.map((it, i) => `${(i + 1).toLocaleString("ar-EG")}) ${it.title}${variant(it) ? ` (${variant(it)})` : ""} × ${it.qty.toLocaleString("ar-EG")}${it.postUrl ? `\n   ${it.postUrl}` : ""}`);
  const pieces = items.reduce((n, i) => n + i.qty, 0);
  const total = items.reduce((n, i) => n + i.qty * i.wholesale, 0);
  return [`السلام عليكم، ده طلب ${from}:`, ...lines, `الإجمالي: ${pieces.toLocaleString("ar-EG")} قطعة · ${egp(total)} جملة`].join("\n");
}

/** Message to the dealer when the dealer ships straight to each customer. */
export function dropShipText(rows: OrderRow[], from: string, mixedCheckouts: Set<string> = new Set()) {
  const byCustomer = groupByCheckout(rows);
  const blocks = byCustomer.map((g) => {
    const mixed = mixedCheckouts.has(g.key);
    const h = g.head;
    const items = g.rows.map((r) => `  - ${r.products?.title ?? "منتج"}${variant(r) ? ` (${variant(r)})` : ""} × ${r.quantity.toLocaleString("ar-EG")}`);
    return [
      `طلب #${h.code}: ${h.customer_name} - ${h.customer_phone}`,
      `  ${[h.governorate, h.city, h.address].filter(Boolean).join(" - ")}`,
      ...items,
      `  التحصيل من العميل: ${egp(g.cod)}${mixed ? " (تمن المنتجات دي بس" + (g.shipping ? " + الشحن" : "") + ")" : ""}`,
      ...(mixed ? ["  ملحوظة: العميل طالب منتجات تانية من تاجر تاني، هتوصله في شحنة لوحدها."] : []),
    ].join("\n");
  });
  const sender = from.replace(/^من /, "") || "المتجر";
  return [
    `السلام عليكم، طلبات ${from} للشحن للعملاء مباشرة:`,
    ...blocks,
    `مهم: ابعت الشحنة باسم «${sender}» ومن غير اسم محلك أو كارت أو أي ورق فيه رقمك أو قناتك.`,
  ].join("\n\n");
}

/** Checkouts whose lines come from more than one dealer / channel */
export function mixedCheckouts(orders: OrderRow[]) {
  const sources = new Map<string, Set<string>>();
  for (const o of orders) {
    const k = o.checkout_id ?? o.id;
    const set = sources.get(k) ?? new Set<string>();
    set.add(productSource({ ...(o.products ?? {}), dealer_id: o.dealer_id }).key);
    sources.set(k, set);
  }
  return new Set([...sources].filter(([, s]) => s.size > 1).map(([k]) => k));
}
