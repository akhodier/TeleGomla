import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { OrderCard } from "@/components/order-card";
import { bookCourier } from "@/app/orders/actions";
import { egp, ORDER_STATUS_AR } from "@/lib/labels";
import type { Order, OrderStatus, Profile } from "@/lib/types";
import { connectTelegramBot, markPayoutPaid, rejectPayout, saveSettings, setDealerApproved, setTracking } from "./actions";
import { tg } from "@/lib/telegram/api";
import { headers } from "next/headers";

const TABS = { orders: "الطلبات", dealers: "التجار", payouts: "التحويلات", settings: "الإعدادات" } as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const me = await requireRole("admin");
  if (me.role !== "admin") return null;
  const { tab = "orders", status } = await searchParams;
  const db = createAdminClient();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">الإدارة</h1>
      <nav className="flex gap-2 flex-wrap">
        {Object.entries(TABS).map(([k, label]) => (
          <Link key={k} href={`/admin?tab=${k}`} className={tab === k ? "btn" : "btn-outline"}>{label}</Link>
        ))}
      </nav>
      {tab === "orders" && <Orders db={db} status={status as OrderStatus | undefined} />}
      {tab === "dealers" && <Dealers db={db} />}
      {tab === "payouts" && <Payouts db={db} />}
      {tab === "settings" && <Settings db={db} />}
    </div>
  );
}

type Db = ReturnType<typeof createAdminClient>;

async function Orders({ db, status }: { db: Db; status?: OrderStatus }) {
  let q = db.from("orders").select("*, products(title)").order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("status", status);
  const { data } = await q;
  const orders = (data ?? []) as (Order & { products: { title: string } })[];
  return (
    <div className="space-y-3">
      <div className="flex gap-1 flex-wrap text-xs">
        <Link href="/admin?tab=orders" className="badge">الكل</Link>
        {(Object.keys(ORDER_STATUS_AR) as OrderStatus[]).map((s) => (
          <Link key={s} href={`/admin?tab=orders&status=${s}`} className={`badge ${status === s ? "bg-emerald-100" : ""}`}>
            {ORDER_STATUS_AR[s]}
          </Link>
        ))}
      </div>
      {orders.map((o) => (
        <OrderCard
          key={o.id}
          order={o}
          role="admin"
          productTitle={o.products?.title}
          extra={
            <>
              {o.status === "accepted" && (
                <form action={bookCourier.bind(null, o.id)}>
                  <button className="btn">حجز بوسطة وشحن</button>
                </form>
              )}
              {o.status === "shipped" && (
                <form action={setTracking.bind(null, o.id)} className="flex gap-1">
                  <input name="tracking" defaultValue={o.tracking_number ?? ""} placeholder="رقم البوليصة" className="input w-36" />
                  <button className="btn-outline">حفظ</button>
                </form>
              )}
            </>
          }
        />
      ))}
      {!orders.length && <p className="text-sm text-stone-500">مفيش طلبات.</p>}
    </div>
  );
}

async function Dealers({ db }: { db: Db }) {
  const { data } = await db.from("profiles").select("*").eq("role", "dealer").order("created_at", { ascending: false });
  return (
    <div className="space-y-2">
      {((data ?? []) as Profile[]).map((d) => (
        <div key={d.id} className="card flex items-center gap-3 text-sm">
          <div className="flex-1">
            <b>{d.store_name || d.full_name}</b> · <span dir="ltr">{d.phone}</span>
            <br />
            {d.telegram_chat_id ? "قناة تليجرام مربوطة" : "القناة مش مربوطة"} · {d.approved ? "موافق عليه" : "تحت المراجعة"}
          </div>
          <form action={setDealerApproved.bind(null, d.id, !d.approved)}>
            <button className={d.approved ? "btn-outline text-red-600" : "btn"}>{d.approved ? "إيقاف" : "موافقة"}</button>
          </form>
        </div>
      ))}
    </div>
  );
}

async function Payouts({ db }: { db: Db }) {
  const { data } = await db
    .from("payouts")
    .select("*, profiles(full_name, store_name, role, phone)")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div className="space-y-2">
      {(data ?? []).map((p) => {
        const who = p.profiles as { full_name: string; store_name: string | null; role: string; phone: string | null };
        return (
          <div key={p.id} className="card text-sm space-y-1">
            <div className="flex gap-2">
              <b className="flex-1">{who.store_name || who.full_name} ({who.role === "dealer" ? "تاجر" : "موزع"})</b>
              <b>{egp(p.amount)}</b>
            </div>
            <div className="text-stone-600">{p.method} · <span dir="ltr">{p.details}</span> · {p.status}</div>
            {p.status === "requested" && (
              <div className="flex gap-2">
                <form action={markPayoutPaid.bind(null, p.id)} className="flex gap-1">
                  <input name="reference" placeholder="رقم العملية" className="input w-40" />
                  <button className="btn">اتحول</button>
                </form>
                <form action={rejectPayout.bind(null, p.id)}>
                  <button className="btn-outline text-red-600">رفض</button>
                </form>
              </div>
            )}
          </div>
        );
      })}
      {!data?.length && <p className="text-sm text-stone-500">مفيش طلبات تحويل.</p>}
    </div>
  );
}

