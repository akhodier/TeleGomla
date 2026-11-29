import type { Metadata } from "next";
import { Alexandria, Lalezar } from "next/font/google";
import Link from "next/link";
import { headers } from "next/headers";
import { storeFromHost } from "@/lib/store";
import { getProfile, homeFor } from "@/lib/auth";
import { HideOnPublic } from "@/components/hide-on-public";
import "./globals.css";

const alexandria = Alexandria({ subsets: ["arabic", "latin"], variable: "--font-alexandria" });
const lalezar = Lalezar({ subsets: ["arabic", "latin"], weight: "400", variable: "--font-lalezar" });

export const metadata: Metadata = {
  title: "تلي جملة",
  description: "بوستات تجار الجملة على تليجرام، تبقى منتجات في متجرك بسعرك",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const profile = await getProfile().catch(() => null);
  const h = await headers();
  const onStore = Boolean(h.get("x-store") || storeFromHost(h.get("host")));
  return (
    <html lang="ar" dir="rtl">
      <body className={`${alexandria.variable} ${lalezar.variable} font-sans antialiased bg-paper text-ink min-h-screen`}>
        <HideOnPublic hidden={onStore}>
        <header className="bg-ink text-white">
          <nav className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-4 text-sm">
            <Link href="/" className="font-display text-3xl leading-none text-tag pt-1">تلي جملة</Link>
            <div className="flex-1" />
            {profile ? (
              <>
                <Link href={homeFor(profile.role)} className="hover:text-tag">لوحتي</Link>
                <Link href="/account" className="hover:text-tag">حسابي وأرباحي</Link>
                <form action="/auth/signout" method="post">
                  <button className="text-white/60 hover:text-white">خروج</button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" className="hover:text-tag">دخول</Link>
                <Link href="/signup" className="btn bg-tag text-ink hover:bg-white">حساب جديد</Link>
              </>
            )}
          </nav>
        </header>
        </HideOnPublic>
        <main className="max-w-5xl mx-auto px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
