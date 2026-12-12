import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { MobilePublicNav } from "@/components/mobile-nav";
import { allowDirectOrder, getCustomer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [s, customer] = await Promise.all([getSettings(), getCustomer()]);
  const directOrder = allowDirectOrder() && s.ordersOpen;
  const mobileOrderHref = customer ? "/account" : directOrder ? "/order" : "/login";
  const mobileOrderLabel = customer ? "অ্যাকাউন্ট" : directOrder ? "অর্ডার দিন" : s.ordersOpen ? "অর্ডার" : "লগইন";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-sky-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <Link href="/" className="flex min-w-0 items-center gap-2 text-sm font-bold text-sky-800 sm:text-lg">
            <Image
              src="/logo.png"
              alt={s.businessName}
              width={40}
              height={40}
              priority
              className="h-9 w-9 shrink-0 rounded-xl border border-sky-100 bg-white object-cover shadow-xs sm:h-10 sm:w-10"
            />
            <span className="truncate leading-tight">{s.businessName}</span>
          </Link>

          {/* Compact mobile action + full desktop nav */}
          <nav className="flex shrink-0 items-center gap-1 text-xs font-semibold sm:gap-2.5 sm:text-sm">
            <Link href="/quality" className="hidden whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50 md:inline-block">পানির মান/ল্যাব রিপোর্ট</Link>
            <Link href="/objection" className="hidden whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50 md:inline-block">অভিযোগ বাক্স</Link>
            <Link href="/register" className="hidden whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50 md:inline-block">নিবন্ধন</Link>
            {customer ? (
              <Link href="/account" className="whitespace-nowrap rounded-xl bg-sky-600 px-3 py-2 text-white shadow-xs">আমার অ্যাকাউন্ট</Link>
            ) : directOrder ? (
              <>
                <Link href="/login" className="hidden whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50 md:inline-block">লগইন</Link>
                <Link href="/order" className="whitespace-nowrap rounded-xl bg-sky-600 px-3.5 py-2 text-white shadow-xs">অর্ডার দিন</Link>
              </>
            ) : (
              <Link href="/login" className="whitespace-nowrap rounded-xl bg-sky-600 px-3.5 py-2 text-white shadow-xs">
                {s.ordersOpen ? "লগইন / অর্ডার" : "লগইন"}
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4 sm:py-6">{children}</main>

      <footer className="border-t border-sky-100 bg-white pb-20 md:pb-0">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>© {s.businessName}, নাচোল, চাঁপাইনবাবগঞ্জ। ডেলিভারি: সকাল ৮টা – বিকাল ৫টা।</p>
          <p className="flex flex-wrap gap-4">
            <Link href="/policy" className="underline">ব্যবসায়িক নীতিমালা</Link>
            <Link href="/privacy" className="underline">গোপনীয়তা ও তথ্য মুছুন</Link>
          </p>
        </div>
      </footer>

      <MobilePublicNav orderHref={mobileOrderHref} orderLabel={mobileOrderLabel} />
    </div>
  );
}
