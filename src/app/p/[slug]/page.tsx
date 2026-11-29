import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { storeFromHost } from "@/lib/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { egp } from "@/lib/labels";
import { OrderForm } from "./form";
import { PriceTag } from "@/components/price-tag";

async function load(slug: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("listings")
    .select("slug, selling_price, products(title, description, images, sizes, colors, in_stock, status), profiles(store_slug, store_name)")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return null;
  const p = data.products as unknown as {
    title: string; description: string; images: string[]; sizes: string[]; colors: string[]; in_stock: boolean; status: string;
  };
  const store = data.profiles as unknown as { store_slug: string | null; store_name: string | null } | null;
  return { price: Number(data.selling_price), ...p, store };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const item = await load((await params).slug);
  if (!item) return {};
  return {
    title: `${item.title} - ${egp(item.price)}`,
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
      {available ? (
        <OrderForm slug={slug} sizes={item.sizes} colors={item.colors} />
      ) : (
        <p className="card text-center text-danger">المنتج ده خلص حاليًا</p>
      )}
    </div>
  );
}
