import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { egp } from "@/lib/labels";
import { OrderForm } from "./form";

async function load(slug: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("listings")
    .select("slug, selling_price, products(title, description, images, sizes, colors, in_stock, status)")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return null;
  const p = data.products as unknown as {
    title: string; description: string; images: string[]; sizes: string[]; colors: string[]; in_stock: boolean; status: string;
  };
  return { price: Number(data.selling_price), ...p };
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

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex gap-2 overflow-x-auto snap-x">
        {item.images.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" className="h-80 rounded-xl object-cover snap-center" />
        ))}
      </div>
      <h1 className="text-2xl font-bold">{item.title}</h1>
      <p className="text-2xl text-emerald-700 font-bold">{egp(item.price)}</p>
      <p className="whitespace-pre-line text-stone-700">{item.description}</p>
      {available ? (
        <OrderForm slug={slug} sizes={item.sizes} colors={item.colors} />
      ) : (
        <p className="card text-center text-red-600">المنتج ده خلص حاليًا</p>
      )}
    </div>
  );
}
