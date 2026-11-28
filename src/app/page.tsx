import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile, homeFor } from "@/lib/auth";

export default async function Home() {
  const profile = await getProfile().catch(() => null);
  if (profile) redirect(homeFor(profile.role));
  return (
    <div className="space-y-10 py-6">
      <section className="text-center space-y-4">
        <h1 className="text-3xl md:text-4xl font-bold">منتجات تجار الجملة من تليجرام، جاهزة تبيعها بربحك</h1>
        <p className="text-stone-600 max-w-2xl mx-auto">
          التاجر بيربط قناته مرة واحدة، والموزع يختار المنتج ويحط ربحه ويشارك لينك. إحنا بنستلم الطلب، نشحن، نحصل، ونحول لكل واحد حقه.
        </p>
        <div className="flex gap-3 justify-center">
          <Link href="/signup" className="btn px-5 py-2">ابدأ كموزع</Link>
          <Link href="/signup" className="btn-outline px-5 py-2">سجل كتاجر جملة</Link>
        </div>
      </section>
      <section className="grid md:grid-cols-3 gap-4">
        {[
          ["١. التاجر ينشر في قناته", "البوت بيحول كل بوست فيه صور وسعر لمنتج في الكتالوج تلقائيًا."],
          ["٢. الموزع يختار ويسعّر", "يحط هامش ربحه وياخد بوست جاهز ولينك طلب يشاركه على واتساب وفيسبوك."],
          ["٣. إحنا نشحن ونحصّل", "العميل يطلب ويدفع عند الاستلام، والأرباح بتنزل في رصيدك وتتحول أسبوعيًا."],
        ].map(([t, d]) => (
          <div key={t} className="card space-y-1">
            <h2 className="font-bold">{t}</h2>
            <p className="text-sm text-stone-600">{d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
