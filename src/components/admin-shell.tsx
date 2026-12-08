"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { logoutStaffAction } from "@/app/admin/(panel)/actions";
import { LiveOrderNotifier } from "@/components/live-order-notifier";
import { MobileAdminNav } from "@/components/mobile-nav";

export type NavBadges = {
  newOrders: number;
  todayPending: number;
  pendingPayments: number;
  deletionRequests: number;
  maintenanceDue: number;
  dueSubscriptions: number;
  newObjections: number;
  unreadNotifications: number;
};

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  badgeTone?: "amber" | "red" | "sky";
};

const ic = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">
    <path d={d} />
  </svg>
);

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bn = (n: number) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

export function AdminShell({
  businessName,
  ordersOpen,
  todayLabel,
  staffName,
  badges,
  children,
}: {
  businessName: string;
  ordersOpen: boolean;
  todayLabel: string;
  staffName: string;
  badges: NavBadges;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: "প্রধান",
      items: [
        { href: "/admin", label: "ড্যাশবোর্ড", icon: ic("M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z") },
        { href: "/admin/notifications", label: "অর্ডার বিজ্ঞপ্তি", icon: ic("M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"), badge: badges.unreadNotifications, badgeTone: "red" },
        { href: "/admin/orders", label: "অর্ডার", icon: ic("M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 5h6M9 12h6M9 16h4"), badge: badges.newOrders, badgeTone: "amber" },
        { href: "/admin/delivery", label: "ডেলিভারি রুট", icon: ic("M3 7h11v10H3zM14 10h4l3 3v4h-7v-7zM6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"), badge: badges.todayPending, badgeTone: "sky" },
      ],
    },
    {
      title: "গ্রাহক ও বিল",
      items: [
        { href: "/admin/customers", label: "গ্রাহক", icon: ic("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"), badge: badges.deletionRequests, badgeTone: "red" },
        { href: "/admin/subscriptions", label: "নিয়মিত অর্ডার", icon: ic("M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5M12 7v5l3 3"), badge: badges.dueSubscriptions, badgeTone: "amber" },
        { href: "/admin/billing", label: "বিল ও বকেয়া", icon: ic("M2 7h20v10H2zM12 12h.01M6 12h.01M18 12h.01"), badge: badges.pendingPayments, badgeTone: "amber" },
        { href: "/admin/objections", label: "অভিযোগ বাক্স", icon: ic("M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6"), badge: badges.newObjections, badgeTone: "red" },
        { href: "/admin/survey", label: "সার্ভে ফলাফল", icon: ic("M18 20V10M12 20V4M6 20v-6") },
      ],
    },
    {
      title: "প্লান্ট ও হিসাব",
      items: [
        { href: "/admin/production", label: "উৎপাদন ও জার", icon: ic("M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z") },
        { href: "/admin/quality", label: "মান ও রক্ষণাবেক্ষণ", icon: ic("M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"), badge: badges.maintenanceDue, badgeTone: "red" },
        { href: "/admin/expenses", label: "খরচ", icon: ic("M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6") },
      ],
    },
    {
      title: "বিশ্লেষণ ও সিস্টেম",
      items: [
        { href: "/admin/reports", label: "রিপোর্ট", icon: ic("M3 3v18h18M7 16l4-4 4 4 5-6") },
        { href: "/admin/sms", label: "এসএমএস", icon: ic("M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z") },
        { href: "/admin/settings", label: "সেটিংস", icon: ic("M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.94-3a7.9 7.9 0 0 0-.14-1.45l2.06-1.6-2-3.46-2.46 1a7.96 7.96 0 0 0-2.5-1.45L14.5 2h-5l-.36 2.54a7.96 7.96 0 0 0-2.5 1.45l-2.46-1-2 3.46 2.06 1.6a8.2 8.2 0 0 0 0 2.9l-2.06 1.6 2 3.46 2.46-1a7.96 7.96 0 0 0 2.5 1.45L9.5 22h5l.36-2.54a7.96 7.96 0 0 0 2.5-1.45l2.46 1 2-3.46-2.06-1.6c.09-.47.14-.96.14-1.45z") },
      ],
    },
  ];

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const badgeCls = (tone?: "amber" | "red" | "sky") =>
    tone === "red"
      ? "bg-red-100 text-red-700"
      : tone === "amber"
        ? "bg-amber-100 text-amber-800"
        : "bg-sky-100 text-sky-800";

  const SidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-slate-200 px-4 py-3.5">
        <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2.5">
          <Image
            src="/logo.png"
            alt={businessName}
            width={40}
            height={40}
            priority
            className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 bg-white object-cover shadow-xs"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">{businessName}</p>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className={`inline-block h-2 w-2 rounded-full ${ordersOpen ? "bg-emerald-500" : "bg-amber-500"}`} />
              {ordersOpen ? "অর্ডার চালু" : "সার্ভে মোড"}
            </p>
          </div>
        </Link>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="mb-1 px-2.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">{g.title}</p>
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition ${
                        active ? "bg-sky-600 text-white shadow-sm" : "text-slate-700 hover:bg-sky-50 hover:text-sky-900"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                            active ? "bg-white/20 text-white" : badgeCls(item.badgeTone)
                          }`}
                        >
                          {bn(item.badge)}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-3 space-y-2">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-800">{staffName || "অ্যাডমিন"}</p>
            <p className="text-slate-500">অ্যাডমিন প্যানেল</p>
          </div>
          <Link href="/" className="text-sky-700 underline shrink-0">
            সাইট
          </Link>
        </div>
        <form action={logoutStaffAction}>
          <button className="btn btn-ghost btn-sm w-full">লগআউট</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:border-slate-200">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={() => setOpen(false)} />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-slate-200 shadow-xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="মেনু বন্ধ করুন"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              ✕
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="মেনু খুলুন"
                className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5">
                  <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <div>
                <p className="text-xs font-medium text-slate-600">{todayLabel}</p>
              </div>
            </div>

            {/* Quick Customer Search */}
            <form action="/admin/customers" method="GET" className="order-last w-full sm:order-none sm:max-w-md sm:flex-1">
              <div className="relative">
                <input
                  name="q"
                  type="search"
                  placeholder="গ্রাহক খুঁজুন (নাম / মোবাইল / ঠিকানা)…"
                  className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-base text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100 sm:min-h-0 sm:text-sm"
                />
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400 sm:top-2"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="m20 20-3.5-3.5" />
                </svg>
              </div>
            </form>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <LiveOrderNotifier initialUnread={badges.unreadNotifications} />
              <Link href="/admin/orders/new" className="btn btn-primary btn-sm whitespace-nowrap">
                + অর্ডার
              </Link>
              <Link href="/admin/customers/new" className="btn btn-ghost btn-sm hidden whitespace-nowrap sm:inline-flex">
                + গ্রাহক
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-3 py-4 pb-24 sm:px-4 sm:py-5 lg:pb-6">{children}</main>
      </div>

      <MobileAdminNav
        badges={{
          newOrders: badges.newOrders,
          todayPending: badges.todayPending,
          unreadNotifications: badges.unreadNotifications,
        }}
        onOpenMenu={() => setOpen(true)}
      />
    </div>
  );
}

