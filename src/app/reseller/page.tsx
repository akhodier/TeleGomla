import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { egp } from "@/lib/labels";
import type { Product } from "@/lib/types";

export default async function ResellerCatalog({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const reseller = await requireRole("reseller");
  const { q } = await searchParams;
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("*")
    .eq("status", "active")
    .eq("in_stock", true)
    .order("created_at", { ascending: false })
    .limit(60);
  if (q) query = query.ilike("title", `%${q}%`);
  const { data } = await query;
  const products = (data ?? []) as Product[];
  const { data: mine } = await supabase.from("listings").select("product_id").eq("reseller_id", reseller.id);
  const listed = new Set((mine ?? []).map((l) => l.product_id));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-2xl font-bold flex-1">منتجات التجار</h1>
        <Link href="/reseller/listings" className="btn-outline">منتجاتي وروابطي</Link>
        <Link href="/reseller/orders" className="btn-outline">طلباتي</Link>
      </div>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="دور على منتج..." className="input" />
        <button className="btn">بحث</button>
      </form>
      {products.length === 0 && <p className="text-stone-500 text-sm">مفيش منتجات لسه.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {products.map((p) => (
          <Link key={p.id} href={`/reseller/products/${p.id}`} className="card p-2 space-y-1 hover:border-emerald-400">
            {p.images[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.images[0]} alt="" className="aspect-square w-full object-cover rounded-lg" />
            ) : (
              <div className="aspect-square bg-stone-100 rounded-lg" />
            )}
            <div className="text-sm font-semibold line-clamp-2">{p.title}</div>
            <div className="flex text-xs items-center">
              <span className="flex-1">جملة: <b>{egp(p.wholesale_price)}</b></span>
              {listed.has(p.id) && <span className="badge bg-emerald-100 text-emerald-700">عندك</span>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
