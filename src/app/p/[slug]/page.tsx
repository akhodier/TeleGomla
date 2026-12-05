import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { storeFromHost } from "@/lib/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { egp } from "@/lib/labels";
import { AddToCart } from "./add-to-cart";
import { CartButton } from "@/components/cart-button";
import { ratesFromProfile, LOCAL_GOVERNORATES } from "@/lib/shipping";
import { customerSafeText } from "@/lib/source";
import { PriceTag } from "@/components/price-tag";

async function load(slug: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("listings")
    .select("slug, reseller_id, selling_price, products(title, description, images, sizes, colors, in_stock, status, source_chat_title, source_chat_username), profiles(store_slug, store_name, ship_fee_local, ship_fee_other, free_ship_over)")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return null;
  const p = data.products as unknown as {
    title: string; description: string; images: string[]; sizes: string[]; colors: string[]; in_stock: boolean; status: string;
    source_chat_title: string | null; source_chat_username: string | null;
  };
  const store = data.profiles as unknown as { store_slug: string | null; store_name: string | null } | null;
  const { data: def } = await db.from("settings").select("value").eq("key", "default_shipping_fee").maybeSingle();
  const rates = ratesFromProfile(data.profiles as never);
  const fallback = Number(def?.value ?? 70);
  const shipping = { local: rates.local ?? fallback, other: rates.other ?? rates.local ?? fallback, freeOver: rates.freeOver };
  // The customer never sees where the reseller buys from: source fields stay on the server
  const { source_chat_title, source_chat_username, ...shown } = p;
  const safe = { source_chat_title, source_chat_username };
  return {
    price: Number(data.selling_price),
    reseller: data.reseller_id as string,
    ...shown,
    title: customerSafeText(shown.title, safe) || "منتج",
    description: customerSafeText(shown.description, safe),
    store,
    shipping,
  };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const item = await load((await params).slug);
  if (!item) return {};
  return {
    title: `${item.title} - ${egp(item.price)}`,
    // Override the platform's own description, which mentions Telegram dealers
    description: `${egp(item.price)} - الدفع عند الاستلام`,
    openGraph: { title: item.title, description: `${egp(item.price)} - الدفع عند الاستلام`, images: item.images.slice(0, 1) },
  };
}

export default async function PublicProduct({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = await load(slug);
  if (!item) notFound();
  const available = item.in_stock && item.status === "active";
  const onStoreHost = storeFromHost((await headers()).get("host")) === item.store?.store_slug;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {item.store?.store_slug && (
        <Link href={onStoreHost ? "/" : `/s/${item.store.store_slug}`} className="block font-display text-xl text-ink hover:text-signal">
          {item.store.store_name ?? "المتجر"}
          <span className="font-sans text-xs text-ink/60 ms-2">كل المنتجات</span>
        </Link>
      )}
      <div className="flex gap-2 overflow-x-auto snap-x">
        {item.images.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" className={`${item.images.length === 1 ? "w-full aspect-[4/5]" : "h-96"} rounded-[14px] object-cover snap-center`} />
        ))}
      </div>
      <div className="flex items-start gap-4 justify-between">
        <h1 className="text-3xl">{item.title}</h1>
        <div className="pt-2 shrink-0"><PriceTag value={item.price} size="lg" /></div>
      </div>
      <p className="whitespace-pre-line text-ink/80">{item.description}</p>
      <p className="text-sm text-ink/70">
        الشحن: {LOCAL_GOVERNORATES.join(" و")} {egp(item.shipping.local)} · باقي المحافظات {egp(item.shipping.other)}
        {item.shipping.freeOver ? ` · شحن مجاني للطلبات فوق ${egp(item.shipping.freeOver)}` : ""}
      </p>
      {available ? (
        <AddToCart
          store={item.reseller}
          item={{ slug, title: item.title, image: item.images[0] ?? null, price: item.price, sizes: item.sizes, colors: item.colors }}
        />
      ) : (
        <p className="card text-center text-danger">المنتج ده خلص حاليًا</p>
      )}
      <CartButton />
      <div className="h-16" />
    </div>
  );
}
