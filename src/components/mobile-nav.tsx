"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bn = (n: number) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

type PublicItem = {
  href: string;
  label: string;
  icon: string;
  matchPrefix?: boolean;
};

/** Sticky thumb-friendly bottom navigation bar for public mobile screens (< md). */
export function MobilePublicNav({
  orderHref,
  orderLabel,
}: {
  orderHref: string;
  orderLabel: string;
}) {
  const pathname = usePathname();
  const items: PublicItem[] = [
    { href: "/", label: "হোম", icon: "🏠" },
    { href: "/quality", label: "মান/রিপোর্ট", icon: "🧪", matchPrefix: true },
    { href: orderHref, label: orderLabel, icon: "💧", matchPrefix: true },
    { href: "/objection", label: "অভিযোগ", icon: "✉️", matchPrefix: true },
    { href: "/policy", label: "নীতিমালা", icon: "📜", matchPrefix: true },
  ];

  return (
    <nav
      aria-label="মোবাইল নেভিগেশন"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-sky-100 bg-white/95 backdrop-blur pb-safe md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const active = item.matchPrefix ? pathname.startsWith(item.href) : pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition ${
                  active ? "text-sky-700" : "text-slate-600 active:bg-sky-50"
                }`}
              >
                <span
                  aria-hidden
                  className={`rounded-full px-2.5 py-0.5 text-base leading-none ${active ? "bg-sky-100" : ""}`}
                >
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Sticky thumb-friendly bottom bar for admin panel mobile screens (< lg). */
export function MobileAdminNav({
  badges,
  onOpenMenu,
}: {
  badges: { newOrders: number; todayPending: number; unreadNotifications: number };
  onOpenMenu: () => void;
}) {
  const pathname = usePathname();
  const nav = [
    { href: "/admin", label: "ড্যাশবোর্ড", icon: "📊", exact: true, badge: 0 },
    { href: "/admin/orders", label: "অর্ডার", icon: "📋", exact: false, badge: badges.newOrders },
    { href: "/admin/delivery", label: "ডেলিভারি", icon: "🚚", exact: false, badge: badges.todayPending },
    { href: "/admin/notifications", label: "বিজ্ঞপ্তি", icon: "🔔", exact: false, badge: badges.unreadNotifications },
  ];

  return (
    <nav
      aria-label="অ্যাডমিন মোবাইল মেনু"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur pb-safe lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {nav.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition ${
                  active ? "text-sky-700" : "text-slate-600 active:bg-slate-50"
                }`}
              >
                <span
                  aria-hidden
                  className={`relative rounded-full px-2.5 py-0.5 text-base leading-none ${active ? "bg-sky-100" : ""}`}
                >
                  {item.icon}
                  {item.badge > 0 && (
                    <span className="absolute -top-1 -right-1 rounded-full bg-red-600 px-1 py-0.5 text-[9px] font-bold leading-none text-white">
                      {bn(item.badge)}
                    </span>
                  )}
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex min-h-[54px] w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold text-slate-600 active:bg-slate-50"
          >
            <span aria-hidden className="px-2.5 py-0.5 text-base leading-none">
              ☰
            </span>
            <span>সব মেনু</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
