import { GOVERNORATES } from "@/lib/labels";

/** Customer name, phone and address. Pass onGovernorate to react to the governorate (shipping fee). */
export function CustomerFields({ onGovernorate }: { onGovernorate?: (g: string) => void }) {
  return (
    <>
      <div>
        <label className="label">الاسم</label>
        <input name="customer_name" required className="input" />
      </div>
      <div>
        <label className="label">رقم الموبايل</label>
        <input name="customer_phone" required inputMode="tel" className="input" dir="ltr" placeholder="01xxxxxxxxx" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label">المحافظة</label>
          <select name="governorate" required className="input" defaultValue="" onChange={(e) => onGovernorate?.(e.target.value)}>
            <option value="" disabled>اختار</option>
            {GOVERNORATES.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">المنطقة / المدينة</label>
          <input name="city" className="input" />
        </div>
      </div>
      <div>
        <label className="label">العنوان بالتفصيل</label>
        <textarea name="address" required rows={2} className="input" placeholder="الشارع، رقم العمارة، الدور، علامة مميزة" />
      </div>
      <div>
        <label className="label">ملاحظات (اختياري)</label>
        <input name="notes" className="input" />
      </div>
    </>
  );
}

/** Size, color and quantity for one product (reseller's manual order form). */
export function ItemFields({ sizes, colors }: { sizes: string[]; colors: string[] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {sizes.length > 0 && (
        <div>
          <label className="label">المقاس</label>
          <select name="size" required className="input" defaultValue="">
            <option value="" disabled>اختار</option>
            {sizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      )}
      {colors.length > 0 && (
        <div>
          <label className="label">اللون</label>
          <select name="color" required className="input" defaultValue="">
            <option value="" disabled>اختار</option>
            {colors.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label className="label">الكمية</label>
        <input name="quantity" type="number" min={1} max={20} defaultValue={1} className="input" />
      </div>
    </div>
  );
}
