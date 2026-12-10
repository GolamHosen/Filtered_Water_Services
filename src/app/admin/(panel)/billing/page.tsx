import Link from "next/link";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { customers, orders, payments } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageTitle, Select, Stat, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { bn, fmtDate, labelOf, PAYMENT_METHODS, taka, todayDhaka } from "@/lib/constants";
import { allBalances } from "@/lib/orders";
import { quickPaymentAction, sendAllRemindersAction, sendReminderAction, verifyPayment } from "../actions";

export const dynamic = "force-dynamic";

export default async function BillingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayDhaka();
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const end = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;

  const [bal, list, pending, monthOrders] = await Promise.all([
    allBalances(),
    db.select().from(customers).orderBy(customers.name),
    db
      .select({ p: payments, name: customers.name, phone: customers.phone, customerId: customers.id })
      .from(payments)
      .innerJoin(customers, eq(payments.customerId, customers.id))
      .where(eq(payments.status, "pending"))
      .orderBy(desc(payments.id)),
    db
      .select()
      .from(orders)
      .where(and(eq(orders.status, "delivered"), gte(orders.deliveryDate, start), lt(orders.deliveryDate, end))),
  ]);

  const dues = list
    .map((c) => ({ c, b: bal.get(c.id) }))
    .filter((x) => x.b && x.b.billed - x.b.paid > 0)
    .sort((a, b) => b.b!.billed - b.b!.paid - (a.b!.billed - a.b!.paid));
  const totalDue = dues.reduce((a, x) => a + (x.b!.billed - x.b!.paid), 0);

  // monthly statement per customer
  const stmt = new Map<number, { jars: number; amount: number }>();
  for (const o of monthOrders) {
    const v = stmt.get(o.customerId) ?? { jars: 0, amount: 0 };
    v.jars += o.jars;
    v.amount += o.jars * o.unitPrice + o.deliveryCharge;
    stmt.set(o.customerId, v);
  }
  const stmtRows = list.filter((c) => stmt.has(c.id)).sort((a, b) => stmt.get(b.id)!.amount - stmt.get(a.id)!.amount);

  return (
    <div className="space-y-5">
      <PageTitle
        title="বিল ও বকেয়া"
        action={
          <a href="/api/admin/export/billing" download className="btn btn-ghost btn-sm">
            ⬇ বকেয়া CSV
          </a>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="মোট বকেয়া" value={taka(totalDue)} tone={totalDue > 0 ? "red" : "green"} />
        <Stat label="বকেয়াদার গ্রাহক" value={bn(dues.length)} />
        <Stat label="যাচাই বাকি পেমেন্ট" value={bn(pending.length)} tone={pending.length ? "amber" : undefined} />
        <Stat label={`${month} মাসের বিল`} value={taka([...stmt.values()].reduce((a, v) => a + v.amount, 0))} />
      </div>

      <Card title="দ্রুত পেমেন্ট এন্ট্রি">
        <ActionForm action={quickPaymentAction} schemaKey="quickPayment" submit="পেমেন্ট সংরক্ষণ করুন">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input name="customer" list="billing-customers" placeholder="গ্রাহকের নাম বা মোবাইল…" className="input lg:col-span-2" required autoComplete="off" />
            <datalist id="billing-customers">
              {list
                .filter((c) => !c.phone.startsWith("deleted-"))
                .map((c) => (
                  <option key={c.id} value={`${c.name} — ${c.phone}`} />
                ))}
            </datalist>
            <input name="amount" type="number" min={1} placeholder="টাকা (৳)" className="input" required />
            <Select name="method" options={PAYMENT_METHODS} defaultValue="cash" />
            <input name="trxId" placeholder="TrxID (ঐচ্ছিক)" className="input" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input type="date" name="date" defaultValue={today} className="input" />
            <input name="note" placeholder="নোট (যেমন: মাসিক বিল পরিশোধ)" className="input sm:col-span-2" />
          </div>
        </ActionForm>
      </Card>

      {pending.length > 0 && (
        <Card title="গ্রাহকের জানানো পেমেন্ট — যাচাই করুন">
          <Table head={["গ্রাহক", "টাকা", "মাধ্যম", "TrxID", "তারিখ", ""]}>
            {pending.map(({ p, name, customerId }) => (
              <tr key={p.id}>
                <td className="td">
                  <Link href={`/admin/customers/${customerId}`} className="font-semibold text-sky-800 underline">
                    {name}
                  </Link>
                </td>
                <td className="td font-bold">{taka(p.amount)}</td>
                <td className="td">{labelOf(PAYMENT_METHODS, p.method)}</td>
                <td className="td font-mono">{p.trxId}</td>
                <td className="td">{fmtDate(p.date)}</td>
                <td className="td">
                  <div className="flex gap-1">
                    <form action={verifyPayment.bind(null, p.id, true)}><button className="btn btn-primary btn-sm">যাচাই হয়েছে</button></form>
                    <form action={verifyPayment.bind(null, p.id, false)}><button className="btn btn-ghost btn-sm text-red-700">ভুল</button></form>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-xs text-slate-500">বিকাশ/নগদ অ্যাপে TrxID ও টাকা মিলিয়ে তবেই যাচাই করুন।</p>
        </Card>
      )}

      <Card
        title="বকেয়া তালিকা"
        action={
          dues.length > 0 && (
            <form action={sendAllRemindersAction.bind(null, 1)}>
              <button className="btn btn-ghost btn-sm">সবাইকে এসএমএস রিমাইন্ডার</button>
            </form>
          )
        }
      >
        <Table head={["গ্রাহক", "মোবাইল", "মোট বিল", "পরিশোধিত", "বকেয়া", ""]} empty={dues.length === 0 ? "কোনো বকেয়া নেই 🎉" : undefined}>
          {dues.map(({ c, b }) => (
            <tr key={c.id}>
              <td className="td"><Link className="font-semibold text-sky-800 underline" href={`/admin/customers/${c.id}`}>{c.name}</Link></td>
              <td className="td"><a href={`tel:${c.phone}`}>{bn(c.phone)}</a></td>
              <td className="td">{taka(b!.billed)}</td>
              <td className="td">{taka(b!.paid)}</td>
              <td className="td font-bold text-red-600">{taka(b!.billed - b!.paid)}</td>
              <td className="td">
                <form action={sendReminderAction.bind(null, c.id)}><button className="btn btn-ghost btn-sm">এসএমএস</button></form>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="মাসিক বিল বিবরণী">
        <form className="mb-3 flex items-end gap-2">
          <input type="month" name="month" defaultValue={month} className="input !w-auto" />
          <button className="btn btn-ghost">দেখুন</button>
        </form>
        <Table head={["গ্রাহক", "জার", "মাসের বিল", "মোট বকেয়া"]} empty={stmtRows.length === 0 ? "এই মাসে ডেলিভারি নেই" : undefined}>
          {stmtRows.map((c) => (
            <tr key={c.id}>
              <td className="td">
                <Link href={`/admin/customers/${c.id}`} className="font-semibold text-sky-800 underline">{c.name}</Link>
                {c.type !== "family" && <span className="ml-1.5"><Badge>{c.institutionName || c.type}</Badge></span>}
              </td>
              <td className="td">{bn(stmt.get(c.id)!.jars)}</td>
              <td className="td">{taka(stmt.get(c.id)!.amount)}</td>
              <td className="td">{taka(Math.max(0, (bal.get(c.id)?.billed ?? 0) - (bal.get(c.id)?.paid ?? 0)))}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
