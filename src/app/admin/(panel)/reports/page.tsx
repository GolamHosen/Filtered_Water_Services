import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers, expenses, jarLedger, orders, productionLog } from "@/db/schema";
import { Card, PageTitle, Stat, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { addDays, bn, EXPENSE_CATEGORIES, fmtDay, labelOf, taka, todayDhaka } from "@/lib/constants";
import { allBalances } from "@/lib/orders";
import { dailyCap, getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const range = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const s = await getSettings();
  const today = todayDhaka();
  const from = addDays(today, -(range - 1));
  const cap = dailyCap(s);

  const [ords, exps, led, prod, bal, areaRows, custRows] = await Promise.all([
    db.select().from(orders).where(and(gte(orders.deliveryDate, from), lte(orders.deliveryDate, today))),
    db.select().from(expenses).where(and(gte(expenses.date, from), lte(expenses.date, today))),
    db.select().from(jarLedger).where(and(gte(jarLedger.date, from), lte(jarLedger.date, today))),
    db.select().from(productionLog).where(and(gte(productionLog.date, from), lte(productionLog.date, today))),
    allBalances(),
    db.select().from(areas),
    db.select().from(customers),
  ]);

  const delivered = ords.filter((o) => o.status === "delivered");
  const jarsDelivered = delivered.reduce((a, o) => a + o.jars, 0);
  const revenue = delivered.reduce((a, o) => a + o.jars * o.unitPrice + o.deliveryCharge, 0);
  const expense = exps.reduce((a, e) => a + e.amount, 0);
  const cpj = jarsDelivered ? expense / jarsDelivered : 0;
  const avgPrice = jarsDelivered ? revenue / jarsDelivered : 0;
  const cancelled = ords.filter((o) => o.status === "cancelled").length;
  const lostJars = led.filter((l) => l.reason === "lost" || l.reason === "damage").reduce((a, l) => a - l.change, 0);

  // demand vs capacity (last 14 days incl. today)
  const days14 = Array.from({ length: 14 }, (_, i) => addDays(today, -13 + i));
  const hist = await db
    .select()
    .from(orders)
    .where(and(gte(orders.deliveryDate, days14[0]), lte(orders.deliveryDate, today)));
  const demand14 = days14.map((d) => ({ d, jars: hist.filter((o) => o.deliveryDate === d && o.status !== "cancelled").reduce((a, o) => a + o.jars, 0) }));
  const avgDemand = demand14.reduce((a, x) => a + x.jars, 0) / 14;
  const peak = Math.max(0, ...demand14.map((x) => x.jars));
  const util = pct(avgDemand, cap);

  // area revenue + best customers
  const byArea = new Map<string, { jars: number; revenue: number }>();
  const byCust = new Map<number, { jars: number; revenue: number }>();
  const custMap = new Map(custRows.map((c) => [c.id, c]));
  const areaName = new Map(areaRows.map((a) => [a.id, a.name]));
  for (const o of delivered) {
    const c = custMap.get(o.customerId);
    const key = (c?.areaId && areaName.get(c.areaId)) || "এলাকা নেই";
    const rev = o.jars * o.unitPrice + o.deliveryCharge;
    const a = byArea.get(key) ?? { jars: 0, revenue: 0 };
    a.jars += o.jars;
    a.revenue += rev;
    byArea.set(key, a);
    const b = byCust.get(o.customerId) ?? { jars: 0, revenue: 0 };
    b.jars += o.jars;
    b.revenue += rev;
    byCust.set(o.customerId, b);
  }
  const topCust = [...byCust.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 8);

  // repeat rate: customers whose 2nd order was within 14 days of their 1st (all-time orders)
  const all = await db.select({ c: orders.customerId, d: orders.deliveryDate }).from(orders).where(eq(orders.status, "delivered"));
  const first = new Map<number, string[]>();
  for (const r of all) first.set(r.c, [...(first.get(r.c) ?? []), r.d]);
  const buyers = [...first.values()];
  const repeat = buyers.filter((ds) => {
    const sorted = [...ds].sort();
    return sorted.length > 1 && sorted[1] <= addDays(sorted[0], 14);
  }).length;

  const outJars = [...bal.values()].reduce((a, b) => a + b.jarsOut, 0);
  const totalDue = [...bal.values()].reduce((a, b) => a + Math.max(0, b.billed - b.paid), 0);

  const hours = prod.reduce((a, p) => a + p.machineHours, 0);
  const litres = prod.reduce((a, p) => a + p.litresProduced, 0);
  const measured = hours > 0 ? Math.round(litres / hours) : null;

  const byCat = EXPENSE_CATEGORIES.map((c) => ({ label: c.label, sum: exps.filter((e) => e.category === c.value).reduce((a, e) => a + e.amount, 0) })).filter((c) => c.sum > 0);

  let advice = "পর্যাপ্ত তথ্য নেই — কয়েক সপ্তাহ অর্ডার জমলে এখানে পরামর্শ দেখাবে।";
  if (hist.length > 0) {
    if (util >= 85) advice = `গড় চাহিদা সীমার ${bn(util)}% — বড় প্লান্ট (যেমন ৫০০ লি./ঘণ্টা) নিয়ে ভাবার সময় এসেছে। ২০০ জার/দিন লক্ষ্যে প্রয়োজন প্রায় ৩৩৪ লি./ঘণ্টা (১২ ঘণ্টায়)।`;
    else if (util >= 60) advice = `গড় চাহিদা সীমার ${bn(util)}% — বৃদ্ধি অব্যাহত থাকলে পরবর্তী ২–৩ মাসে সক্ষমতা বাড়ানোর পরিকল্পনা শুরু করুন।`;
    else advice = `গড় চাহিদা সীমার মাত্র ${bn(util)}% — এখনই বড় বিনিয়োগের দরকার নেই; আগে গ্রাহক বাড়ান।`;
  }

  return (
    <div className="space-y-5">
      <PageTitle
        title="রিপোর্ট ও বিশ্লেষণ"
        sub={`গত ${bn(range)} দিন`}
        action={
          <form className="flex gap-2">
            <select name="days" defaultValue={range} className="input !w-auto">
              <option value="7">৭ দিন</option>
              <option value="30">৩০ দিন</option>
              <option value="90">৯০ দিন</option>
            </select>
            <button className="btn btn-ghost">দেখুন</button>
          </form>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="ডেলিভারি হওয়া জার" value={bn(jarsDelivered)} />
        <Stat label="আয়" value={taka(revenue)} />
        <Stat label="খরচ" value={taka(expense)} />
        <Stat label="নিট লাভ" value={taka(revenue - expense)} tone={revenue - expense >= 0 ? "green" : "red"} />
        <Stat label="প্রতি জারের খরচ" value={jarsDelivered ? taka(cpj) : "—"} sub="মোট খরচ ÷ ডেলিভারি জার" />
        <Stat label="প্রতি জারের গড় দাম" value={jarsDelivered ? taka(avgPrice) : "—"} />
        <Stat label="প্রতি জারে লাভ" value={jarsDelivered ? taka(avgPrice - cpj) : "—"} tone={avgPrice - cpj >= 0 ? "green" : "red"} />
        <Stat label="রিপিট রেট (১৪ দিনে ২য় অর্ডার)" value={`${bn(pct(repeat, buyers.length))}%`} sub={`${bn(repeat)}/${bn(buyers.length)} গ্রাহক`} />
        <Stat label="গ্রাহকের কাছে জার" value={bn(outJars)} />
        <Stat label="নষ্ট/হারানো জার" value={bn(lostJars)} tone={lostJars > 0 ? "red" : undefined} />
        <Stat label="বাতিল অর্ডার" value={bn(cancelled)} sub={`মোট ${bn(ords.length)}টির মধ্যে`} />
        <Stat label="মোট বকেয়া" value={taka(totalDue)} tone={totalDue > 0 ? "red" : "green"} />
      </div>

      <Card title="চাহিদা বনাম সক্ষমতা (গত ১৪ দিন)">
        <div className="mb-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
          গড় দৈনিক চাহিদা <b>{bn(avgDemand.toFixed(1))}</b> জার • সর্বোচ্চ <b>{bn(peak)}</b> • দৈনিক সীমা <b>{bn(cap)}</b> • ব্যবহার <b>{bn(util)}%</b>
          {measured && <> • লগ অনুযায়ী মাপা আউটপুট <b>{bn(measured)}</b> লি./ঘণ্টা</>}
          <p className="mt-1 font-semibold">{advice}</p>
        </div>
        <div className="space-y-1.5">
          {demand14.map((x) => (
            <div key={x.d} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 text-slate-600">{fmtDay(x.d)}</span>
              <div className="relative h-4 flex-1 overflow-hidden rounded bg-slate-100">
                <div className={`h-full ${x.jars > cap ? "bg-red-500" : "bg-sky-500"}`} style={{ width: `${cap ? Math.min(100, (x.jars / cap) * 100) : 0}%` }} />
              </div>
              <span className="w-10 text-right font-semibold">{bn(x.jars)}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="এলাকা অনুযায়ী আয়">
          <Table head={["এলাকা", "জার", "আয়"]} empty={byArea.size === 0 ? "তথ্য নেই" : undefined}>
            {[...byArea.entries()].sort((a, b) => b[1].revenue - a[1].revenue).map(([name, v]) => (
              <tr key={name}>
                <td className="td max-w-56 whitespace-normal">{name}</td>
                <td className="td">{bn(v.jars)}</td>
                <td className="td">{taka(v.revenue)}</td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="সেরা গ্রাহক">
          <Table head={["গ্রাহক", "জার", "আয়"]} empty={topCust.length === 0 ? "তথ্য নেই" : undefined}>
            {topCust.map(([id, v]) => (
              <tr key={id}>
                <td className="td">{custMap.get(id)?.institutionName || custMap.get(id)?.name}</td>
                <td className="td">{bn(v.jars)}</td>
                <td className="td">{taka(v.revenue)}</td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="খরচের খাত">
          <Table head={["খাত", "টাকা"]} empty={byCat.length === 0 ? "খরচ এন্ট্রি নেই" : undefined}>
            {byCat.map((c) => (
              <tr key={c.label}>
                <td className="td">{c.label}</td>
                <td className="td">{taka(c.sum)}</td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-xs text-slate-500">খাতের তালিকা: {EXPENSE_CATEGORIES.map((c) => labelOf(EXPENSE_CATEGORIES, c.value)).join(", ")}</p>
        </Card>
      </div>
    </div>
  );
}
