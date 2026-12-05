import Link from "next/link";
import { headers } from "next/headers";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { egp } from "@/lib/labels";
import { productUrl, storeUrl } from "@/lib/store";
import { WhatsAppShare } from "@/components/whatsapp-share";
import { productCaption } from "@/lib/caption";
import { deleteListing } from "../actions";
import { toggleInStore } from "../store/actions";
import { SourceLine } from "@/components/source-line";

type Row = {
  id: string; slug: string; selling_price: number; product_id: string; in_store: boolean; last_shared_at: string | null; share_count: number;
  products: { dealer_id: string | null; source_chat_title: string | null; source_chat_username: string | null; source_message_id: number | null; source_posted_at: string | null; title: string; description: string; wholesale_price: number; images: string[]; sizes: string[]; colors: string[]; in_stock: boolean; status: string; reseller_id: string | null };
};

export default async function MyListings({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const reseller = await requireRole("reseller");
  const { show } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("id, slug, selling_price, product_id, in_store, last_shared_at, share_count, products(dealer_id, source_chat_title, source_chat_username, source_message_id, source_posted_at, title, description, wholesale_price, images, sizes, colors, in_stock, status, reseller_id)")
    .eq("reseller_id", reseller.id)
    .order("created_at", { ascending: false });
  const all = (data ?? []) as unknown as Row[];
  const rows = show === "unshared" ? all.filter((l) => !l.share_count) : all;
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host")}`;
  const store = reseller.store_slug ? storeUrl(reseller.store_slug, origin, reseller.custom_domain) : null;
  const unshared = all.filter((l) => !l.share_count).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-2xl font-bold flex-1">منتجاتي وروابطي</h1>
        <Link href="/reseller/store" className="btn-outline">متجري</Link>
        <Link href="/reseller/orders/new" className="btn">تسجيل طلب يدوي</Link>
      </div>
      {store ? (
        <p className="text-sm">
          متجرك: <a href={store} target="_blank" rel="noreferrer" className="underline" dir="ltr">{store}</a>
        </p>
      ) : (
        <p className="card text-sm">
          اعمل متجرك عشان كل منتجاتك تبقى في لينك واحد. <Link href="/reseller/store" className="underline">اعمل المتجر</Link>
        </p>
      )}
      <div className="flex gap-2 text-sm">
        <Link href="/reseller/listings" className={show ? "btn-outline" : "btn"}>الكل ({all.length})</Link>
        <Link href="/reseller/listings?show=unshared" className={show ? "btn" : "btn-outline"}>لسه ما اتشاركش ({unshared})</Link>
      </div>
      <div className="space-y-2">
        {rows.map((l) => {
          const p = l.products;
          const own = Boolean(p.reseller_id);
          const profit = own ? Number(l.selling_price) : Number(l.selling_price) - Number(p.wholesale_price);
          const url = productUrl(l.slug, origin, reseller);
          return (
            <div key={l.id} className="card flex items-center gap-3 p-2 flex-wrap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images[0] && <img src={p.images[0]} alt="" className="h-14 w-14 rounded object-cover" />}
              <div className="flex-1 text-sm min-w-40">
                <div className="font-semibold">{p.title}</div>
                <SourceLine p={p} className="block text-xs text-ink/60" />
                <div>
                  بيع {egp(l.selling_price)} · {own ? `جملة ${egp(p.wholesale_price)}` : `ربح ${egp(profit)}`}
                  {(!p.in_stock || p.status !== "active") && <span className="badge bg-danger/10 text-danger mr-2">مش متاح</span>}
                  {!l.in_store && <span className="badge bg-ink/5 text-ink/70 mr-2">مخفي من المتجر</span>}
                  {l.share_count > 0 && <span className="badge bg-money/10 text-money mr-2">اتشارك {l.share_count}×</span>}
                </div>
              </div>
              <WhatsAppShare
                text={productCaption({ title: p.title, description: p.description, sizes: p.sizes, colors: p.colors, price: egp(l.selling_price) })}
                url={url}
                image={p.images[0]}
                listingId={l.id}
                label="واتساب"
                className="btn text-xs"
              />
              <Link href={`/reseller/products/${l.product_id}#share`} className="btn-outline text-xs">مشاركة</Link>
              <form action={toggleInStore.bind(null, l.id, !l.in_store)}>
                <button className="btn-outline text-xs">{l.in_store ? "إخفاء من المتجر" : "إظهار في المتجر"}</button>
              </form>
              <form action={deleteListing.bind(null, l.id)}>
                <button className="btn-outline text-xs text-danger">حذف</button>
              </form>
            </div>
          );
        })}
        {!all.length && (
          <p className="text-sm text-ink/60">
            لسه ما ضفتش منتجات. <Link href="/reseller/import" className="underline">استورد من قناة تليجرام</Link> أو اختار من{" "}
            <Link href="/reseller" className="underline">منتجات التجار</Link>.
          </p>
        )}
      </div>
    </div>
  );
}
