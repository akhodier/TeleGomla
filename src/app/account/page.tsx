import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { egp } from "@/lib/labels";
import { savePayoutDetails } from "./actions";
import { PayoutForm } from "./payout-form";

const KIND_AR: Record<string, string> = {
  reseller_margin: "ربح طلب",
  dealer_wholesale: "سعر جملة طلب (بعد رسوم المنصة)",
  refusal_fee: "رسوم رفض",
  payout: "تحويل",
  adjustment: "تسوية",
};

export default async function Account() {
  const me = await getProfile();
  if (!me) redirect("/login");
  const supabase = await createClient();
  const [{ data: bal }, { data: ledger }, { data: payouts }] = await Promise.all([
    supabase.from("balances").select("balance").eq("profile_id", me.id).maybeSingle(),
    supabase.from("ledger_entries").select("*").eq("profile_id", me.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("payouts").select("*").eq("profile_id", me.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const balance = Number(bal?.balance ?? 0);
  const pending = (payouts ?? []).filter((p) => p.status === "requested").reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <section className="space-y-3">
        <div className="card space-y-2">
          <div className="text-sm text-stone-600">رصيدك</div>
          <div className="text-3xl font-bold text-emerald-700">{egp(balance)}</div>
          {pending > 0 && <div className="text-sm">منه {egp(pending)} في انتظار التحويل</div>}
          {me.role !== "admin" && <PayoutForm available={balance - pending} />}
        </div>
        <div className="card space-y-1 text-sm">
          <h2 className="font-bold mb-2">الحركات</h2>
          {(ledger ?? []).map((e) => (
            <div key={e.id} className="flex gap-2 border-b border-stone-100 py-1">
              <span className="flex-1">{KIND_AR[e.kind] ?? e.kind} <span className="text-stone-500">{e.note}</span></span>
              <b className={Number(e.amount) < 0 ? "text-red-600" : "text-emerald-700"}>{egp(e.amount)}</b>
            </div>
          ))}
          {!ledger?.length && <p className="text-stone-500">لسه مفيش حركات. الأرباح بتنزل لما الطلب يتسلم.</p>}
        </div>
      </section>
      <form action={savePayoutDetails} className="card space-y-3 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">بياناتي وطريقة التحويل</h2>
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
        <div>
          <label className="label">طريقة التحويل</label>
          <select name="payout_method" defaultValue={me.payout_method ?? "instapay"} className="input">
            <option value="instapay">إنستاباي</option>
            <option value="wallet">محفظة موبايل (فودافون كاش وغيرها)</option>
            <option value="bank">حساب بنكي</option>
          </select>
        </div>
        <div>
          <label className="label">رقم المحفظة / عنوان إنستاباي / رقم الحساب</label>
          <input name="payout_details" defaultValue={me.payout_details ?? ""} className="input" dir="ltr" />
        </div>
        <button className="btn">حفظ</button>
      </form>
    </div>
  );
}
