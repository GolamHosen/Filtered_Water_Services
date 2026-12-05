import Link from "next/link";
import { and, eq, ilike, or, type SQL } from "drizzle-orm";
import { customers, orders } from "@/db/schema";
import { CapacityBar, Card, PageTitle, Select, Stat } from "@/components/ui";
import { fetchOrders, OrdersTable } from "@/components/orders-table";
import { requireAdmin } from "@/lib/auth";
import { addDays, bn, ORDER_STATUS, SLOTS, taka, todayDhaka } from "@/lib/constants";
import { capacityInfo } from "@/lib/orders";
import { getAreas } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayDhaka();
  const explicitDate = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const allDates = !explicitDate && (sp.view === "all" || sp.date === "");
  const date = explicitDate ?? today;
  const status = ORDER_STATUS.some((s) => s.value === sp.status) ? sp.status : undefined;
  const slot = SLOTS.some((s) => s.value === sp.slot) ? sp.slot : undefined;
  const areaId = sp.area ? Number(sp.area) || 0 : 0;
  const q = sp.q?.trim();

  const conds: SQL[] = [];
  if (!allDates) conds.push(eq(orders.deliveryDate, date));
  if (status) conds.push(eq(orders.status, status));
  if (slot) conds.push(eq(orders.slot, slot));
  if (areaId > 0) conds.push(eq(customers.areaId, areaId));
  if (q) conds.push(or(ilike(customers.name, `%${q}%`), ilike(customers.phone, `%${q}%`), ilike(customers.address, `%${q}%`))!);

  const [rows, cap, areaList] = await Promise.all([
    fetchOrders(conds.length ? and(...conds) : undefined, { latestFirst: allDates, limit: allDates ? 200 : undefined }),
    capacityInfo(date),
    getAreas(),
  ]);

  const activeRows = rows.filter((r) => r.status !== "cancelled");
  const totalJars = activeRows.reduce((a, r) => a + r.jars, 0);
  const totalBill = activeRows.reduce((a, r) => a + r.jars * r.unitPrice + r.deliveryCharge, 0);
  const deliveredCount = rows.filter((r) => r.status === "delivered").length;

  const csvParams = new URLSearchParams();
  if (!allDates) csvParams.set("date", date);
  if (status) csvParams.set("status", status);
  const csvHref = `/api/admin/export/orders${csvParams.toString() ? `?${csvParams.toString()}` : ""}`;

  return (
    <div className="space-y-4">
      <PageTitle
        title={allDates ? "সব অর্ডার" : "অর্ডার"}
        action={
          <div className="flex flex-wrap gap-2">
            <a href={csvHref} download className="btn btn-ghost btn-sm">⬇ CSV</a>
            <Link href={`/admin/delivery?date=${date}`} className="btn btn-ghost btn-sm">🚚 ডেলিভারি রুট</Link>
            <Link href={`/admin/orders/new?date=${date}`} className="btn btn-primary btn-sm">+ নতুন অর্ডার</Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="মোট অর্ডার" value={bn(rows.length)} sub={`${bn(deliveredCount)}টি ডেলিভারি সম্পন্ন${allDates && rows.length === 200 ? " • সাম্প্রতিক ২০০টি" : ""}`} />
        <Stat label="সক্রিয় জার" value={`${bn(totalJars)}টি`} />
        <Stat label="মোট বিল" value={taka(totalBill)} />
        <Stat label={allDates ? "আজকের খালি ক্যাপাসিটি" : "খালি ক্যাপাসিটি"} value={`${bn(cap.remaining)}টি`} tone={cap.remaining === 0 ? "red" : undefined} />
      </div>

      <Card>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {allDates && <input type="hidden" name="view" value="all" />}
          <input name="q" defaultValue={q} placeholder="নাম / মোবাইল / ঠিকানা…" className="input lg:col-span-2" />
          <input type="date" name="date" defaultValue={allDates ? "" : date} className="input" />
          <Select name="status" options={ORDER_STATUS} allLabel="সব অবস্থা" defaultValue={status} />
          <Select name="slot" options={SLOTS.map((s) => ({ value: s.value, label: s.short }))} allLabel="সব সময়" defaultValue={slot} />
          <Select name="area" options={areaList.map((a) => ({ value: a.id, label: a.name }))} allLabel="সব এলাকা" defaultValue={sp.area} />
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-6">
            <button className="btn btn-primary btn-sm">ফিল্টার করুন</button>
            <Link href="/admin/orders?view=all" className={`btn btn-sm ${allDates ? "btn-primary" : "btn-ghost"}`}>সব অর্ডার (সব তারিখ)</Link>
            <Link href={`/admin/orders?date=${today}`} className={`btn btn-sm ${!allDates && date === today ? "btn-primary" : "btn-ghost"}`}>আজ</Link>
            <Link href={`/admin/orders?date=${addDays(today, 1)}`} className={`btn btn-sm ${!allDates && date === addDays(today, 1) ? "btn-primary" : "btn-ghost"}`}>আগামীকাল</Link>
            {!allDates && <Link href={`/admin/orders?date=${addDays(date, -1)}`} className="btn btn-ghost btn-sm">← আগের দিন</Link>}
            {!allDates && <Link href={`/admin/orders?date=${addDays(date, 1)}`} className="btn btn-ghost btn-sm">পরের দিন →</Link>}
          </div>
        </form>
        <div className="mt-4 max-w-md">
          <CapacityBar booked={cap.booked} cap={cap.cap} label={allDates ? "আজকের ক্যাপাসিটি" : undefined} />
        </div>
      </Card>
      <OrdersTable rows={rows} showDate={allDates} />
    </div>
  );
}
