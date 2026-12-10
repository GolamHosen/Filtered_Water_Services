import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customers, subscriptions } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageTitle, Select, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { addDays, bn, fmtDate, FREQUENCIES, labelOf, SLOTS, todayDhaka } from "@/lib/constants";
import { createSubscriptionStaff, generateOrdersAction, pauseSubscriptionStaff, toggleSubscription } from "../actions";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage() {
  await requireAdmin();
  const today = todayDhaka();
  const rows = await db
    .select({ s: subscriptions, name: customers.name, phone: customers.phone })
    .from(subscriptions)
    .innerJoin(customers, eq(subscriptions.customerId, customers.id))
    .orderBy(subscriptions.nextDate);

  return (
    <div className="space-y-5">
      <PageTitle title="নিয়মিত অর্ডার (সাবস্ক্রিপশন)" sub="সক্রিয় সাবস্ক্রিপশন থেকে স্বয়ংক্রিয়ভাবে অর্ডার তৈরি করুন। প্রতিদিন সকালে একবার চালান।" />
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="অর্ডার তৈরি করুন">
          <ActionForm action={generateOrdersAction} schemaKey="generateOrders" submit="অর্ডার তৈরি করুন" resetOnOk={false}>
            <label className="block text-sm font-semibold">
              আজ থেকে কত দিন পর্যন্ত?
              <select name="days" className="input mt-1" defaultValue="1">
                <option value="0">শুধু আজ</option>
                <option value="1">আগামীকাল পর্যন্ত</option>
                <option value="3">৩ দিন</option>
                <option value="7">৭ দিন</option>
              </select>
            </label>
          </ActionForm>
        </Card>
        <Card title="নতুন সাবস্ক্রিপশন (গ্রাহকের পক্ষে)">
          <ActionForm action={createSubscriptionStaff} schemaKey="staffSubscription" submit="যুক্ত করুন">
            <div className="grid gap-3 sm:grid-cols-2">
              <input name="customer" placeholder="গ্রাহকের মোবাইল" className="input" required />
              <input name="jars" type="number" min={1} defaultValue={2} className="input" required />
              <Select name="frequency" options={FREQUENCIES} defaultValue="weekly" />
              <Select name="slot" options={SLOTS.map((s) => ({ value: s.value, label: s.short }))} defaultValue="morning" />
              <input name="startDate" type="date" defaultValue={addDays(today, 1)} className="input sm:col-span-2" required />
            </div>
          </ActionForm>
        </Card>
      </div>
      <Table head={["গ্রাহক", "জার", "কত দিন পর পর", "সময়", "পরবর্তী তারিখ", "অবস্থা", "অ্যাকশন"]} empty={rows.length === 0 ? "কোনো সাবস্ক্রিপশন নেই।" : undefined}>
        {rows.map(({ s, name, phone }) => (
          <tr key={s.id}>
            <td className="td">{name}<p className="text-xs text-slate-500">{bn(phone)}</p></td>
            <td className="td">{bn(s.jars)}</td>
            <td className="td">{labelOf(FREQUENCIES, s.frequency)}</td>
            <td className="td">{labelOf(SLOTS, s.slot).split(" ")[0]}</td>
            <td className="td">{fmtDate(s.nextDate)}</td>
            <td className="td">
              {!s.active ? <Badge tone="red">বন্ধ</Badge> : s.pausedUntil && s.pausedUntil >= today ? <Badge tone="amber">{fmtDate(s.pausedUntil)} পর্যন্ত বিরতি</Badge> : <Badge tone="green">সক্রিয়</Badge>}
            </td>
            <td className="td">
              <div className="flex flex-wrap items-center gap-1.5">
                <form action={toggleSubscription.bind(null, s.id, !s.active)}>
                  <button className="btn btn-ghost btn-sm">{s.active ? "বন্ধ" : "চালু"}</button>
                </form>
                <form action={pauseSubscriptionStaff.bind(null, s.id)} className="flex gap-1">
                  <input type="date" name="until" className="input !w-auto !px-2 !py-1 text-xs" defaultValue={s.pausedUntil ?? ""} />
                  <button className="btn btn-ghost btn-sm">বিরতি</button>
                </form>
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
