import Link from "next/link";
import type { ReactNode } from "react";
import { allowDirectOrder, getCustomer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [s, customer] = await Promise.all([getSettings(), getCustomer()]);
  const directOrder = allowDirectOrder() && s.ordersOpen;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-sky-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:gap-3">
          <Link href="/" className="flex items-center gap-2 text-base font-bold text-sky-800 sm:text-lg">
            <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sky-600 text-lg text-white sm:h-9 sm:w-9 sm:text-xl">💧</span>
            <span className="leading-tight">{s.businessName}</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-1 text-xs font-semibold sm:gap-3 sm:text-sm">
            <Link href="/quality" className="whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50">পানির মান</Link>
            <Link href="/objection" className="whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50">অভিযোগ বাক্স</Link>
            <Link href="/register" className="whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50">নিবন্ধন</Link>
            {customer ? (
              <Link href="/account" className="whitespace-nowrap rounded-lg bg-sky-600 px-3 py-2 text-white">আমার অ্যাকাউন্ট</Link>
            ) : directOrder ? (
              <>
                <Link href="/login" className="hidden whitespace-nowrap rounded-lg px-2 py-2 text-slate-700 hover:bg-sky-50 sm:block">লগইন</Link>
                <Link href="/order" className="whitespace-nowrap rounded-lg bg-sky-600 px-3 py-2 text-white">অর্ডার দিন</Link>
              </>
            ) : (
              <Link href="/login" className="whitespace-nowrap rounded-lg bg-sky-600 px-3 py-2 text-white">
                {s.ordersOpen ? "লগইন / অর্ডার" : "লগইন"}
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-sky-100 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-5 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>© {s.businessName}, নাচোল, চাঁপাইনবাবগঞ্জ। ডেলিভারি: সকাল ৮টা – রাত ৮টা।</p>
          <p className="flex flex-wrap gap-4">
            <Link href="/policy" className="underline">ব্যবসায়িক নীতিমালা</Link>
            <Link href="/privacy" className="underline">গোপনীয়তা ও তথ্য মুছুন</Link>
            <Link href="/admin" className="underline">অ্যাডমিন</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
