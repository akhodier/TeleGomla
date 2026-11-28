"use client";

import { usePathname } from "next/navigation";

/** Customers on a reseller's order page shouldn't see the platform's navigation. */
export function HideOnPublic({ children }: { children: React.ReactNode }) {
  return usePathname().startsWith("/p/") ? null : <>{children}</>;
}
