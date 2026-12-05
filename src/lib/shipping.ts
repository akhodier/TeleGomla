/** Shipping fee the customer pays, set by each reseller (falls back to the platform's suggested fee). */
export type ShipRates = { local: number | null; other: number | null; freeOver: number | null };

/** Cairo and Giza are the cheap zone for most Cairo couriers */
export const LOCAL_GOVERNORATES = ["القاهرة", "الجيزة"];

export function ratesFromProfile(p: { ship_fee_local?: number | string | null; ship_fee_other?: number | string | null; free_ship_over?: number | string | null } | null | undefined): ShipRates {
  const n = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  return { local: n(p?.ship_fee_local), other: n(p?.ship_fee_other), freeOver: n(p?.free_ship_over) };
}

export function shippingFee(rates: ShipRates, governorate: string, subtotal: number, fallback: number) {
  if (rates.freeOver && subtotal >= rates.freeOver) return 0;
  const local = rates.local ?? fallback;
  const other = rates.other ?? rates.local ?? fallback;
  return LOCAL_GOVERNORATES.includes(governorate) ? local : other;
}
