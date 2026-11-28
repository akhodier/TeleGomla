import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/types";
import { saveProduct } from "../../actions";
import { ProductFields } from "../../product-form";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dealer = await requireRole("dealer");
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("*").eq("id", id).eq("dealer_id", dealer.id).maybeSingle();
  if (!data) notFound();
  const product = data as Product;

  return (
    <form action={saveProduct.bind(null, product.id)} className="card space-y-3 max-w-2xl">
      <h1 className="text-xl font-bold">{product.status === "draft" ? "مراجعة منتج من التليجرام" : "تعديل المنتج"}</h1>
      <div className="flex gap-2 overflow-x-auto">
        {product.images.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" className="h-28 w-28 object-cover rounded-lg" />
        ))}
      </div>
      <ProductFields product={product} />
      <div className="flex gap-2">
        {product.status === "draft" ? (
          <>
            <button name="intent" value="publish" className="btn">حفظ ونشر للموزعين</button>
            <button name="intent" value="save" className="btn-outline">حفظ كمسودة</button>
          </>
        ) : (
          <button name="intent" value="save" className="btn">حفظ</button>
        )}
      </div>
    </form>
  );
}