async function Settings({ db }: { db: Db }) {
  const { data } = await db.from("settings").select("*");
  const get = (k: string) => (data ?? []).find((r) => r.key === k)?.value ?? "";
  const { data: fees } = await db.from("ledger_entries").select("amount").eq("kind", "platform_fee");
  const earned = (fees ?? []).reduce((s, r) => s + Number(r.amount), 0);
  return (
    <div className="grid md:grid-cols-2 gap-4 items-start">
    <form action={saveSettings} className="card space-y-3">
      <p className="text-sm">إجمالي رسوم المنصة من الطلبات المستلمة: <b>{egp(earned)}</b></p>
      <div>
        <label className="label">رسوم المنصة لكل طلب مستلم (تتخصم من التاجر)</label>
        <input name="platform_fee_per_order" type="number" min={0} defaultValue={get("platform_fee_per_order")} className="input" />
      </div>
      <div>
        <label className="label">مصاريف الشحن على العميل</label>
        <input name="default_shipping_fee" type="number" min={0} defaultValue={get("default_shipping_fee")} className="input" />
      </div>
      <div>
        <label className="label">رسوم الرفض عند الاستلام (تتخصم من الموزع)</label>
        <input name="refusal_fee" type="number" min={0} defaultValue={get("refusal_fee")} className="input" />
      </div>
      <button className="btn">حفظ</button>
    </form>
    <TelegramBot />
    </div>
  );
}

async function TelegramBot() {
  const hasToken = !!process.env.TELEGRAM_BOT_TOKEN;
  const hasSecret = !!process.env.TELEGRAM_WEBHOOK_SECRET;
  const h = await headers();
  const expected = `${process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host")}`}/api/telegram/webhook`;
  let username = "";
  let hook: { url: string; last_error_message?: string; pending_update_count: number } | null = null;
  let problem = "";
  if (hasToken) {
    try {
      username = (await tg<{ username: string }>("getMe", {})).username;
      hook = await tg("getWebhookInfo", {});
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim().replace(/^bot(?=\d)/, "");
      const looksRight = /^\d+:[\w-]{30,}$/.test(token);
      problem = /Unauthorized|Not Found/i.test(msg)
        ? "تليجرام رفض التوكن. اتأكد إن TELEGRAM_BOT_TOKEN هو التوكن الجديد من BotFather."
        : "مقدرناش نوصل لتليجرام.";
      if (!looksRight) problem += " شكل التوكن المحفوظ مش مظبوط: لازم يبقى أرقام ثم : ثم حروف، من غير كلمة bot ولا مسافات ولا علامات تنصيص.";
      problem += ` (${msg.replace(token, "…")})`;
    }
  }
  const connected = hook?.url === expected;
  return (
    <div className="card space-y-3">
      <h2 className="font-bold">بوت تليجرام</h2>
      {!hasToken && <p className="text-sm text-red-600">ضيف TELEGRAM_BOT_TOKEN في secrets بتاعة Cloudflare.</p>}
      {!hasSecret && <p className="text-sm text-red-600">ضيف TELEGRAM_WEBHOOK_SECRET في secrets بتاعة Cloudflare.</p>}
      {problem && <p className="text-sm text-red-600">{problem}</p>}
      {username && <p className="text-sm">البوت: <b dir="ltr">@{username}</b></p>}
      {hook && (
        <p className={`text-sm ${connected ? "text-green-700" : "text-amber-700"}`}>
          {connected ? "متوصل بالموقع ✓" : hook.url ? `متوصل بعنوان تاني: ${hook.url}` : "مش متوصل بالموقع لسه"}
        </p>
      )}
      {hook?.last_error_message && <p className="text-xs text-stone-500" dir="ltr">Last error: {hook.last_error_message}</p>}
      <form action={connectTelegramBot}>
        <button className="btn" disabled={!hasToken || !hasSecret || !!problem}>{connected ? "إعادة الربط" : "ربط البوت بالموقع"}</button>
      </form>
    </div>
  );
}
