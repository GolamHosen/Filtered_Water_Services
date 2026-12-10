import Link from "next/link";
import { and, count, desc, eq, gte, isNotNull, lt, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  areas,
  customers,
  expenses,
  labTests,
  maintenance,
  objections,
  orders,
  payments,
  productionLog,
  stockEntries,
  subscriptions,
} from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { AdminObjectionsList } from "@/components/admin-objections-list";
import { DemandRevenueChart, type DailyTrendPoint } from "@/components/dashboard-charts";
import { DashboardQuickPanel } from "@/components/dashboard-quick-panel";
import { OrderNotificationsFeed } from "@/components/order-notifications-feed";
import { fetchOrders, OrdersTable } from "@/components/orders-table";
import { Badge, CapacityBar, Card, PageTitle, Stat, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import {
  addDays,
  bn,
  EXPENSE_CATEGORIES,
  fmtDate,
  fmtDay,
  labelOf,
  PAYMENT_METHODS,
  SLOTS,
  taka,
  todayDhaka,
} from "@/lib/constants";
import { fetchObjections } from "@/lib/objections";
import { getCloudinaryStatus } from "@/lib/cloudinary";
import { fetchDashboardFeed, fetchNotificationCounts, resolveAdminWhatsappTarget } from "@/lib/order-notifications";
import { allBalances, capacityInfo } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { getWhatsappPublicStatus } from "@/lib/whatsapp";
import { DashboardCustomersCard, type DashboardCustomerRow } from "@/components/dashboard-customers-card";
import { generateOrdersAction, markAllNotificationsReadAction, sendReminderAction, verifyPayment } from "./actions";

export const dynamic = "force-dynamic";

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const orderTab = sp.orders === "all" ? "all" : sp.orders === "new" ? "new" : "today";
  const s = await getSettings();
  const today = todayDhaka();
  const tomorrow = addDays(today, 1);
  const month = today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const monthStart = `${month}-01`;
  const nextMonthStart = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const days14 = Array.from({ length: 14 }, (_, i) => addDays(today, -13 + i));

  const [
    capToday,
    capTomorrow,
    todays,
    extraOrders,
    [allOrdersCount],
    [allNewOrdersCount],
    bal,
    allCusts,
    areaRows,
    pendingPayRows,
    [pendingPayCount],
    [stock],
    [lastProd],
    dueMaint,
    [lastLab],
    [lastPublicLab],
    [failedLab],
    hist14,
    monthOrders,
    monthExpenses,
    monthPayments,
    activeSubs,
    [newCount],
    recentObjections,
    objStatusCounts,
    orderNotifs,
    notifCounts,
  ] = await Promise.all([
    capacityInfo(today),
    capacityInfo(tomorrow),
    fetchOrders(and(eq(orders.deliveryDate, today), ne(orders.status, "cancelled"))),
    orderTab === "all"
      ? fetchOrders(undefined, { latestFirst: true, limit: 100 })
      : orderTab === "new"
        ? fetchOrders(eq(orders.status, "new"), { latestFirst: true, limit: 100 })
        : Promise.resolve([]),
    db.select({ n: count() }).from(orders),
    db.select({ n: count() }).from(orders).where(eq(orders.status, "new")),
    allBalances(),
    db.select().from(customers),
    db.select().from(areas).orderBy(areas.deliveryOrder, areas.id),
    db
      .select({ p: payments, name: customers.name, phone: customers.phone, customerId: customers.id })
      .from(payments)
      .innerJoin(customers, eq(payments.customerId, customers.id))
      .where(eq(payments.status, "pending"))
      .orderBy(desc(payments.id))
      .limit(10),
    db.select({ n: count() }).from(payments).where(eq(payments.status, "pending")),
    db.select().from(stockEntries).orderBy(desc(stockEntries.date), desc(stockEntries.id)).limit(1),
    db.select().from(productionLog).orderBy(desc(productionLog.date), desc(productionLog.id)).limit(1),
    db.select().from(maintenance).where(and(isNotNull(maintenance.nextDueOn), lte(maintenance.nextDueOn, addDays(today, 7)))),
    db.select({ d: sql<string>`max(${labTests.date})` }).from(labTests),
    db
      .select({ date: labTests.date, result: labTests.result })
      .from(labTests)
      .where(eq(labTests.publicVisible, true))
      .orderBy(desc(labTests.date), desc(labTests.id))
      .limit(1),
    db.select({ n: count() }).from(labTests).where(eq(labTests.result, "fail")),
    db
      .select()
      .from(orders)
      .where(and(gte(orders.deliveryDate, days14[0]), lte(orders.deliveryDate, today), ne(orders.status, "cancelled"))),
    db
      .select()
      .from(orders)
      .where(and(eq(orders.status, "delivered"), gte(orders.deliveryDate, monthStart), lt(orders.deliveryDate, nextMonthStart))),
    db
      .select()
      .from(expenses)
      .where(and(gte(expenses.date, monthStart), lt(expenses.date, nextMonthStart))),
    db
      .select()
      .from(payments)
      .where(and(eq(payments.status, "verified"), gte(payments.date, monthStart), lt(payments.date, nextMonthStart))),
    db.select().from(subscriptions).where(eq(subscriptions.active, true)),
    db.select({ n: count() }).from(orders).where(and(eq(orders.status, "new"), sql`${orders.deliveryDate} >= ${today}`)),
    fetchObjections(undefined, 5),
    db.select({ status: objections.status, n: count() }).from(objections).groupBy(objections.status),
    fetchDashboardFeed({ limit: 6 }),
    fetchNotificationCounts(),
  ]);

  const waConfig = getWhatsappPublicStatus();
  const targetWa = resolveAdminWhatsappTarget(s);
  const cldStatus = getCloudinaryStatus();

  // Customer & balance aggregations
  const delReqCount = allCusts.filter((c) => c.deletionRequestedAt !== null).length;
  const leadsCount = allCusts.filter((c) => c.status === "lead").length;
  const activeCustCount = allCusts.filter((c) => c.status === "active").length;

  const totals = [...bal.values()].reduce(
    (a, b) => ({ out: a.out + b.jarsOut, dep: a.dep + b.deposit, due: a.due + Math.max(0, b.billed - b.paid) }),
    { out: 0, dep: 0, due: 0 },
  );

  const overLimitCusts = allCusts.filter((c) => (bal.get(c.id)?.jarsOut ?? 0) > s.maxJarsOut);
  const allDueCusts = allCusts
    .filter((c) => !c.phone.startsWith("deleted-"))
    .map((c) => {
      const b = bal.get(c.id);
      const due = b ? Math.max(0, b.billed - b.paid) : 0;
      return { c, due, jarsOut: b?.jarsOut ?? 0 };
    })
    .filter((x) => x.due > 0)
    .sort((a, b) => b.due - a.due);
  const topDueCusts = allDueCusts.slice(0, 5);

  // Today's delivery & slot stats
  const todayDeliveredOrders = todays.filter((o) => o.status === "delivered");
  const todayDeliveredJars = todayDeliveredOrders.reduce((a, o) => a + o.jars, 0);
  const todayBookedJars = todays.reduce((a, o) => a + o.jars, 0);
  const todayRevenue = todayDeliveredOrders.reduce((a, o) => a + o.jars * o.unitPrice + o.deliveryCharge, 0);
  const todayCollected = monthPayments.filter((p) => p.date === today).reduce((a, p) => a + p.amount, 0);

  const slotStats = SLOTS.map((sl) => {
    const list = todays.filter((o) => o.slot === sl.value);
    const jars = list.reduce((a, o) => a + o.jars, 0);
    const doneJars = list.filter((o) => o.status === "delivered").reduce((a, o) => a + o.jars, 0);
    return { ...sl, count: list.length, jars, doneJars };
  });

  // Area route load for today
  const areaLoadMap = new Map<string, { orders: number; jars: number; doneJars: number }>();
  for (const r of todays) {
    const key = r.area || "এলাকা নেই";
    const cur = areaLoadMap.get(key) ?? { orders: 0, jars: 0, doneJars: 0 };
    cur.orders += 1;
    cur.jars += r.jars;
    if (r.status === "delivered") cur.doneJars += r.jars;
    areaLoadMap.set(key, cur);
  }
  const areaLoads = [...areaLoadMap.entries()];

  // Build customer rows for the dashboard customer card with delete buttons
  const areaMap = new Map(areaRows.map((a) => [a.id, a.name]));
  const dashboardCusts: DashboardCustomerRow[] = allCusts
    .filter((c) => !c.phone.startsWith("deleted-"))
    .sort((a, b) => b.id - a.id)
    .map((c) => {
      const b = bal.get(c.id);
      return {
        id: c.id,
        name: c.name,
        institutionName: c.institutionName,
        phone: c.phone,
        areaName: c.areaId ? areaMap.get(c.areaId) ?? "" : "",
        status: c.status,
        jarsOut: b?.jarsOut ?? 0,
        due: b ? Math.max(0, b.billed - b.paid) : 0,
      };
    });

  // Monthly financials
  const monthDeliveredJars = monthOrders.reduce((a, o) => a + o.jars, 0);
  const monthRevenue = monthOrders.reduce((a, o) => a + o.jars * o.unitPrice + o.deliveryCharge, 0);
  const monthExpense = monthExpenses.reduce((a, e) => a + e.amount, 0);
  const monthProfit = monthRevenue - monthExpense;

  const expenseByCat = EXPENSE_CATEGORIES.map((c) => ({
    ...c,
    sum: monthExpenses.filter((e) => e.category === c.value).reduce((a, e) => a + e.amount, 0),
  }))
    .filter((c) => c.sum > 0)
    .sort((a, b) => b.sum - a.sum);

  const paymentByMethod = PAYMENT_METHODS.map((pm) => ({
    ...pm,
    sum: monthPayments.filter((p) => p.method === pm.value).reduce((a, p) => a + p.amount, 0),
  })).filter((pm) => pm.sum > 0);

  // 14-day chart data
  const trend14: DailyTrendPoint[] = days14.map((d) => {
    const dayOrds = hist14.filter((o) => o.deliveryDate === d);
    const delOrds = dayOrds.filter((o) => o.status === "delivered");
    return {
      date: d,
      label: fmtDay(d),
      shortLabel: bn(Number(d.slice(8))),
      booked: dayOrds.reduce((a, o) => a + o.jars, 0),
      delivered: delOrds.reduce((a, o) => a + o.jars, 0),
      revenue: delOrds.reduce((a, o) => a + o.jars * o.unitPrice + o.deliveryCharge, 0),
    };
  });

  const objCountMap = new Map(objStatusCounts.map((r) => [r.status, r.n]));
  const newObjCount = objCountMap.get("new") ?? 0;
  const reviewingObjCount = objCountMap.get("reviewing") ?? 0;
  const resolvedObjCount = objCountMap.get("resolved") ?? 0;
  const totalObjCount = newObjCount + reviewingObjCount + resolvedObjCount;

  // Subscriptions due today or tomorrow
  const dueSubs = activeSubs.filter((sub) => sub.nextDate <= tomorrow && (!sub.pausedUntil || sub.pausedUntil < sub.nextDate));
  const labOld = !lastLab?.d || lastLab.d < addDays(today, -90);
  const todayCapPct = capToday.cap > 0 ? Math.round((capToday.booked / capToday.cap) * 100) : 0;
  const tomorrowCapPct = capTomorrow.cap > 0 ? Math.round((capTomorrow.booked / capTomorrow.cap) * 100) : 0;
  const hasAlerts =
    delReqCount > 0 ||
    dueMaint.length > 0 ||
    labOld ||
    failedLab.n > 0 ||
    overLimitCusts.length > 0 ||
    todayCapPct >= 85 ||
    newObjCount > 0 ||
    reviewingObjCount > 0;

  const maxAreaJars = Math.max(1, ...areaLoads.map(([, v]) => v.jars));
  const displayedOrders = orderTab === "today" ? todays : extraOrders;
  const orderCsvHref =
    orderTab === "all"
      ? "/api/admin/export/orders"
      : orderTab === "new"
        ? "/api/admin/export/orders?status=new"
        : `/api/admin/export/orders?date=${today}`;

  return (
    <div className="space-y-5">
      <PageTitle
        title="ড্যাশবোর্ড"
        sub={`আজ ${fmtDate(today)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <a href={`/api/admin/export/orders?date=${today}`} download className="btn btn-ghost btn-sm">
              ⬇ আজকের CSV
            </a>
            <Link href="/admin/orders?view=all" className="btn btn-ghost btn-sm">
              📋 সব অর্ডার ({bn(allOrdersCount.n)})
            </Link>
            <Link href="/admin/delivery" className="btn btn-ghost btn-sm">
              🚚 ডেলিভারি বোর্ড
            </Link>
            <Link href="/admin/orders/new" className="btn btn-primary btn-sm">
              + ফোন/স্টাফ অর্ডার
            </Link>
          </div>
        }
      />

      {/* Operational Status Banners */}
      {!s.ordersOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          <p>⚠️ সার্ভে মোড চালু — গ্রাহকরা এখন অনলাইনে অর্ডার করতে পারছেন না। চালু করতে সেটিংস থেকে সার্ভে মোড বন্ধ করুন।</p>
          <Link href="/admin/settings" className="btn btn-ghost btn-sm !border-amber-300 !bg-white">
            সেটিংস খুলুন
          </Link>
        </div>
      )}

      {dueSubs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
          <div>
            <p className="font-semibold">🔄 আজ ও আগামীকালের জন্য {bn(dueSubs.length)}টি নিয়মিত (সাবস্ক্রিপশন) অর্ডার তৈরি বাকি আছে</p>
            <p className="text-xs text-sky-700">এক ক্লিকেই সক্রিয় সাবস্ক্রিপশন থেকে অর্ডার তৈরি করুন।</p>
          </div>
          <ActionForm action={generateOrdersAction} schemaKey="generateOrders" submit="অর্ডার তৈরি করুন" resetOnOk={false} className="flex items-center gap-2" btnClass="btn btn-primary btn-sm">
            <input type="hidden" name="days" value="1" />
          </ActionForm>
        </div>
      )}

      {notifCounts.unreadDashboard > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
          <div>
            <p className="font-semibold">
              🔔 {bn(notifCounts.unreadDashboard)}টি নতুন গ্রাহক অর্ডারের বিজ্ঞপ্তি এসেছে!
            </p>
            <p className="text-xs text-emerald-800">
              সম্পূর্ণ বিবরণ নিচের লাইভ অর্ডার বিজ্ঞপ্তি বক্সে দেখুন এবং অর্ডার নিশ্চিত করুন।
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="#live-order-notifications" className="btn btn-ghost btn-sm !border-emerald-300 !bg-white !text-emerald-900">
              বিবরণ দেখুন ↓
            </a>
            <form action={markAllNotificationsReadAction}>
              <button className="btn btn-primary btn-sm">সব পড়া হয়েছে</button>
            </form>
          </div>
        </div>
      )}

      {newObjCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950">
          <div>
            <p className="font-semibold">
              ✉️ {bn(newObjCount)}টি নতুন গ্রাহক অভিযোগপত্র এসেছে — দ্রুত দেখে ব্যবস্থা নিন
            </p>
            <p className="text-xs text-red-800">
              নিচের অভিযোগ বাক্স বা অভিযোগ পেজ থেকে বিস্তারিত পড়ে জবাব দিন।
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="#objections-box" className="btn btn-ghost btn-sm !border-red-200 !bg-white !text-red-800">
              নিচে দেখুন ↓
            </a>
            <Link href="/admin/objections?status=new" className="btn btn-danger btn-sm">
              সব অভিযোগ ({bn(totalObjCount)})
            </Link>
          </div>
        </div>
      )}

      {/* Capacity, Delivery Progress & Plant Stock */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="আজকের ক্যাপাসিটি ও ডেলিভারি"
          action={<Link href="/admin/orders" className="text-xs font-semibold text-sky-700 underline">বিস্তারিত</Link>}
        >
          <CapacityBar booked={capToday.booked} cap={capToday.cap} />
          <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
            <span>ডেলিভারি সম্পন্ন: <b>{bn(todayDeliveredOrders.length)}</b>/{bn(todays.length)} অর্ডার</span>
            <span><b>{bn(todayDeliveredJars)}</b>/{bn(todayBookedJars)} জার</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${todayBookedJars > 0 ? Math.min(100, Math.round((todayDeliveredJars / todayBookedJars) * 100)) : 0}%` }}
            />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {slotStats.map((sl) => (
              <div key={sl.value} className="rounded-xl bg-slate-50 px-2 py-1.5">
                <p className="text-xs font-semibold text-slate-600">{sl.short}</p>
                <p className="text-sm font-bold text-slate-900">{bn(sl.jars)} জার</p>
                <p className="text-xs font-medium text-emerald-700">{bn(sl.doneJars)} সম্পন্ন</p>
              </div>
            ))}
          </div>
        </Card>

        <Card
          title="আগামীকালের বুকিং"
          action={<Link href={`/admin/orders?date=${tomorrow}`} className="text-xs font-semibold text-sky-700 underline">দেখুন</Link>}
        >
          <CapacityBar booked={capTomorrow.booked} cap={capTomorrow.cap} />
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">আগামীকালের খালি জায়গা</p>
              <p className="mt-0.5 text-lg font-bold text-sky-800">{bn(capTomorrow.remaining)}টি জার</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">সক্রিয় সাবস্ক্রিপশন</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900">{bn(activeSubs.length)}টি</p>
            </div>
          </div>
          {tomorrowCapPct >= 85 && (
            <p className="mt-2 text-xs font-semibold text-amber-700">⚠️ আগামীকালের সীমার {bn(tomorrowCapPct)}% পূর্ণ হয়ে গেছে।</p>
          )}
        </Card>

        <Card
          title="প্লান্ট ও স্টক অবস্থা"
          action={<Link href="/admin/production" className="text-xs font-semibold text-sky-700 underline">উৎপাদন লগ</Link>}
        >
          {stock ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-sky-50 p-3">
                  <p className="text-xs text-sky-700">ভরা জার (স্টকে)</p>
                  <p className="mt-0.5 text-2xl font-bold text-sky-900">{bn(stock.filledJars)}টি</p>
                </div>
                <div className="rounded-xl bg-cyan-50 p-3">
                  <p className="text-xs text-cyan-800">ট্যাংকে পানি</p>
                  <p className="mt-0.5 text-2xl font-bold text-cyan-950">{bn(stock.tankLitres)} <span className="text-sm font-medium">লি.</span></p>
                  <p className="text-xs text-cyan-800">≈ {bn(Math.floor(stock.tankLitres / 20))}টি জার</p>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                হালনাগাদ: {fmtDate(stock.date)}
                {stock.supplier ? ` • সরবরাহকারী: ${stock.supplier}` : ""}
                {lastProd ? ` • সর্বশেষ উৎপাদন: ${bn(lastProd.jarsFilled)} জার (${fmtDate(lastProd.date)})` : ""}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
              <p>এখনও কোনো স্টক এন্ট্রি নেই।</p>
              <p className="mt-1 text-xs">নিচের &quot;দ্রুত এন্ট্রি&quot; বা উৎপাদন পেজ থেকে স্টক যুক্ত করুন।</p>
            </div>
          )}
        </Card>
      </div>

      {/* Live Order & WhatsApp Notifications Box */}
      <div id="live-order-notifications">
        <Card
          title={`লাইভ অর্ডার বিজ্ঞপ্তি ও WhatsApp অ্যালার্ট (${bn(notifCounts.totalDashboard)})`}
          action={
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone={waConfig.configured ? "green" : "amber"}>
                {waConfig.configured ? `WhatsApp: ${waConfig.label}` : "WhatsApp: সিমুলেটেড"}
              </Badge>
              {targetWa ? (
                <Badge tone="sky">📲 +{targetWa}</Badge>
              ) : (
                <Link href="/admin/settings" className="font-semibold text-amber-700 underline">
                  + WhatsApp নম্বর যুক্ত করুন
                </Link>
              )}
              {notifCounts.unreadDashboard > 0 && <Badge tone="red">নতুন: {bn(notifCounts.unreadDashboard)}টি</Badge>}
              <Link href="/admin/notifications" className="font-semibold text-sky-700 underline">
                সব বিজ্ঞপ্তি →
              </Link>
            </div>
          }
        >
          <OrderNotificationsFeed
            items={orderNotifs}
            empty="এখনও কোনো অর্ডার বিজ্ঞপ্তি নেই। গ্রাহক নতুন অর্ডার দিলেই সাথে সাথে এখানে এবং আপনার WhatsApp-এ চলে আসবে।"
          />
        </Card>
      </div>

      {/* 8-KPI Financial & Operational Grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="আজকের বিল / নগদ আদায়"
          value={taka(todayRevenue)}
          sub={`আজ জমা হয়েছে: ${taka(todayCollected)}`}
          tone="green"
        />
        <Stat
          label="এই মাসের নিট লাভ"
          value={taka(monthProfit)}
          sub={`আয় ${taka(monthRevenue)} • খরচ ${taka(monthExpense)}`}
          tone={monthProfit >= 0 ? "green" : "red"}
        />
        <Stat
          label="নিশ্চিতের অপেক্ষায় অর্ডার"
          value={bn(newCount.n)}
          sub={`আজ মোট অর্ডার ${bn(todays.length)}টি`}
          tone={newCount.n > 0 ? "amber" : undefined}
        />
        <Stat
          label="গ্রাহকের কাছে জার"
          value={`${bn(totals.out)}টি`}
          sub={`${bn(activeCustCount)} সক্রিয় • ${bn(leadsCount)} লিড`}
          tone={overLimitCusts.length > 0 ? "red" : undefined}
        />
        <Stat label="জমা জামানত" value={taka(totals.dep)} sub={`ডিফল্ট জামানত ${taka(s.depositPerJar)}/জার`} />
        <Stat
          label="মোট বকেয়া"
          value={taka(totals.due)}
          sub={allDueCusts.length > 0 ? `${bn(allDueCusts.length)} জন বকেয়াদার` : "সব পরিশোধিত"}
          tone={totals.due > 0 ? "red" : "green"}
        />
        <Stat
          label="যাচাই বাকি পেমেন্ট"
          value={bn(pendingPayCount.n)}
          sub="বিকাশ / নগদ TrxID"
          tone={pendingPayCount.n > 0 ? "amber" : undefined}
        />
        <Stat
          label="এই মাসের ডেলিভারি"
          value={`${bn(monthDeliveredJars)}টি জার`}
          sub={`${bn(monthOrders.length)}টি সম্পন্ন অর্ডার`}
        />
      </div>

      {/* 14-Day Chart + Monthly Financial Breakdown */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DemandRevenueChart data={trend14} cap={capToday.cap} />
        </div>

        <Card
          title="মাসিক আয় ও খরচের চিত্র"
          action={<Link href="/admin/reports" className="text-xs font-semibold text-sky-700 underline">পূর্ণ রিপোর্ট</Link>}
        >
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-slate-50 p-3 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-600">মোট আয় ({month})</span>
                <span className="font-bold text-slate-900">{taka(monthRevenue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">মোট খরচ</span>
                <span className="font-bold text-red-600">{taka(monthExpense)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="font-semibold text-slate-800">নিট লাভ / ক্ষতি</span>
                <span className={`font-bold ${monthProfit >= 0 ? "text-emerald-700" : "text-red-600"}`}>{taka(monthProfit)}</span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold text-slate-500">শীর্ষ খরচের খাত</p>
              {expenseByCat.length === 0 ? (
                <p className="text-xs text-slate-500">এই মাসে কোনো খরচ এন্ট্রি হয়নি।</p>
              ) : (
                <div className="space-y-2">
                  {expenseByCat.slice(0, 5).map((c) => {
                    const pct = monthExpense > 0 ? Math.round((c.sum / monthExpense) * 100) : 0;
                    return (
                      <div key={c.value}>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-700">{c.label}</span>
                          <span className="font-semibold">{taka(c.sum)} ({bn(pct)}%)</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {paymentByMethod.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="mb-1.5 text-xs font-bold text-slate-500">এই মাসে পরিশোধের মাধ্যম</p>
                <div className="flex flex-wrap gap-1.5">
                  {paymentByMethod.map((pm) => (
                    <Badge key={pm.value} tone="sky">
                      {pm.label}: {taka(pm.sum)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Area Load, Alerts & Quick Entry */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          title="এলাকা অনুযায়ী আজকের রুট"
          action={<Link href="/admin/delivery" className="text-xs font-semibold text-sky-700 underline">ডেলিভারি বোর্ড</Link>}
        >
          {areaLoads.length === 0 ? (
            <div className="space-y-2 text-sm text-slate-500">
              <p>আজ এখনও কোনো এলাকার অর্ডার নেই।</p>
              <p className="text-xs">মোট সক্রিয় এলাকা: {bn(areaRows.length)}টি — <Link href="/admin/settings" className="text-sky-700 underline">এলাকা ব্যবস্থাপনা</Link></p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {areaLoads.map(([areaName, v]) => (
                <div key={areaName}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-semibold text-slate-800">{areaName}</span>
                    <span className="shrink-0 text-slate-600">
                      <b>{bn(v.doneJars)}</b>/{bn(v.jars)} জার ({bn(v.orders)}টি)
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${Math.round((v.jars / maxAreaJars) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="সতর্কতা ও মান নিয়ন্ত্রণ">
          <ul className="space-y-2 text-sm">
            {delReqCount > 0 && (
              <li className="rounded-xl bg-red-50 px-3 py-2 text-red-900">
                🔒 <b>{bn(delReqCount)}টি</b> তথ্য মুছে ফেলার অনুরোধ —{" "}
                <Link className="font-semibold underline" href="/admin/customers?filter=deletion">
                  পর্যালোচনা করুন
                </Link>
              </li>
            )}
            {(newObjCount > 0 || reviewingObjCount > 0) && (
              <li className="rounded-xl bg-red-50 px-3 py-2 text-red-900">
                ✉️{" "}
                <b>
                  {newObjCount > 0 ? `${bn(newObjCount)}টি নতুন` : ""}
                  {newObjCount > 0 && reviewingObjCount > 0 ? " ও " : ""}
                  {reviewingObjCount > 0 ? `${bn(reviewingObjCount)}টি পর্যালোচনাধীন` : ""}
                </b>{" "}
                গ্রাহক অভিযোগপত্র —{" "}
                <Link className="font-semibold underline" href="/admin/objections">
                  দেখুন ও জবাব দিন
                </Link>
              </li>
            )}
            {overLimitCusts.length > 0 && (
              <li className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                ⚠️ <b>{bn(overLimitCusts.length)} জন</b> গ্রাহকের কাছে সীমার ({bn(s.maxJarsOut)}টি) বেশি জার আছে —{" "}
                <Link className="font-semibold underline" href={`/admin/customers/${overLimitCusts[0].id}`}>
                  {overLimitCusts[0].name}
                </Link>
              </li>
            )}
            {todayCapPct >= 85 && (
              <li className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                📦 আজকের ক্যাপাসিটির <b>{bn(todayCapPct)}%</b> পূর্ণ হয়ে গেছে।
              </li>
            )}
            {dueMaint.map((item) => (
              <li key={item.id} className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                🔧 <b>{item.item}</b> — পরিবর্তনের সময়: {fmtDate(item.nextDueOn)}{" "}
                <Link className="underline" href="/admin/quality">
                  দেখুন
                </Link>
              </li>
            ))}
            {failedLab.n > 0 && (
              <li className="rounded-xl bg-red-50 px-3 py-2 text-red-900">
                🧪 <b>{bn(failedLab.n)}টি</b> ল্যাব টেস্ট মান পূরণ করেনি —{" "}
                <Link className="font-semibold underline" href="/admin/quality">
                  মান পরীক্ষা করুন
                </Link>
              </li>
            )}
            {labOld && (
              <li className="rounded-xl bg-slate-50 px-3 py-2 text-slate-700">
                🧪 ৯০ দিনের মধ্যে কোনো ল্যাব টেস্ট রেকর্ড নেই —{" "}
                <Link className="font-semibold text-sky-700 underline" href="/admin/quality">
                  রেকর্ড যুক্ত করুন
                </Link>
              </li>
            )}
            {!hasAlerts && (
              <li className="rounded-xl bg-emerald-50 px-3 py-2.5 font-medium text-emerald-800">
                ✔ সব অপারেশন, রক্ষণাবেক্ষণ ও মান নিয়ন্ত্রণ স্বাভাবিক আছে।
              </li>
            )}
            {lastPublicLab && (
              <li className="rounded-xl bg-sky-50 px-3 py-2 text-sky-900">
                🌐 সর্বশেষ প্রকাশিত রিপোর্ট: <b>{fmtDate(lastPublicLab.date)}</b> —{" "}
                <Link className="font-semibold underline" href="/quality" target="_blank">
                  সাইটে দেখুন ↗
                </Link>
              </li>
            )}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <Link href="/admin/customers/new" className="btn btn-ghost btn-sm">+ নতুন গ্রাহক</Link>
            <Link href="/admin/objections" className="btn btn-ghost btn-sm">✉️ অভিযোগ বাক্স ({bn(totalObjCount)})</Link>
            <Link href="/admin/survey" className="btn btn-ghost btn-sm">সার্ভে ফল</Link>
            <Link href="/admin/quality" className="btn btn-ghost btn-sm">🧪 পানির রিপোর্ট ও মান</Link>
            <Link href="/admin/settings" className="btn btn-ghost btn-sm">সেটিংস</Link>
          </div>
        </Card>

        <DashboardQuickPanel
          today={today}
          defaultFilledJars={stock?.filledJars}
          defaultTankLitres={stock?.tankLitres}
          cloudinaryActive={cldStatus.configured}
        />
      </div>

      {/* Actionable Queues: Pending Payments & Top Overdue Customers */}
      {(pendingPayRows.length > 0 || topDueCusts.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-2">
          {pendingPayRows.length > 0 && (
            <Card
              title={`যাচাই বাকি পেমেন্ট (${bn(pendingPayCount.n)}টি)`}
              action={<Link href="/admin/billing" className="text-xs font-semibold text-sky-700 underline">বিলিং পেজ</Link>}
            >
              <Table head={["গ্রাহক", "টাকা", "মাধ্যম", "TrxID", "অ্যাকশন"]}>
                {pendingPayRows.map(({ p, name, customerId }) => (
                  <tr key={p.id}>
                    <td className="td">
                      <Link href={`/admin/customers/${customerId}`} className="font-semibold text-sky-800 underline">
                        {name}
                      </Link>
                    </td>
                    <td className="td font-bold">{taka(p.amount)}</td>
                    <td className="td">{labelOf(PAYMENT_METHODS, p.method)}</td>
                    <td className="td font-mono text-xs">{p.trxId || "—"}</td>
                    <td className="td">
                      <div className="flex gap-1">
                        <form action={verifyPayment.bind(null, p.id, true)}>
                          <button className="btn btn-primary btn-sm">যাচাই</button>
                        </form>
                        <form action={verifyPayment.bind(null, p.id, false)}>
                          <button className="btn btn-ghost btn-sm text-red-700">ভুল</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}

          {topDueCusts.length > 0 && (
            <Card
              title="শীর্ষ বকেয়াদার গ্রাহক"
              action={<Link href="/admin/billing" className="text-xs font-semibold text-sky-700 underline">সব বকেয়া</Link>}
            >
              <Table head={["গ্রাহক", "জার আছে", "বকেয়া", ""]}>
                {topDueCusts.map(({ c, due, jarsOut }) => (
                  <tr key={c.id}>
                    <td className="td">
                      <Link href={`/admin/customers/${c.id}`} className="font-semibold text-sky-800 underline">
                        {c.institutionName || c.name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        <a href={`tel:${c.phone}`}>{bn(c.phone)}</a>
                      </p>
                    </td>
                    <td className="td">{bn(jarsOut)}টি</td>
                    <td className="td font-bold text-red-600">{taka(due)}</td>
                    <td className="td">
                      <form action={sendReminderAction.bind(null, c.id)}>
                        <button className="btn btn-ghost btn-sm">এসএমএস</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
        </div>
      )}

      {/* Customer Objections Box */}
      <div id="objections-box">
        <Card
          title={`গ্রাহক অভিযোগ বাক্স (${bn(totalObjCount)})`}
          action={
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {newObjCount > 0 && <Badge tone="red">নতুন: {bn(newObjCount)}টি</Badge>}
              {reviewingObjCount > 0 && <Badge tone="amber">পর্যালোচনাধীন: {bn(reviewingObjCount)}টি</Badge>}
              <Link href="/admin/objections" className="font-semibold text-sky-700 underline">
                সব অভিযোগ দেখুন →
              </Link>
            </div>
          }
        >
          <AdminObjectionsList
            items={recentObjections}
            empty="এখনও কোনো গ্রাহক অভিযোগপত্র পাঠাননি।"
          />
        </Card>
      </div>

      {/* Customer List with Delete */}
      <DashboardCustomersCard customers={dashboardCusts} />

      {/* Orders Overview (Today / New / All) */}
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold text-slate-900">অর্ডার তালিকা</h2>
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
              <Link
                href="/admin"
                scroll={false}
                className={`rounded-lg px-2.5 py-1.5 transition ${orderTab === "today" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              >
                আজকের ({bn(todays.length)})
              </Link>
              <Link
                href="/admin?orders=new"
                scroll={false}
                className={`rounded-lg px-2.5 py-1.5 transition ${orderTab === "new" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              >
                নতুন / অপেক্ষমাণ ({bn(allNewOrdersCount.n)})
              </Link>
              <Link
                href="/admin?orders=all"
                scroll={false}
                className={`rounded-lg px-2.5 py-1.5 transition ${orderTab === "all" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              >
                সব অর্ডার ({bn(allOrdersCount.n)})
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <a href={orderCsvHref} download className="text-slate-600 underline hover:text-sky-700">
              ⬇ CSV
            </a>
            <Link href="/admin/orders?view=all" className="text-sky-700 underline">
              পূর্ণ ফিল্টারসহ সব অর্ডার
            </Link>
            <Link href="/admin/delivery" className="font-semibold text-sky-700 underline">
              ডেলিভারি রুট →
            </Link>
          </div>
        </div>

        <OrdersTable rows={displayedOrders} showDate={orderTab !== "today"} />

        {((orderTab === "all" && allOrdersCount.n > displayedOrders.length) ||
          (orderTab === "new" && allNewOrdersCount.n > displayedOrders.length)) && (
          <p className="text-xs text-slate-500">
            সাম্প্রতিক {bn(displayedOrders.length)}টি দেখানো হচ্ছে — বাকি সব অর্ডার দেখতে{" "}
            <Link href="/admin/orders?view=all" className="font-semibold text-sky-700 underline">
              সব অর্ডার পেজে
            </Link>{" "}
            যান।
          </p>
        )}
      </section>
    </div>
  );
}
