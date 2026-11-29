import { egp } from "@/lib/labels";

/** Yellow price sticker. `size` scales it for grids vs. product pages. */
export function PriceTag({ value, size = "md", note }: { value: number | string; size?: "sm" | "md" | "lg"; note?: string }) {
  const cls = size === "lg" ? "text-3xl py-1.5" : size === "sm" ? "text-base" : "text-xl";
  return (
    <span className={`price-tag ${cls}`}>
      {note && <span className="font-sans text-[0.6em] opacity-70">{note}</span>}
      {egp(value)}
    </span>
  );
}
