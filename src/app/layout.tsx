import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import Link from "next/link";
import { headers } from "next/headers";
import { storeFromHost } from "@/lib/store";
import { getProfile, homeFor } from "@/lib/auth";
import { HideOnPublic } from "@/components/hide-on-public";
import "./globals.css";

const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo" });

export const metadata: Metadata = {
  title: "سوق الموزعين",
  description: "منتجات تجار الجملة من تليجرام، جاهزة للبيع بهامش ربحك",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const profile = await getProfile().catch(() => null);
  const h = await headers();
  const onStore = Boolean(h.get("x-store") || storeFromHost(h.get("host")));
  return (
    <html lang="ar" dir="rtl">
      <body className={`${cairo.variable} font-sans antialiased bg-stone-50 text-stone-900 min-h-screen`}>
        <HideOnPublic hidden={onStore}>
        <header className="bg-white border-b border-stone-200">
          <nav className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-4 text-sm">
            <Link href="/" className="font-bold text-lg text-emerald-700">سوق الموزعين</Link>
            <div className="flex-1" />
            {profile ? (
              <>
                <Link href={homeFor(profile.role)} className="hover:text-emerald-700">لوحتي</Link>
                <Link href="/account" className="hover:text-emerald-700">حسابي وأرباحي</Link>
                <form action="/auth/signout" method="post">
                  <button className="text-stone-500 hover:text-red-600">خروج</button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" className="hover:text-emerald-700">دخول</Link>
                <Link href="/signup" className="btn">حساب جديد</Link>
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
