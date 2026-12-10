import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { jarLedger, productionLog, stockEntries, washLog } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Card, PageTitle, Stat, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { bn, fmtDate, todayDhaka } from "@/lib/constants";
import { getSettings } from "@/lib/settings";
import { addProductionAction, addStockAction, addWashAction, deleteRow } from "../actions";

export const dynamic = "force-dynamic";

const Del = ({ t, id }: { t: "productionLog" | "washLog" | "stockEntries"; id: number }) => (
  <form action={deleteRow.bind(null, t, id)}>
    <button className="text-xs text-red-600 underline">মুছুন</button>
  </form>
);

export default async function ProductionPage() {
  await requireAdmin();
  const s = await getSettings();
  const today = todayDhaka();
  const [prod, wash, stock, [jarsOutRow], [lostRow]] = await Promise.all([
    db.select().from(productionLog).orderBy(desc(productionLog.date), desc(productionLog.id)).limit(30),
    db.select().from(washLog).orderBy(desc(washLog.date), desc(washLog.id)).limit(30),
    db.select().from(stockEntries).orderBy(desc(stockEntries.date), desc(stockEntries.id)).limit(15),
    db.select({ n: sql<number>`coalesce(sum(${jarLedger.change}),0)::int` }).from(jarLedger),
    db
      .select({ n: sql<number>`coalesce(sum(-${jarLedger.change}),0)::int` })
      .from(jarLedger)
      .where(sql`${jarLedger.reason} in ('lost', 'damage')`),
  ]);
  const hours = prod.reduce((a, p) => a + p.machineHours, 0);
  const litres = prod.reduce((a, p) => a + p.litresProduced, 0);
  const measured = hours > 0 && litres > 0 ? Math.round(litres / hours) : null;
  const washed = wash.reduce((a, w) => a + w.jarsWashed, 0);
  const rej = wash.reduce((a, w) => a + w.jarsRejected, 0);
  const latestFilled = stock[0]?.filledJars ?? 0;
  const jarsWithCustomers = jarsOutRow?.n ?? 0;
  const lostOrDamaged = lostRow?.n ?? 0;

  return (
    <div className="space-y-5">
      <PageTitle title="উৎপাদন, স্টক ও জার ধোয়া" sub="মেশিনের আসল আউটপুট মাপুন — লেবেলের সংখ্যা নয়, মাপা সংখ্যাই দৈনিক সীমার ভিত্তি।" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="সেটিংসে আউটপুট" value={`${bn(s.measuredLph)} লি./ঘণ্টা`} />
        <Stat label="লগ থেকে মাপা" value={measured ? `${bn(measured)} লি./ঘণ্টা` : "—"} sub={measured && measured < s.measuredLph ? "সেটিংসের চেয়ে কম!" : "সর্বশেষ ৩০ এন্ট্রি"} tone={measured && measured < s.measuredLph ? "red" : undefined} />
        <Stat label="স্টকে ভরা জার" value={bn(latestFilled)} sub={stock[0] ? fmtDate(stock[0].date) : "এন্ট্রি নেই"} />
        <Stat label="গ্রাহকের কাছে জার" value={bn(jarsWithCustomers)} sub={`মোট চালু ≈ ${bn(latestFilled + jarsWithCustomers)}টি`} />
        <Stat label="ধোয়া জার (৩০ ব্যাচ)" value={bn(washed)} sub={`বাতিল ${bn(rej)} (${washed ? bn(Math.round((rej / washed) * 100)) : bn(0)}%)`} />
        <Stat label="নষ্ট/হারানো জার" value={bn(lostOrDamaged)} tone={lostOrDamaged > 0 ? "red" : undefined} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="উৎপাদন লগ">
          <ActionForm action={addProductionAction} schemaKey="production" submit="যুক্ত করুন" className="mb-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <input type="date" name="date" defaultValue={today} className="input" />
              <input name="machineHours" type="number" step="0.1" min={0} placeholder="মেশিন ঘণ্টা" className="input" required />
              <input name="litres" type="number" min={0} placeholder="উৎপাদিত লিটার (মাপা)" className="input" required />
              <input name="jarsFilled" type="number" min={0} placeholder="ভরা জার" className="input" />
              <input name="jarsRejected" type="number" min={0} placeholder="বাতিল জার" className="input" />
              <input name="note" placeholder="নোট" className="input" />
            </div>
          </ActionForm>
          <Table head={["তারিখ", "ঘণ্টা", "লিটার", "ভরা", "বাতিল", ""]} empty={prod.length === 0 ? "এখনও কিছু নেই" : undefined}>
            {prod.map((p) => (
              <tr key={p.id}>
                <td className="td">{fmtDate(p.date)}</td>
                <td className="td">{bn(p.machineHours)}</td>
                <td className="td">{bn(p.litresProduced)}</td>
                <td className="td">{bn(p.jarsFilled)}</td>
                <td className="td">{bn(p.jarsRejected)}</td>
                <td className="td"><Del t="productionLog" id={p.id} /></td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="জার ধোয়া ও বাতিল লগ">
          <ActionForm action={addWashAction} schemaKey="wash" submit="যুক্ত করুন" className="mb-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <input type="date" name="date" defaultValue={today} className="input" />
              <input name="batch" placeholder="ব্যাচ নং" className="input" />
              <input name="staffName" placeholder="স্টাফের নাম" className="input" />
              <input name="jarsWashed" type="number" min={1} placeholder="ধোয়া জার" className="input" required />
              <input name="jarsRejected" type="number" min={0} placeholder="বাতিল (ফাটা/গন্ধ)" className="input" />
              <input name="note" placeholder="নোট" className="input" />
            </div>
          </ActionForm>
          <Table head={["তারিখ", "ব্যাচ", "ধোয়া", "বাতিল", "স্টাফ", ""]} empty={wash.length === 0 ? "এখনও কিছু নেই" : undefined}>
            {wash.map((w) => (
              <tr key={w.id}>
                <td className="td">{fmtDate(w.date)}</td>
                <td className="td">{w.batch || "—"}</td>
                <td className="td">{bn(w.jarsWashed)}</td>
                <td className="td">{bn(w.jarsRejected)}</td>
                <td className="td">{w.staffName || "—"}</td>
                <td className="td"><Del t="washLog" id={w.id} /></td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      <Card title="স্টক (ভরা জার ও ট্যাংকের পানি)">
        <ActionForm action={addStockAction} schemaKey="stock" submit="স্টক হালনাগাদ করুন" className="mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <input type="date" name="date" defaultValue={today} className="input" />
            <input name="filledJars" type="number" min={0} placeholder="ভরা জার স্টকে" className="input" required />
            <input name="tankLitres" type="number" min={0} placeholder="ট্যাংকে পানি (লি.)" className="input" required />
            <input name="supplier" placeholder="সরবরাহকারী (ঐচ্ছিক)" className="input lg:col-span-2" />
            <input name="note" placeholder="নোট" className="input" />
          </div>
        </ActionForm>
        <Table head={["তারিখ", "ভরা জার", "ট্যাংক (লি.)", "সরবরাহকারী", "নোট", ""]} empty={stock.length === 0 ? "এখনও কিছু নেই" : undefined}>
          {stock.map((x) => (
            <tr key={x.id}>
              <td className="td">{fmtDate(x.date)}</td>
              <td className="td">{bn(x.filledJars)}</td>
              <td className="td">{bn(x.tankLitres)}</td>
              <td className="td">{x.supplier || "নিজস্ব"}</td>
              <td className="td">{x.note || "—"}</td>
              <td className="td"><Del t="stockEntries" id={x.id} /></td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
