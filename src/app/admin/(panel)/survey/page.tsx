import { db } from "@/db";
import { areas, customers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Card, PageTitle, Stat, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { bn, CUSTOMER_TYPES, labelOf, SLOTS, SURVEY_PRICES, taka, WATER_SOURCES } from "@/lib/constants";
import { dailyCap, getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="h-2.5 w-32 overflow-hidden rounded-full bg-slate-200">
      <div className="h-full rounded-full bg-sky-500" style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </div>
  );
}

export default async function SurveyPage() {
  await requireAdmin();
  const s = await getSettings();
  const rows = await db.select({ c: customers, area: areas.name }).from(customers).leftJoin(areas, eq(customers.areaId, areas.id));
  const answered = rows.filter((r) => r.c.surveyPrice);
  const total = answered.length;

  const byPrice = SURVEY_PRICES.map((p) => {
    const list = answered.filter((r) => r.c.surveyPrice === p.value);
    return { ...p, n: list.length, jars: list.reduce((a, r) => a + r.c.weeklyJars, 0) };
  });
  const maxN = Math.max(1, ...byPrice.map((p) => p.n));

  // Assumption: someone who picked a higher price would also buy at a lower one.
  const levels = [30, 35, 40].map((price) => {
    const buyers = answered.filter((r) => r.c.surveyPrice !== "no" && Number(r.c.surveyPrice) >= price);
    const jars = buyers.reduce((a, r) => a + r.c.weeklyJars, 0);
    return { price, buyers: buyers.length, jars, perDay: jars / 7, revenueWeek: jars * price };
  });
  const cap = dailyCap(s);

  const typeStats = CUSTOMER_TYPES.map((t) => {
    const list = rows.filter((r) => r.c.type === t.value);
    const sum = list.reduce((a, r) => a + r.c.weeklyJars, 0);
    return { label: t.label, n: list.length, sum, avg: list.length ? sum / list.length : 0 };
  }).filter((t) => t.n > 0);

  const areaMap = new Map<string, { n: number; jars: number }>();
  for (const r of rows) {
    const k = r.area ?? "এলাকা নেই";
    const v = areaMap.get(k) ?? { n: 0, jars: 0 };
    v.n++;
    v.jars += r.c.weeklyJars;
    areaMap.set(k, v);
  }
  const areaStats = [...areaMap.entries()].sort((a, b) => b[1].jars - a[1].jars);

  const countBy = (key: "currentSource" | "deliveryPref", list: readonly { value: string; label: string }[]) =>
    list.map((o) => ({ label: o.label, n: rows.filter((r) => r.c[key] === o.value).length }));

  return (
    <div className="space-y-5">
      <PageTitle title="সার্ভে ফলাফল (স্টেজ ০)" sub="আপনার গাইডের প্রথম সিদ্ধান্ত: নিয়মিত কত মানুষ নির্দিষ্ট দামে কিনবে? ১০০+ উত্তর পেলে সিদ্ধান্ত নিন।" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="মোট নিবন্ধন" value={bn(rows.length)} />
        <Stat label="দামের উত্তর এসেছে" value={bn(total)} sub={total >= 100 ? "লক্ষ্যমাত্রা পূর্ণ ✓" : `লক্ষ্য ১০০ — বাকি ${bn(100 - total)}`} tone={total >= 100 ? "green" : "amber"} />
        <Stat label="সাপ্তাহিক মোট চাহিদা" value={`${bn(rows.reduce((a, r) => a + r.c.weeklyJars, 0))}টি`} />
        <Stat label="দৈনিক জার সীমা" value={`${bn(cap)}টি`} />
      </div>

      <Card title="কোন দামে কিনবেন?">
        <Table head={["উত্তর", "জন", "%", "", "সাপ্তাহিক জার"]}>
          {byPrice.map((p) => (
            <tr key={p.value}>
              <td className="td font-semibold">{p.label}</td>
              <td className="td">{bn(p.n)}</td>
              <td className="td">{bn(pct(p.n, total))}%</td>
              <td className="td"><Bar value={p.n} max={maxN} /></td>
              <td className="td">{bn(p.jars)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="দাম অনুযায়ী সম্ভাব্য চাহিদা ও আয়">
        <p className="mb-3 text-xs text-slate-500">ধরে নেওয়া হয়েছে: যিনি উচ্চতর দাম বেছেছেন তিনি কম দামেও কিনবেন। এটি অনুমান — বাস্তব অর্ডার ভিন্ন হতে পারে।</p>
        <Table head={["দাম", "সম্ভাব্য গ্রাহক", "সাপ্তাহিক জার", "দৈনিক গড় জার", "সাপ্তাহিক আয়", "মেশিন সীমার %"]}>
          {levels.map((l) => (
            <tr key={l.price}>
              <td className="td font-semibold">{taka(l.price)}</td>
              <td className="td">{bn(l.buyers)}</td>
              <td className="td">{bn(l.jars)}</td>
              <td className="td">{bn(l.perDay.toFixed(1))}</td>
              <td className="td">{taka(l.revenueWeek)}</td>
              <td className="td">{bn(pct(l.perDay, cap))}%</td>
            </tr>
          ))}
        </Table>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title="গ্রাহকের ধরন অনুযায়ী (গড় জার/সপ্তাহ)">
          <Table head={["ধরন", "সংখ্যা", "মোট জার", "গড়"]} empty={typeStats.length === 0 ? "তথ্য নেই" : undefined}>
            {typeStats.map((t) => (
              <tr key={t.label}>
                <td className="td">{t.label}</td>
                <td className="td">{bn(t.n)}</td>
                <td className="td">{bn(t.sum)}</td>
                <td className="td">{bn(t.avg.toFixed(1))}</td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="এলাকা অনুযায়ী (কোথায় চাহিদা জমাট)">
          <Table head={["এলাকা", "গ্রাহক", "সাপ্তাহিক জার"]} empty={areaStats.length === 0 ? "তথ্য নেই" : undefined}>
            {areaStats.map(([name, v]) => (
              <tr key={name}>
                <td className="td max-w-52 whitespace-normal">{name}</td>
                <td className="td">{bn(v.n)}</td>
                <td className="td">{bn(v.jars)}</td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="বর্তমানে পানির উৎস">
          <ul className="space-y-1 text-sm">
            {countBy("currentSource", WATER_SOURCES).map((x) => (
              <li key={x.label}>{x.label}: <b>{bn(x.n)}</b></li>
            ))}
          </ul>
        </Card>
        <Card title="ডেলিভারির পছন্দের সময়">
          <ul className="space-y-1 text-sm">
            {countBy("deliveryPref", SLOTS).map((x) => (
              <li key={x.label}>{labelOf(SLOTS, SLOTS.find((s) => s.label === x.label)?.value)}: <b>{bn(x.n)}</b></li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
