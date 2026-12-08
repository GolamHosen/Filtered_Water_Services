import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { and, count, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers, maintenance, objections, orders, payments, subscriptions } from "@/db/schema";
import { AdminShell } from "@/components/admin-shell";
import { getStaff } from "@/lib/auth";
import { addDays, fmtDay, todayDhaka } from "@/lib/constants";
import { fetchNotificationCounts } from "@/lib/order-notifications";
import { getSettings } from "@/lib/settings";
import { logoutStaffAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");

  if (staff.role !== "admin") {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
            <Link href="/admin/delivery" className="flex items-center gap-2 font-bold text-sky-800">
              <Image
                src="/logo.png"
                alt="লোগো"
                width={36}
                height={36}
                priority
                className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
              />
              {`ডেলিভারি${staff.name ? ` — ${staff.name}` : ""}`}
            </Link>
            <form action={logoutStaffAction}>
              <button className="btn btn-ghost btn-sm">লগআউট</button>
            </form>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-5">{children}</main>
      </div>
    );
  }

  const today = todayDhaka();
  const tomorrow = addDays(today, 1);

  const [s, [newOrders], [todayPending], [pendingPay], [delReq], [maintDue], dueSubs, [newObj], notifCounts] = await Promise.all([
    getSettings(),
    db.select({ n: count() }).from(orders).where(and(eq(orders.status, "new"), sql`${orders.deliveryDate} >= ${today}`)),
    db.select({ n: count() }).from(orders).where(and(eq(orders.deliveryDate, today), inArray(orders.status, ["new", "confirmed"]))),
    db.select({ n: count() }).from(payments).where(eq(payments.status, "pending")),
    db.select({ n: count() }).from(customers).where(isNotNull(customers.deletionRequestedAt)),
    db.select({ n: count() }).from(maintenance).where(and(isNotNull(maintenance.nextDueOn), lte(maintenance.nextDueOn, addDays(today, 7)))),
    db
      .select({ nextDate: subscriptions.nextDate, pausedUntil: subscriptions.pausedUntil })
      .from(subscriptions)
      .where(and(eq(subscriptions.active, true), lte(subscriptions.nextDate, tomorrow))),
    db.select({ n: count() }).from(objections).where(eq(objections.status, "new")),
    fetchNotificationCounts(),
  ]);

  const dueSubscriptions = dueSubs.filter((x) => !x.pausedUntil || x.pausedUntil < x.nextDate).length;

  return (
    <AdminShell
      businessName={s.businessName}
      ordersOpen={s.ordersOpen}
      todayLabel={`আজ ${fmtDay(today)}`}
      staffName={staff.name}
      badges={{
        newOrders: newOrders.n,
        todayPending: todayPending.n,
        pendingPayments: pendingPay.n,
        deletionRequests: delReq.n,
        maintenanceDue: maintDue.n,
        dueSubscriptions,
        newObjections: newObj.n,
        unreadNotifications: notifCounts.unreadDashboard,
      }}
    >
      {children}
    </AdminShell>
  );
}
