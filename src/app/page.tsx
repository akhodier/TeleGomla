import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile, homeFor } from "@/lib/auth";
import { PriceTag } from "@/components/price-tag";

function Dress({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden>
      <path d="M45 8h30l-4 18 22 22-10 8 17 86H20l17-86-10-8 22-22z" fill="#10204a" opacity=".85" />
      <path d="M45 8c4 8 26 8 30 0" stroke="#ffd23f" strokeWidth="3" fill="none" />
    </svg>
  );
}

export default async function Home() {
  const profile = await getProfile().catch(() => null);
  if (profile) redirect(homeFor(profile.role));
  return (
    <div className="space-y-16 pb-10">
      <section className="mx-[calc(50%-50vw)] -mt-6 bg-ink text-white px-4 pt-10 pb-14 md:pb-20">
        <div className="max-w-5xl mx-auto grid md:grid-cols-[1.1fr_1fr] gap-10 items-center">
          <div className="space-y-5">
            <h1 className="text-[2.6rem] md:text-[3.6rem] leading-[1.15] text-white">
              بوست التاجر على تليجرام، يبقى منتج في متجرك بسعرك
            </h1>
            <p className="text-white/75 max-w-[34ch] leading-relaxed">
              اعمل Forward لأي منتج من قنوات الجملة، حط ربحك، وابعت اللينك لعملائك على واتساب. العميل يطلب ويدفع عند الاستلام.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className="btn bg-tag text-ink hover:bg-white text-base px-6 py-3">افتح متجرك ببلاش</Link>
              <Link href="/signup" className="btn-outline bg-transparent text-white border-white/30 hover:border-white text-base px-6 py-[0.65rem]">أنا تاجر جملة</Link>
            </div>
          </div>

          {/* What the product does, shown instead of described: a channel post and the same item in a reseller's store */}
          <div className="relative h-[22rem] md:h-[26rem]" aria-label="مثال: بوست تاجر يتحول لمنتج في متجر">
            <figure className="absolute top-0 start-0 w-[62%] rounded-[14px] rounded-ss-sm bg-[#e3ecf6] text-ink p-2 shadow-[0_2px_0_rgb(0_0_0/0.25)]">
              <div className="px-1 pb-1 text-xs font-semibold text-signal">سيد للملابس - العتبة</div>
              <div className="aspect-[4/5] rounded-lg bg-[#c9d6e6] grid place-items-center">
                <Dress className="w-1/2" />
              </div>
              <figcaption className="px-1 pt-2 text-xs leading-relaxed">
                فستان كتان صيفي
                <br />
                مقاسات من S لحد XL
                <br />
                سعر الجملة ٢٥٠ ج
              </figcaption>
            </figure>
            <div className="absolute bottom-0 end-0 w-[56%] rounded-[14px] bg-sheet text-ink p-2 rotate-2">
              <div className="relative">
                <div className="aspect-[4/5] rounded-lg bg-[#f1e4c8] grid place-items-center">
                  <Dress className="w-1/2" />
                </div>
                <div className="absolute -bottom-3 start-2"><PriceTag value={350} /></div>
              </div>
              <div className="px-1 pt-5 pb-1 text-sm font-medium">فستان كتان صيفي</div>
              <div className="px-1 pb-1 text-xs text-money font-semibold">ربحك ١٠٠ ج في القطعة</div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto">
        <h2 className="text-2xl mb-6">إزاي بتشتغل</h2>
        <ol className="grid md:grid-cols-3 gap-8">
          {[
            ["التاجر ينشر في قناته", "أو انت تعمل Forward لبوسته للبوت @telgomlabot. الصور والوصف والسعر بيتنقلوا لوحدهم."],
            ["انت تحط ربحك", "المنتج بيظهر في متجرك بسعرك، من غير سعر الجملة ولا رقم التاجر."],
            ["العميل يطلب من اللينك", "تبعت اللينك على واتساب أو فيسبوك، والعميل يطلب ويدفع عند الاستلام."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="font-display text-6xl leading-none text-signal">{"١٢٣"[i]}</span>
              <div className="space-y-1 pt-1">
                <h3 className="font-semibold">{t}</h3>
                <p className="text-sm text-ink/70 leading-relaxed">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="max-w-5xl mx-auto border-t-2 border-ink pt-8 grid md:grid-cols-2 gap-8">
        <div className="space-y-2">
          <h2 className="text-2xl">لو انت موزع</h2>
          <p className="text-sm text-ink/70 leading-relaxed max-w-[48ch]">
            متجر باسمك فيه كل المنتجات اللي اخترتها، ولينك لكل منتج تبعته لعملائك. مش محتاج تصور ولا تكتب وصف ولا تشيل بضاعة.
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl">لو انت تاجر جملة</h2>
          <p className="text-sm text-ink/70 leading-relaxed max-w-[48ch]">
            ضيف البوت لقناتك مرة واحدة، وكل بوست تنشره يوصل للموزعين اللي بيبيعوا لك. انت بتنشر زي ما انت متعود.
          </p>
        </div>
      </section>
    </div>
  );
}
