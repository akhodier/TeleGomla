import Link from "next/link";
import { PriceTag } from "./price-tag";

/** Photo-first product tile: no card box, the price sticker sits on the photo's corner. */
export function ProductTile({
  href,
  image,
  title,
  price,
  priceNote,
  children,
}: {
  href: string;
  image: string | null | undefined;
  title: string;
  price: number | string;
  priceNote?: string;
  children?: React.ReactNode;
}) {
  return (
    <Link href={href} className="group block space-y-2">
      <div className="relative">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-[14px] object-cover bg-ink/5 ring-ink/0 group-hover:ring-4 group-hover:ring-ink/80 transition-shadow" />
        ) : (
          <div className="aspect-[4/5] rounded-[14px] bg-ink/5" />
        )}
        <div className="absolute -bottom-3 start-2">
          <PriceTag value={price} size="sm" note={priceNote} />
        </div>
      </div>
      <div className="pt-2 text-sm font-medium leading-snug line-clamp-2">{title}</div>
      {children && <div className="flex flex-wrap items-center gap-1 text-xs">{children}</div>}
    </Link>
  );
}
