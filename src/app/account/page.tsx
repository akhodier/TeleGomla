import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { egp } from "@/lib/labels";
import { saveProfile } from "./actions";
import { TopupForm } from "./topup-form";

const KIND_AR: Record<string, string> = {
  topup: "شحن رصيد",
  platform_fee: "رسوم طلب",
  adjustment: "تسوية",
  reseller_margin: "ربح طلب (النظام القديم)",
  dealer_wholesale: "جملة طلب (النظام القديم)",
  refusal_fee: "رسوم رفض (النظام القديم)",
  payout: "تحويل (النظام القديم)",
};
const TOPUP_AR: Record<string, string> = { requested: "تحت المراجعة", approved: "اتضاف", rejected: "مرفوض" };

export default async function Account({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const { need } = await searchParams;
  const me = await getProfile();
  if (!me) redirect("/login");
  const supabase = await createClient();
  const [{ data: bal }, { data: ledger }, { data: topups }, { data: settings }, { count: used }] = await Promise.all([
    supabase.from("balances").select("balance").eq("profile_id", me.id).maybeSingle(),
    supabase.from("ledger_entries").select("*").eq("profile_id", me.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("topups").select("*").eq("profile_id", me.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("settings").select("key, value").in("key", ["platform_fee_per_order", "free_orders", "topup_instructions"]),
    supabase.from("ledger_entries").select("id", { count: "exact", head: true }).eq("profile_id", me.id).eq("kind", "platform_fee"),
  ]);
  const balance = Number(bal?.balance ?? 0);
  const setting = (k: string) => settings?.find((r) => r.key === k)?.value;
  const fee = Number(setting("platform_fee_per_order") ?? 0);
  const freeLeft = Math.max(0, Number(setting("free_orders") ?? 0) - (used ?? 0));
  const instructions = String(setting("topup_instructions") ?? "");

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <section className="space-y-3">
        {need === "topup" && (
          <p className="card bg-amber-50 border-amber-200 text-sm">
            رصيدك مش مكفي رسوم الطلب ({egp(fee)}). اشحن رصيدك وبعدين أكد الطلب تاني.
          </p>
        )}
        <div className="card space-y-3">
          <div className="text-sm text-ink/70">رصيدك المدفوع مقدمًا</div>
          <div className="font-display text-4xl text-ink">{egp(balance)}</div>
          <p className="text-sm text-ink/70">
            {freeLeft > 0
              ? `باقي لك ${freeLeft} طلب ببلاش. بعدها كل طلب بتأكده بيتخصم منه ${egp(fee)}.`
              : `كل طلب بتأكده بيتخصم منه ${egp(fee)}. فلوس العميل بتاعتك انت والتاجر، المنصة مبتلمسهاش.`}
          </p>
          {me.role === "reseller" && (
            <div className="border-t border-ink/12 pt-3 space-y-2">
              <h2>اشحن رصيدك</h2>
              <TopupForm instructions={instructions} />
              {(topups ?? []).map((t) => (
                <div key={t.id} className="flex gap-2 text-xs text-ink/70">
                  <span className="flex-1" dir="ltr">{t.reference}</span>
                  <span>{egp(t.amount)}</span>
                  <span>{TOPUP_AR[t.status] ?? t.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card space-y-1 text-sm">
          <h2 className="font-bold mb-2">الحركات</h2>
          {(ledger ?? []).map((e) => (
            <div key={e.id} className="flex gap-2 border-b border-ink/12 py-1">
              <span className="flex-1">{KIND_AR[e.kind] ?? e.kind} <span className="text-ink/60">{e.note}</span></span>
              <b className={Number(e.amount) < 0 ? "text-danger" : "text-money"}>{egp(e.amount)}</b>
            </div>
          ))}
          {!ledger?.length && <p className="text-ink/60">لسه مفيش حركات.</p>}
        </div>
      </section>
      <form action={saveProfile} className="card space-y-3 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">بياناتي</h2>
          <Link href="/account/password" className="text-sm underline">تغيير كلمة السر</Link>
        </div>
        <div>
          <label className="label">الاسم</label>
          <input name="full_name" defaultValue={me.full_name} className="input" />
        </div>
        <div>
          <label className="label">الموبايل</label>
          <input name="phone" defaultValue={me.phone ?? ""} className="input" dir="ltr" />
        </div>
        <button className="btn">حفظ</button>
      </form>
    </div>
  );
}
