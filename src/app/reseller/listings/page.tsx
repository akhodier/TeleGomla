import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { egp } from "@/lib/labels";
import { deleteListing } from "../actions";

export default async function MyListings() {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("id, slug, selling_price, product_id, products(title, wholesale_price, images, in_stock, status)")
    .eq("reseller_id", reseller.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-bold flex-1">منتجاتي وروابطي</h1>
        <Link href="/reseller/orders/new" className="btn">تسجيل طلب يدوي</Link>
      </div>
      <div className="space-y-2">
        {(data ?? []).map((l) => {
          const p = l.products as unknown as { title: string; wholesale_price: number; images: string[]; in_stock: boolean; status: string };
          return (
            <div key={l.id} className="card flex items-center gap-3 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images[0] && <img src={p.images[0]} alt="" className="h-14 w-14 rounded object-cover" />}
              <div className="flex-1 text-sm">
                <div className="font-semibold">{p.title}</div>
                <div>
                  بيع {egp(l.selling_price)} · ربح {egp(Number(l.selling_price) - Number(p.wholesale_price))}
                  {(!p.in_stock || p.status !== "active") && <span className="badge bg-red-100 text-red-700 mr-2">مش متاح</span>}
                </div>
              </div>
              <Link href={`/reseller/products/${l.product_id}#share`} className="btn-outline text-xs">مشاركة</Link>
              <form action={deleteListing.bind(null, l.id)}>
                <button className="btn-outline text-xs text-red-600">حذف</button>
              </form>
            </div>
          );
        })}
        {!data?.length && <p className="text-sm text-stone-500">لسه ما ضفتش منتجات. اختار من <Link href="/reseller" className="underline">منتجات التجار</Link>.</p>}
      </div>
    </div>
  );
}
