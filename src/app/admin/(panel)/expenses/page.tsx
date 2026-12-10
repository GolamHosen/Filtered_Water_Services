import { and, desc, eq, gte, lt, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { expenses } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Card, PageTitle, Select, Stat, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { EXPENSE_CATEGORIES, fmtDate, labelOf, taka, todayDhaka } from "@/lib/constants";
import { addExpenseAction, deleteRow } from "../actions";

export const dynamic = "force-dynamic";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayDhaka();
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const category = EXPENSE_CATEGORIES.some((c) => c.value === sp.category) ? sp.category : undefined;

  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const end = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;

  const conds: SQL[] = [gte(expenses.date, start), lt(expenses.date, end)];
  if (category) conds.push(eq(expenses.category, category));

  const [monthAll, filteredRows] = await Promise.all([
    db.select().from(expenses).where(and(gte(expenses.date, start), lt(expenses.date, end))),
    db.select().from(expenses).where(and(...conds)).orderBy(desc(expenses.date), desc(expenses.id)).limit(300),
  ]);

  const byCat = EXPENSE_CATEGORIES.map((c) => ({
    ...c,
    sum: monthAll.filter((r) => r.category === c.value).reduce((a, r) => a + r.amount, 0),
  }))
    .filter((c) => c.sum > 0)
    .sort((a, b) => b.sum - a.sum);

  return (
    <div className="space-y-5">
      <PageTitle
        title="খরচ"
        sub="প্রতিটি খরচ এন্ট্রি করলে রিপোর্ট ও ড্যাশবোর্ডে স্বয়ংক্রিয়ভাবে প্রতি জারের খরচ ও নিট লাভ দেখা যাবে।"
        action={
          <a href={`/api/admin/export/expenses?month=${month}`} download className="btn btn-ghost btn-sm">
            ⬇ CSV ({month})
          </a>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={`${month} মাসের মোট খরচ`} value={taka(monthAll.reduce((a, r) => a + r.amount, 0))} />
        {byCat.slice(0, 3).map((c) => (
          <Stat key={c.value} label={c.label} value={taka(c.sum)} />
        ))}
      </div>
      <Card title="নতুন খরচ">
        <ActionForm action={addExpenseAction} schemaKey="expense" submit="খরচ যুক্ত করুন">
          <div className="grid gap-3 sm:grid-cols-4">
            <input type="date" name="date" defaultValue={today} className="input" />
            <Select name="category" options={EXPENSE_CATEGORIES} defaultValue="power" />
            <input name="amount" type="number" min={1} placeholder="টাকা" className="input" required />
            <input name="note" placeholder="নোট" className="input" />
          </div>
        </ActionForm>
      </Card>
      <Card title={`খরচের তালিকা (${month})`}>
        <form className="mb-3 flex flex-wrap items-end gap-2">
          <input type="month" name="month" defaultValue={month} className="input !w-auto" />
          <Select name="category" options={EXPENSE_CATEGORIES} allLabel="সব খাত" defaultValue={category} className="!w-auto" />
          <button className="btn btn-ghost">দেখুন</button>
        </form>
        <Table head={["তারিখ", "খাত", "টাকা", "নোট", ""]} empty={filteredRows.length === 0 ? "এই মাসে কোনো খরচ নেই" : undefined}>
          {filteredRows.map((r) => (
            <tr key={r.id}>
              <td className="td">{fmtDate(r.date)}</td>
              <td className="td">{labelOf(EXPENSE_CATEGORIES, r.category)}</td>
              <td className="td font-semibold">{taka(r.amount)}</td>
              <td className="td">{r.note}</td>
              <td className="td">
                <form action={deleteRow.bind(null, "expenses", r.id)}>
                  <button className="text-xs text-red-600 underline">মুছুন</button>
                </form>
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
