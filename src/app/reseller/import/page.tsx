import Link from "next/link";
import { headers } from "next/headers";
import { productUrl } from "@/lib/store";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/types";
import { ImportForm, ChannelRow } from "./forms";
import { ReviewList } from "./review";

export default async function ImportPage() {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const { data: channels } = await supabase
    .from("reseller_channels")
    .select("username, title, photo_url, last_checked_at")
    .eq("reseller_id", reseller.id)
    .order("created_at", { ascending: false });
  const { data: drafts } = await supabase
    .from("products")
    .select("*")
    .eq("reseller_id", reseller.id)
    .eq("status", "draft")
    .order("source_message_id", { ascending: false })
    .limit(100);
  // Oldest post seen per channel, to page back
  const oldest: Record<string, number> = {};
  const { data: ids } = await supabase
    .from("products")
    .select("source_chat_username, source_message_id")
    .eq("reseller_id", reseller.id)
    .not("source_chat_username", "is", null)
    .not("source_message_id", "is", null);
  for (const r of ids ?? []) {
    const u = String(r.source_chat_username).toLowerCase();
    oldest[u] = Math.min(oldest[u] ?? Infinity, Number(r.source_message_id));
  }
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host")}`;
  const linkBase = productUrl("", origin, reseller);
  const { data: feeRow } = await supabase.from("settings").select("value").eq("key", "platform_fee_per_order").maybeSingle();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-2xl font-bold flex-1">استيراد منتجات من قناة تليجرام</h1>
        <Link href="/reseller" className="btn-outline">رجوع</Link>
      </div>

      <section className="card space-y-2 text-sm">
        <p>
          حط لينك قناة تليجرام عامة (زي <span dir="ltr">https://t.me/channel_name</span>). هنقرا آخر البوستات، ونطلع منها المنتجات بالصور والسعر والمقاسات.
          راجع كل منتج وحط سعر البيع بتاعك قبل ما يتنشر في متجرك.
        </p>
        <ImportForm />
        <p className="text-xs text-stone-500">
          القنوات الخاصة (اللينك فيه +) مش بتسمح بالقراية دي. ساعتها اعمل Forward للبوستات للبوت من صفحة «منتجات التجار».
        </p>
      </section>

      {(channels ?? []).length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">قنواتك</h2>
          {(channels ?? []).map((c) => (
            <ChannelRow key={c.username} channel={c} oldest={oldest[c.username] ?? null} />
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-bold">منتجات مستنية مراجعتك ({drafts?.length ?? 0})</h2>
        {drafts?.length ? (
          <ReviewList products={(drafts ?? []) as Product[]} fee={Number(feeRow?.value ?? 0)} linkBase={linkBase} />
        ) : (
          <p className="text-sm text-stone-500">مفيش منتجات مستنية. استورد قناة من فوق.</p>
        )}
      </section>
    </div>
  );
}
