import Link from "next/link";
import { headers } from "next/headers";
import { requireRole } from "@/lib/auth";
import { STORE_DOMAIN, normalizeSlug, storeUrl } from "@/lib/store";
import { WhatsAppShare } from "@/components/whatsapp-share";
import { StoreForm } from "./form";

export default async function StoreSettings() {
  const reseller = await requireRole("reseller");
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host")}`;
  const url = reseller.store_slug ? storeUrl(reseller.store_slug, origin, reseller.custom_domain) : null;
  const suggestion = normalizeSlug(reseller.full_name).slice(0, 30);

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-2xl font-bold flex-1">متجري</h1>
        <Link href="/reseller/listings" className="btn-outline">منتجاتي</Link>
      </div>

      {url && (
        <section className="card space-y-2 text-sm">
          <h2 className="font-bold">لينك متجرك</h2>
          <div className="flex gap-2 flex-wrap items-center">
            <a href={url} target="_blank" rel="noreferrer" className="underline flex-1" dir="ltr">{url}</a>
            <WhatsAppShare
              text={`🛍️ ${reseller.store_name ?? "متجري"}\n${reseller.store_bio ?? ""}\nشوفي كل الموديلات واطلبي والدفع عند الاستلام`}
              url={url}
              label="شارك المتجر على واتساب"
            />
          </div>
          <p className="text-xs text-stone-500">كل منتج بتنشره بيظهر في المتجر. تقدر تخفي أي منتج من صفحة «منتجاتي».</p>
        </section>
      )}

      <StoreForm
        reseller={{
          store_name: reseller.store_name ?? reseller.full_name,
          store_slug: reseller.store_slug ?? suggestion,
          store_bio: reseller.store_bio ?? "",
          store_whatsapp: reseller.store_whatsapp ?? reseller.phone ?? "",
        }}
        prefix={STORE_DOMAIN ? null : `${origin}/s/`}
        suffix={STORE_DOMAIN ? `.${STORE_DOMAIN}` : null}
      />

      <section className="card text-sm space-y-1">
        <h2 className="font-bold">دومين خاص بيك</h2>
        {reseller.custom_domain ? (
          <p>متجرك شغال على <span dir="ltr">{reseller.custom_domain}</span>.</p>
        ) : (
          <p className="text-stone-600">عايز متجرك على دومين باسمك (زي sara-fashion.com)؟ كلمنا وهنفعّلهولك كاشتراك مدفوع.</p>
        )}
      </section>
    </div>
  );
}
