"use client";

import { usePathname } from "next/navigation";

/** Customers on a reseller's store or order page shouldn't see the platform's navigation. */
export function HideOnPublic({ children, hidden = false }: { children: React.ReactNode; hidden?: boolean }) {
  const path = usePathname();
  return hidden || path.startsWith("/p/") || path.startsWith("/s/") || path === "/cart" ? null : <>{children}</>;
}
