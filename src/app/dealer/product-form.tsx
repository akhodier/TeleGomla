import type { Product } from "@/lib/types";

const CATEGORIES: [string, string][] = [
  ["fashion", "ملابس"], ["shoes", "أحذية"], ["bags", "شنط"], ["accessories", "إكسسوارات"],
  ["home", "منزل"], ["beauty", "تجميل"], ["kids", "أطفال"], ["electronics", "إلكترونيات"], ["other", "أخرى"],
];

export function ProductFields({ product }: { product?: Partial<Product> }) {
  return (
    <>
      <div>
        <label className="label">اسم المنتج</label>
        <input name="title" required defaultValue={product?.title} className="input" />
      </div>
      <div>
        <label className="label">الوصف</label>
        <textarea name="description" rows={4} defaultValue={product?.description} className="input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">سعر الجملة (ج.م)</label>
          <input name="wholesale_price" type="number" min="1" step="0.5" required defaultValue={product?.wholesale_price || ""} className="input" />
        </div>
        <div>
          <label className="label">سعر بيع مقترح (اختياري)</label>
          <input name="suggested_price" type="number" min="0" step="0.5" defaultValue={product?.suggested_price ?? ""} className="input" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">المقاسات (افصل بفاصلة)</label>
          <input name="sizes" defaultValue={product?.sizes?.join("، ")} className="input" placeholder="S، M، L" />
        </div>
        <div>
          <label className="label">الألوان</label>
          <input name="colors" defaultValue={product?.colors?.join("، ")} className="input" placeholder="أسود، بيج" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 items-end">
        <div>
          <label className="label">القسم</label>
          <select name="category" defaultValue={product?.category ?? "fashion"} className="input">
            {CATEGORIES.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm pb-2">
          <input type="checkbox" name="in_stock" defaultChecked={product?.in_stock ?? true} /> متاح في المخزن
        </label>
      </div>
    </>
  );
}
