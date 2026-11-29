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
    .not("dealer_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(60);
  if (q) query = query.ilike("title", `%${q}%`);
  const { data } = await query;
  const products = (data ?? []) as Product[];
  const { data: mine } = await supabase.from("listings").select("product_id").eq("reseller_id", reseller.id);
  const listed = new Set((mine ?? []).map((l) => l.product_id));
  const { data: imp } = await supabase
    .from("products")
    .select("*")
    .eq("reseller_id", reseller.id)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(40);
  const imports = (imp ?? []) as Product[];
  const { count: drafts } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("reseller_id", reseller.id)
    .eq("status", "draft");
  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "telgomlabot";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-2xl font-bold flex-1">منتجات التجار</h1>
        <Link href="/reseller/import" className="btn">استيراد من قناة</Link>
        <Link href="/reseller/store" className="btn-outline">متجري</Link>
        <Link href="/reseller/listings" className="btn-outline">منتجاتي وروابطي</Link>
        <Link href="/reseller/orders" className="btn-outline">طلباتي</Link>
      </div>
      {(drafts ?? 0) > 0 && (
        <Link href="/reseller/import" className="card block bg-amber-50 border-amber-200 text-sm font-semibold">
          عندك {drafts} منتج مستورد مستني مراجعتك وسعر البيع ←
        </Link>
      )}
      <section className="card space-y-2 text-sm">
        <h2 className="font-bold">جيب منتجات من أي قناة تليجرام</h2>
        <p>
          <b>قناة عامة؟</b> حط لينكها في <Link href="/reseller/import" className="underline">استيراد من قناة</Link> وهنجيب كل المنتجات مرة واحدة.
          <b> قناة خاصة؟</b> اعمل Forward للبوستات للبوت:
        </p>
        {reseller.telegram_user_id ? (
          <p>
            حسابك متربط بالبوت ✓. اعمل Forward لأي بوست منتج للبوت{" "}
            <a href={`https://t.me/${bot}`} className="underline" dir="ltr">@{bot}</a>{" "}
            وهيظهر هنا تحت «منتجات جبتها من تليجرام». انت اللي بتشتري من التاجر وتسلم البضاعة لمندوب بوسطة، واحنا بنحصل من العميل ونحولك.
          </p>
        ) : (
          <>
            <p>
              لو التاجر مش على المنصة، اربط حسابك بالبوت واعمل Forward لبوستات المنتجات. انت اللي بتشتري من التاجر وتسلم البضاعة لمندوب بوسطة، واحنا بنحصل من العميل ونحولك.
            </p>
            {reseller.telegram_link_code && (
              <a href={`https://t.me/${bot}?start=${reseller.telegram_link_code}`} target="_blank" rel="noreferrer" className="btn inline-block">
                اربط تليجرام
              </a>
            )}
          </>
        )}
      </section>

      {imports.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">منتجات جبتها من تليجرام</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {imports.map((p) => (
              <Link key={p.id} href={`/reseller/products/${p.id}`} className="card p-2 space-y-1 hover:border-emerald-400">
                {p.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0]} alt="" className="aspect-square w-full object-cover rounded-lg" />
                ) : (
                  <div className="aspect-square bg-stone-100 rounded-lg" />
                )}
                <div className="text-sm font-semibold line-clamp-2">{p.title}</div>
                <div className="flex text-xs items-center gap-1 flex-wrap">
                  <span className="flex-1">{p.source_chat_title ?? "تليجرام"}</span>
                  {Number(p.wholesale_price) === 0 && <span className="badge bg-amber-100 text-amber-700">حدد سعر الجملة</span>}
                  {listed.has(p.id) && <span className="badge bg-emerald-100 text-emerald-700">عندك لينك</span>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <h2 className="font-bold">منتجات تجار المنصة</h2>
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
