import type { OrderStatus, ProductStatus } from "./types";

export const ORDER_STATUS_AR: Record<OrderStatus, string> = {
  new: "جديد - محتاج تأكيد",
  confirmed: "متأكد - عند التاجر",
  accepted: "التاجر بيجهزه",
  shipped: "مع شركة الشحن",
  delivered: "اتسلم",
  refused: "مرفوض عند الاستلام",
  returned: "رجع للتاجر",
  cancelled: "ملغي",
};

export const PRODUCT_STATUS_AR: Record<ProductStatus, string> = {
  draft: "مسودة",
  active: "منشور",
  archived: "مؤرشف",
};

/** Which order statuses each role may move an order to, from a given status. */
export const TRANSITIONS: Record<"reseller" | "dealer" | "admin", Partial<Record<OrderStatus, OrderStatus[]>>> = {
  reseller: { new: ["confirmed", "cancelled"], confirmed: ["cancelled"] },
  dealer: { confirmed: ["accepted", "cancelled"], accepted: ["shipped"] },
  admin: {
    new: ["confirmed", "cancelled"],
    confirmed: ["accepted", "cancelled"],
    accepted: ["shipped", "cancelled"],
    shipped: ["delivered", "refused"],
    refused: ["returned"],
  },
};

export const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الشرقية", "الدقهلية", "الغربية", "المنوفية",
  "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "الفيوم", "بني سويف",
  "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر", "مطروح", "شمال سيناء",
  "جنوب سيناء", "الوادي الجديد",
];

export function egp(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return `${v.toLocaleString("ar-EG", { maximumFractionDigits: 2 })} ج.م`;
}
