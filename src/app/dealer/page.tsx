import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { egp, PRODUCT_STATUS_AR } from "@/lib/labels";
import type { Product } from "@/lib/types";
import { setProductStatus, toggleStock } from "./actions";

export default async function DealerHome() {
  const dealer = await requireRole("dealer");
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("*")
    .eq("dealer_id", dealer.id)
    .neq("status", "archived")
    .order("created_at", { ascending: false });
  const products = (data ?? []) as Product[];
  const drafts = products.filter((p) => p.status === "draft");
  const active = products.filter((p) => p.status === "active");
  const botName = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-2xl font-bold flex-1">{dealer.store_name || "لوحة التاجر"}</h1>
        <Link href="/dealer/orders" className="btn-outline">الطلبات</Link>
        <Link href="/dealer/products/new" className="btn">منتج جديد</Link>
      </div>

      {!dealer.approved && (
        <p className="card bg-amber-50 border-amber-200 text-sm">
          حسابك تحت المراجعة. منتجاتك هتظهر للموزعين بعد ما الإدارة توافق على الحساب.
        </p>
      )}

      {!dealer.telegram_chat_id ? (
        <section className="card space-y-2 text-sm">
          <h2 className="font-bold">اربط قناة التليجرام</h2>
          <ol className="list-decimal pr-5 space-y-1">
            <li>ضيف البوت {botName ? <b dir="ltr">@{botName}</b> : "بتاعنا"} أدمن في قناة الجملة (صلاحية قراءة الرسائل).</li>
            <li>
              انشر في القناة الرسالة دي: <code className="badge text-base" dir="ltr">/link {dealer.telegram_link_code}</code>
            </li>
            <li>أي بوست فيه صور وسعر هيظهر هنا كمسودة. راجعه واضغط نشر.</li>
          </ol>
        </section>
      ) : (
        <p className="text-sm text-emerald-700">✅ قناة التليجرام مربوطة. رد على أي بوست بكلمة «خلص» لما المنتج يخلص.</p>
      )}

      {drafts.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">مسودات من التليجرام ({drafts.length}) - راجعها وانشرها</h2>
          <ProductGrid products={drafts} />
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-bold">المنتجات المنشورة ({active.length})</h2>
        {active.length ? <ProductGrid products={active} /> : <p className="text-sm text-stone-500">لسه مفيش منتجات منشورة.</p>}
      </section>
    </div>
  );
}

function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {products.map((p) => (
        <div key={p.id} className="card p-2 space-y-2">
          {p.images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.images[0]} alt="" className="aspect-square w-full object-cover rounded-lg" />
          ) : (
            <div className="aspect-square bg-stone-100 rounded-lg" />
          )}
          <div className="text-sm font-semibold line-clamp-2">{p.title}</div>
          <div className="flex items-center gap-1 text-xs">
            <span className="badge">{PRODUCT_STATUS_AR[p.status]}</span>
            {!p.in_stock && <span className="badge bg-red-100 text-red-700">خلص</span>}
            <span className="flex-1 text-left font-bold">{egp(p.wholesale_price)}</span>
          </div>
          <div className="flex gap-1 flex-wrap">
            <Link href={`/dealer/products/${p.id}`} className="btn-outline text-xs">تعديل</Link>
            {p.status === "active" && (
              <form action={toggleStock.bind(null, p.id, !p.in_stock)}>
                <button className="btn-outline text-xs">{p.in_stock ? "خلص" : "رجع متاح"}</button>
              </form>
            )}
            <form action={setProductStatus.bind(null, p.id, "archived")}>
              <button className="btn-outline text-xs text-red-600">حذف</button>
            </form>
          </div>
        </div>
      ))}
    </div>
  );
}
