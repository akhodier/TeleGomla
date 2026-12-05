"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cartCount, onCartChange, readCart } from "@/lib/cart";

/** Floating cart badge for store and product pages. Hidden while the cart is empty. */
export function CartButton() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const sync = () => setCount(cartCount(readCart()));
    sync();
    return onCartChange(sync);
  }, []);
  if (!count) return null;
  return (
    <Link
      href="/cart"
      className="fixed bottom-4 inset-x-4 z-20 mx-auto max-w-sm btn bg-ink py-3 text-base hover:bg-signal"
    >
      السلة <span className="price-tag text-sm py-0">{count.toLocaleString("ar-EG")}</span> كمل الطلب
    </Link>
  );
}
