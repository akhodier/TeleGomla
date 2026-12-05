import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CheckoutCard } from "@/components/checkout-card";
import { bulkOrderText, dropShipText, groupByCheckout, groupBySource, mixedCheckouts, type OrderRow } from "@/lib/order-groups";
import { egp, statusLabel } from "@/lib/labels";
import { isStale, postedLabel } from "@/lib/source";
import { markReceived, markSourced } from "@/app/orders/actions";
import { SendToDealer } from "./send-to-dealer";

const PRODUCT_FIELDS = "title, images, dealer_id, source_chat_title, source_chat_username, source_message_id, source_posted_at, created_at";

export default async function ResellerOrders({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const reseller = await requireRole("reseller");
  const { tab } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select(`*, products(${PRODUCT_FIELDS})`)
    .eq("reseller_id", reseller.id)
    .order("created_at", { ascending: false })
    .limit(300);
  const orders = (data ?? []) as OrderRow[];

  // profiles RLS hides other users, so read dealers' shop names with the service role
  const dealerIds = [...new Set(orders.map((o) => o.dealer_id).filter(Boolean))] as string[];
  const { data: dealers } = dealerIds.length
    ? await createAdminClient().from("profiles").select("id, store_name").in("id", dealerIds)
    : { data: [] };
  const dealerNames = Object.fromEntries((dealers ?? []).map((d) => [d.id, d.store_name as string | null]));

  const checkouts = groupByCheckout(orders);
  const pending = checkouts.filter((g) => g.rows.some((r) => r.status === "new"));
  // Lines waiting for the goods: the reseller buys them (own imports) or the dealer prepares them
  const toSource = orders.filter((o) => (o.dealer_id ? ["confirmed", "accepted"] : ["confirmed"]).includes(o.status));
  const sources = groupBySource(toSource, dealerNames);
  const mixed = mixedCheckouts(orders);
  const unsourced = toSource.filter((o) => !o.dealer_id && !o.sourced_at).length;
  const from = reseller.store_name ? `من ${reseller.store_name}` : "";
  const dealersTab = tab === "dealers";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="flex-1">طلباتي</h1>
        <Link href="/reseller/orders/new" className="btn">تسجيل طلب يدوي</Link>
      </div>
      <nav className="flex gap-2 text-sm">
        <Link href="/reseller/orders" className={dealersTab ? "btn-outline" : "btn"}>طلبات العملاء ({checkouts.length.toLocaleString("ar-EG")})</Link>
        <Link href="/reseller/orders?tab=dealers" className={dealersTab ? "btn" : "btn-outline"}>
          اطلب من التجار{unsourced > 0 && ` (${unsourced.toLocaleString("ar-EG")} قطعة مستنية)`}
        </Link>
      </nav>

      {!dealersTab && (
        <>
          {pending.length > 0 && (
            <p className="card bg-tag/20 border-tag text-sm">
              عندك {pending.length.toLocaleString("ar-EG")} طلب جديد. كلم كل عميل وأكد الطلب. بعد التأكيد هتلاقي المنتجات متجمعة حسب التاجر في «اطلب من التجار».
            </p>
          )}
          {checkouts.map((g) => (
            <CheckoutCard key={g.key} group={g} dealerNames={dealerNames} />
          ))}
          {!checkouts.length && <p className="text-sm text-ink/60">لسه مفيش طلبات.</p>}
        </>
      )}

      {dealersTab && (
        <>
          <p className="text-sm text-ink/70">
            الطلبات المتأكدة متجمعة حسب التاجر أو القناة. ابعت للتاجر طلب واحد بكل القطع: لو هتستلم البضاعة بنفسك ابعت «طلب مجمع»، ولو التاجر هيشحن للعملاء على طول ابعت «بعناوين العملاء».
          </p>
          {!sources.length && <p className="card text-sm text-ink/60">مفيش طلبات متأكدة مستنية بضاعة دلوقتي.</p>}
          {sources.map((g) => {
            const open = g.rows.filter((r) => !r.sourced_at);
            const sendRows = open.length ? open : g.rows;
            const oldest = g.items.map((i) => i.postedAt).filter(Boolean).sort()[0];
            return (
              <section key={g.source.key} className="card space-y-3 text-sm">
                <header className="flex items-start gap-2 flex-wrap">
                  <div className="flex-1">
                    <h2>
                      {g.source.channelUrl ? (
                        <a href={g.source.channelUrl} target="_blank" rel="noreferrer" className="hover:text-signal">{g.source.name}</a>
                      ) : (
                        g.source.name
                      )}
                    </h2>
                    <div className="text-xs text-ink/60">
                      {g.source.onPlatform ? "تاجر على المنصة" : g.source.username ? `@${g.source.username}` : "قناة تليجرام"}
                      {" · "}
                      {g.pieces.toLocaleString("ar-EG")} قطعة من {new Set(g.rows.map((r) => r.checkout_id ?? r.id)).size.toLocaleString("ar-EG")} عميل
                    </div>
                  </div>
                  <span className="price-tag text-lg"><span className="font-sans text-[0.6em] opacity-70">جملة</span>{egp(g.wholesale)}</span>
                </header>
                {oldest && isStale(oldest) && (
                  <p className="text-xs text-danger">فيه بوستات عمرها أكتر من أسبوعين. اتأكد من التاجر إن المنتج لسه موجود.</p>
                )}
                <ul className="divide-y divide-ink/10 border-y border-ink/10">
                  {g.items.map((it) => (
                    <li key={`${it.title}-${it.size}-${it.color}-${it.codes[0]}`} className="flex gap-3 py-2 items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {it.image && <img src={it.image} alt="" className="h-14 w-12 rounded object-cover" />}
                      <div className="flex-1 min-w-0">
                        <div>
                          <b>{it.title}</b>
                          {it.size && ` · مقاس ${it.size}`}
                          {it.color && ` · ${it.color}`}
                        </div>
                        <div className="text-xs text-ink/60">
                          {it.postedAt && <>نزل على القناة <span className={isStale(it.postedAt) ? "text-danger" : undefined}>{postedLabel(it.postedAt)}</span> · </>}
                          {it.postUrl && <><a href={it.postUrl} target="_blank" rel="noreferrer" className="underline">البوست</a> · </>}
                          طلبات <span dir="ltr">{it.codes.map((c) => `#${c}`).join(" ")}</span>
                        </div>
                      </div>
                      <b className="text-lg">× {it.qty.toLocaleString("ar-EG")}</b>
                    </li>
                  ))}
                </ul>
                {g.source.onPlatform ? (
                  <p className="text-xs text-ink/70">
                    التاجر ده على المنصة وبيشوف الطلبات دي عنده وبيشحنها. الحالة: {[...new Set(g.rows.map((r) => statusLabel(r)))].join("، ")}
                  </p>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <SendToDealer label="طلب مجمع (هستلم البضاعة أنا)" text={bulkOrderText(groupBySource(sendRows, dealerNames)[0].items, from)} link={g.source.channelUrl} />
                      <SendToDealer label="بعناوين العملاء (التاجر يشحن)" text={dropShipText(sendRows, from, mixed)} link={g.source.channelUrl} />
                    </div>
                    {open.length ? (
                      <form action={markSourced.bind(null, open.map((r) => r.id), true)}>
                        <button className="btn bg-money hover:bg-ink">اتطلب من التاجر ✓</button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap text-xs text-money">
                        {g.rows.every((r) => r.received_at) ? (
                          <>
                            كله اتطلب ووصل ✓ اشحن كل طلب من «طلبات العملاء».
                            <form action={markReceived.bind(null, g.rows.map((r) => r.id), false)}>
                              <button className="underline text-ink/60">رجوع</button>
                            </form>
                          </>
                        ) : (
                          <>
                            كله اتطلب من التاجر ✓
                            <form action={markReceived.bind(null, g.rows.filter((r) => !r.received_at).map((r) => r.id), true)}>
                              <button className="btn-outline text-xs">وصلت البضاعة</button>
                            </form>
                            <form action={markSourced.bind(null, g.rows.map((r) => r.id), false)}>
                              <button className="underline text-ink/60">رجوع</button>
                            </form>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
