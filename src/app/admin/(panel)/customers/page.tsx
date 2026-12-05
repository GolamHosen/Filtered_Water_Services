import Link from "next/link";
import { and, eq, ilike, isNotNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers } from "@/db/schema";
import { Badge, Card, PageTitle, Select, Table } from "@/components/ui";
import { DeleteCustomerButton } from "@/components/delete-customer-button";
import { requireAdmin } from "@/lib/auth";
import { bn, CUSTOMER_STATUS, CUSTOMER_TYPES, labelOf, SURVEY_PRICES, taka, toneOf } from "@/lib/constants";
import { allBalances } from "@/lib/orders";
import { getAreas } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const conds: SQL[] = [];
  const q = sp.q?.trim();
  if (q) conds.push(or(ilike(customers.name, `%${q}%`), ilike(customers.phone, `%${q}%`), ilike(customers.institutionName, `%${q}%`), ilike(customers.address, `%${q}%`))!);
  if (sp.area) conds.push(eq(customers.areaId, Number(sp.area) || 0));
  if (sp.type) conds.push(eq(customers.type, sp.type));
  if (sp.price) conds.push(eq(customers.surveyPrice, sp.price));
  if (sp.status) conds.push(eq(customers.status, sp.status));
  if (sp.filter === "deletion") conds.push(isNotNull(customers.deletionRequestedAt));

  const [rows, areaList, bal] = await Promise.all([
    db
      .select({ c: customers, area: areas.name })
      .from(customers)
      .leftJoin(areas, eq(customers.areaId, areas.id))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(customers.createdAt)
      .limit(500),
    getAreas(),
    allBalances(),
  ]);

  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="space-y-4">
      <PageTitle
        title={`গ্রাহক (${bn(rows.length)})`}
        action={
          <div className="flex gap-2">
            <a href={`/api/admin/export/customers?${qs}`} download className="btn btn-ghost">⬇ CSV</a>
            <Link href="/admin/customers/new" className="btn btn-primary">+ নতুন গ্রাহক</Link>
          </div>
        }
      />
      {sp.filter === "deletion" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-medium">🔒 শুধু তথ্য মুছে ফেলার অনুরোধ করা গ্রাহকদের তালিকা দেখানো হচ্ছে।</p>
          <Link href="/admin/customers" className="btn btn-ghost btn-sm !border-red-200 !bg-white">সব গ্রাহক দেখুন</Link>
        </div>
      )}
      <Card>
        <form className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <input name="q" defaultValue={q} placeholder="নাম / মোবাইল / ঠিকানা…" className="input lg:col-span-2" />
          <Select name="area" options={areaList.map((a) => ({ value: a.id, label: a.name }))} allLabel="সব এলাকা" defaultValue={sp.area} />
          <Select name="type" options={CUSTOMER_TYPES} allLabel="সব ধরন" defaultValue={sp.type} />
          <Select name="price" options={SURVEY_PRICES.map((p) => ({ value: p.value, label: `সার্ভে: ${p.label}` }))} allLabel="সার্ভে দাম" defaultValue={sp.price} />
          <Select name="status" options={CUSTOMER_STATUS} allLabel="সব অবস্থা" defaultValue={sp.status} />
          <button className="btn btn-primary sm:col-span-3 lg:col-span-6">ফিল্টার করুন</button>
        </form>
      </Card>
      <Table head={["নাম", "মোবাইল", "ধরন", "এলাকা", "সাপ্তাহিক জার", "সার্ভে দাম", "অবস্থা", "জার আছে", "বকেয়া", "মুছুন"]} empty={rows.length === 0 ? "কোনো গ্রাহক পাওয়া যায়নি।" : undefined}>
        {rows.map(({ c, area }) => {
          const b = bal.get(c.id);
          const due = b ? b.billed - b.paid : 0;
          return (
            <tr key={c.id}>
              <td className="td">
                <Link href={`/admin/customers/${c.id}`} className="font-semibold text-sky-800 underline">{c.name}</Link>
                {c.institutionName && <p className="text-xs text-slate-500">{c.institutionName}</p>}
                {c.deletionRequestedAt && <Badge tone="red">মুছে ফেলার অনুরোধ</Badge>}
              </td>
              <td className="td"><a href={`tel:${c.phone}`} className="text-sky-700">{bn(c.phone)}</a></td>
              <td className="td">{labelOf(CUSTOMER_TYPES, c.type)}</td>
              <td className="td max-w-44 whitespace-normal">{area ?? "—"}</td>
              <td className="td">{bn(c.weeklyJars)}</td>
              <td className="td">{c.surveyPrice ? labelOf(SURVEY_PRICES, c.surveyPrice) : "—"}</td>
              <td className="td"><Badge tone={toneOf(CUSTOMER_STATUS, c.status)}>{labelOf(CUSTOMER_STATUS, c.status)}</Badge></td>
              <td className="td">{bn(b?.jarsOut ?? 0)}</td>
              <td className={`td ${due > 0 ? "font-semibold text-red-600" : ""}`}>{due > 0 ? taka(due) : "—"}</td>
              <td className="td">
                <DeleteCustomerButton
                  customerId={c.id}
                  customerName={c.institutionName || c.name}
                  customerPhone={c.phone}
                />
              </td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
