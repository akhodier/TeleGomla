import { requireRole } from "@/lib/auth";
import { createProduct } from "../../actions";
import { ProductFields } from "../../product-form";

export default async function NewProduct() {
  await requireRole("dealer");
  return (
    <form action={createProduct} className="card space-y-3 max-w-2xl">
      <h1 className="text-xl font-bold">إضافة منتج يدويًا</h1>
      <ProductFields />
      <div>
        <label className="label">الصور</label>
        <input name="images" type="file" accept="image/*" multiple required className="input" />
      </div>
      <button className="btn">نشر المنتج</button>
    </form>
  );
}
