import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { waNumber } from "@/lib/store";
import { customerSafeText } from "@/lib/source";
import { ProductTile } from "@/components/product-tile";
import { CartButton } from "@/components/cart-button";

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
    .select("slug, selling_price, products!inner(title, images, in_stock, status, source_chat_title, source_chat_username)")
    .eq("reseller_id", store.id)
    .eq("in_store", true)
    .eq("products.status", "active")
    .eq("products.in_stock", true)
    .order("created_at", { ascending: false })
    .limit(200);
  const items: StoreItem[] = (data ?? []).map((l) => {
    const p = l.products as unknown as { title: string; images: string[]; source_chat_title: string | null; source_chat_username: string | null };
    return { slug: l.slug, price: Number(l.selling_price), title: customerSafeText(p.title, p) || "منتج", image: p.images[0] ?? null };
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
      <header className="mx-[calc(50%-50vw)] -mt-6 mb-8 bg-ink pt-8 pb-6 text-white">
        <div className="max-w-4xl mx-auto px-4 space-y-2">
        <h1 className="text-4xl text-tag">{r.store.store_name ?? "متجر"}</h1>
        {r.store.store_bio && <p className="text-white/80 text-sm max-w-xl">{r.store.store_bio}</p>}
        <p className="text-xs text-white/60">الدفع عند الاستلام، وبنشحن لكل المحافظات. ضيف كذا منتج للسلة واطلبهم مرة واحدة.</p>
        {wa && (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="btn bg-tag text-ink hover:bg-white inline-flex text-xs">
            كلمنا واتساب
          </a>
        )}
        </div>
      </header>
      {r.items.length > 8 && (
        <form className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="دوري على موديل..." className="input" />
          <button className="btn">بحث</button>
        </form>
      )}
      {items.length === 0 && <p className="text-center text-ink/60 text-sm">مفيش منتجات دلوقتي.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-6">
        {items.map((i) => (
          <ProductTile key={i.slug} href={`/p/${i.slug}`} image={i.image} title={i.title} price={i.price} />
        ))}
      </div>
      <CartButton />
      <div className="h-16" />
    </div>
  );
}
