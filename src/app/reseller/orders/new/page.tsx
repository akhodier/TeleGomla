import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ManualOrderForm } from "./form";

export default async function NewManualOrder() {
  const reseller = await requireRole("reseller");
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("id, products(title, sizes, colors)")
    .eq("reseller_id", reseller.id);
  const listings = (data ?? []).map((l) => {
    const p = l.products as unknown as { title: string; sizes: string[]; colors: string[] };
    return { id: l.id, title: p.title, sizes: p.sizes, colors: p.colors };
  });
  return <ManualOrderForm listings={listings} />;
}
