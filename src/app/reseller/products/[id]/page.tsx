import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { egp } from "@/lib/labels";
import type { Listing, Product } from "@/lib/types";
import { archiveImport, saveListing, updateImport } from "../../actions";
import { SharePack } from "../../share-pack";

export default async function ResellerProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const p = data as Product;
  const { data: l } = await supabase
    .from("listings")
    .select("*")
    .eq("product_id", id)
    .eq("reseller_id", reseller.id)
    .maybeSingle();
  const listing = l as Listing | null;
  const mine = p.reseller_id === reseller.id;
  const { data: feeRow } = await supabase.from("settings").select("value").eq("key", "platform_fee_per_order").maybeSingle();
  const fee = Number(feeRow?.value ?? 0);
  const suggested = p.suggested_price ?? Math.ceil((Number(p.wholesale_price) * 1.3) / 5) * 5;
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${h.get("host")}`;

  const caption = listing
    ? [
        `✨ ${p.title}`,
        p.description,
        p.sizes.length ? `المقاسات: ${p.sizes.join(" - ")}` : "",
        p.colors.length ? `الألوان: ${p.colors.join(" - ")}` : "",
        `💰 السعر: ${egp(listing.selling_price)}`,
        "🚚 الدفع عند الاستلام - شحن لكل المحافظات",
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="space-y-2">
        <div className="flex gap-2 overflow-x-auto">
          {p.images.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className="h-64 rounded-lg object-cover" />
          ))}
        </div>
        <h1 className="text-xl font-bold">{p.title}</h1>
        <p className="text-sm whitespace-pre-line text-stone-700">{p.description}</p>
        {p.sizes.length > 0 && <p className="text-sm">المقاسات: {p.sizes.join("، ")}</p>}
        {p.colors.length > 0 && <p className="text-sm">الألوان: {p.colors.join("، ")}</p>}
        <p>سعر الجملة: <b>{egp(p.wholesale_price)}</b></p>
        {mine && (
          <p className="text-xs text-stone-500">
            من قناة {p.source_chat_title ?? "تليجرام"}
            {p.source_chat_username && p.source_message_id && (
              <>
                {" · "}
                <a href={`https://t.me/${p.source_chat_username}/${p.source_message_id}`} target="_blank" rel="noreferrer" className="underline">
                  البوست الأصلي
                </a>
              </>
            )}
          </p>
        )}

        {mine && (
          <form action={updateImport.bind(null, p.id)} className="card space-y-2 text-sm">
            <h2 className="font-bold">بيانات المنتج (من تليجرام)</h2>
            <label className="block">الاسم<input name="title" defaultValue={p.title} className="input" /></label>
            <label className="block">
              سعر الجملة اللي هتشتري بيه من التاجر
              <input name="wholesale_price" type="number" min="1" step="1" required defaultValue={Number(p.wholesale_price) || ""} className="input" />
            </label>
            <label className="block">الوصف<textarea name="description" defaultValue={p.description} rows={3} className="input" /></label>
            <label className="block">المقاسات (افصل بفاصلة)<input name="sizes" defaultValue={p.sizes.join("، ")} className="input" /></label>
            <label className="block">الألوان (افصل بفاصلة)<input name="colors" defaultValue={p.colors.join("، ")} className="input" /></label>
            <label className="flex items-center gap-2"><input type="checkbox" name="in_stock" defaultChecked={p.in_stock} /> متاح عند التاجر</label>
            <div className="flex gap-2">
              <button className="btn">حفظ</button>
              <button formAction={archiveImport.bind(null, p.id)} formNoValidate className="btn-outline text-red-600">حذف المنتج</button>
            </div>
          </form>
        )}
      </div>

      <div className="space-y-4">
        <form action={saveListing.bind(null, p.id)} className="card space-y-2">
          <h2 className="font-bold">سعر البيع بتاعك</h2>
          <input
            name="selling_price"
            type="number"
            min={Number(p.wholesale_price) + 1}
            step="1"
            required
            defaultValue={listing?.selling_price ?? suggested}
            className="input"
          />
          {mine ? (
            <p className="text-xs text-stone-500">
              التاجر ده مش على المنصة، فانت اللي بتشتري منه وتسلم البضاعة لمندوب بوسطة. بعد التسليم بيتحولك سعر البيع كامل ناقص رسوم المنصة ({egp(fee)} للطلب). الشحن بيتحصل من العميل فوق السعر. لو العميل رفض الاستلام بيتخصم رسوم رفض من رصيدك.
            </p>
          ) : (
            <p className="text-xs text-stone-500">
              ربحك = سعر البيع - سعر الجملة. الشحن بيتحصل من العميل فوق السعر. لو العميل رفض الاستلام بيتخصم رسوم رفض من رصيدك.
            </p>
          )}
          <button className="btn">{listing ? "تحديث السعر" : "أضف لمنتجاتي واعمل لينك"}</button>
        </form>

        {listing && (
          <section id="share" className="card space-y-2">
            <h2 className="font-bold">
              شارك المنتج - ربحك في القطعة {egp(Number(listing.selling_price) - Number(p.wholesale_price))}
            </h2>
            <SharePack url={`${origin}/p/${listing.slug}`} caption={caption} images={p.images} />
          </section>
        )}
      </div>
    </div>
  );
}
