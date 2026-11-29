import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { egp } from "@/lib/labels";
import { waNumber } from "@/lib/store";

type StoreItem = { slug: string; price: number; title: string; image: string | null };

async function load(key: string) {
  const db = createAdminClient();
  const k = decodeURIComponent(key).toLowerCase();
  // A dot means the request came in on a reseller's own domain (see middleware)
  const { data: store } = await db
    .from("profiles")
    .select("id, store_name, store_bio, store_whatsapp, store_slug")
    .eq(k.includes(".") ? "custom_domain" : "store_slug", k)
    .eq("role", "reseller")
    .maybeSingle();
  if (!store) return null;
  const { data } = await db
    .from("listings")
    .select("slug, selling_price, products!inner(title, images, in_stock, status)")
    .eq("reseller_id", store.id)
    .eq("in_store", true)
    .eq("products.status", "active")
    .eq("products.in_stock", true)
    .order("created_at", { ascending: false })
    .limit(200);
  const items: StoreItem[] = (data ?? []).map((l) => {
    const p = l.products as unknown as { title: string; images: string[] };
    return { slug: l.slug, price: Number(l.selling_price), title: p.title, image: p.images[0] ?? null };
  });
  return { store, items };
}

export async function generateMetadata({ params }: { params: Promise<{ store: string }> }): Promise<Metadata> {
  const r = await load((await params).store);
  if (!r) return {};
  const name = r.store.store_name ?? "متجر";
  return {
    title: name,
    description: r.store.store_bio ?? "الدفع عند الاستلام - شحن لكل المحافظات",
    openGraph: { title: name, description: r.store.store_bio ?? "الدفع عند الاستلام", images: r.items[0]?.image ? [r.items[0].image] : [] },
  };
}

export default async function Storefront({ params, searchParams }: { params: Promise<{ store: string }>; searchParams: Promise<{ q?: string }> }) {
  const r = await load((await params).store);
  if (!r) notFound();
  const { q } = await searchParams;
  const items = q ? r.items.filter((i) => i.title.includes(q)) : r.items;
  const wa = waNumber(r.store.store_whatsapp);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <header className="text-center space-y-1 py-2">
        <h1 className="text-2xl font-bold">{r.store.store_name ?? "متجر"}</h1>
        {r.store.store_bio && <p className="text-stone-600 text-sm">{r.store.store_bio}</p>}
        <p className="text-xs text-stone-500">🚚 الدفع عند الاستلام · شحن لكل المحافظات</p>
        {wa && (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="btn-outline inline-block text-xs">
            كلمنا واتساب
          </a>
        )}
      </header>
      {r.items.length > 8 && (
        <form className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="دوري على موديل..." className="input" />
          <button className="btn">بحث</button>
        </form>
      )}
      {items.length === 0 && <p className="text-center text-stone-500 text-sm">مفيش منتجات دلوقتي.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {items.map((i) => (
          <Link key={i.slug} href={`/p/${i.slug}`} className="card p-2 space-y-1 hover:border-emerald-400">
            {i.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={i.image} alt="" className="aspect-square w-full object-cover rounded-lg" loading="lazy" />
            ) : (
              <div className="aspect-square bg-stone-100 rounded-lg" />
            )}
            <div className="text-sm font-semibold line-clamp-2">{i.title}</div>
            <div className="text-emerald-700 font-bold">{egp(i.price)}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
