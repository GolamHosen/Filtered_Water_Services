import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { customers, jarLedger, orders, payments, subscriptions } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { AdminObjectionsList } from "@/components/admin-objections-list";
import { CustomerFields } from "@/components/customer-fields";
import { Badge, Card, Field, PageTitle, Select, Stat, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import {
  bn, CUSTOMER_STATUS, CUSTOMER_TYPES, fmtDate, fmtDateTime, FREQUENCIES, labelOf, LEDGER_REASONS, ORDER_STATUS, PAYMENT_METHODS, SLOTS, SURVEY_PRICES,
  taka, toneOf, WATER_SOURCES,
} from "@/lib/constants";
import { fetchCustomerObjections } from "@/lib/objections";
import { customerMoney, jarBalance } from "@/lib/orders";
import { getAreas, getSettings } from "@/lib/settings";
import { addLedgerAction, addPaymentAction, anonymizeCustomer, deleteRow, updateCustomerAction, verifyPayment } from "../../actions";
import { DeleteCustomerButton } from "@/components/delete-customer-button";

export const dynamic = "force-dynamic";

export default async function CustomerProfile({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [c] = await db.select().from(customers).where(eq(customers.id, id));
  if (!c) notFound();

  const [areaList, s, bal, money, ords, ledger, pays, subs, custObjections] = await Promise.all([
    getAreas(),
    getSettings(),
    jarBalance(id),
    customerMoney(id),
    db.select().from(orders).where(eq(orders.customerId, id)).orderBy(desc(orders.deliveryDate), desc(orders.id)).limit(30),
    db.select().from(jarLedger).where(eq(jarLedger.customerId, id)).orderBy(desc(jarLedger.id)).limit(30),
    db.select().from(payments).where(eq(payments.customerId, id)).orderBy(desc(payments.id)).limit(30),
    db.select().from(subscriptions).where(eq(subscriptions.customerId, id)),
    fetchCustomerObjections(id, c.phone, 20),
  ]);
  const area = areaList.find((a) => a.id === c.areaId);
  const mapLink = c.lat && c.lng ? `https://www.google.com/maps?q=${c.lat},${c.lng}` : null;

  return (
    <div className="space-y-5">
      <PageTitle
        title={c.name}
        sub={`${labelOf(CUSTOMER_TYPES, c.type)}${c.institutionName ? ` — ${c.institutionName}` : ""} • ${area?.name ?? "এলাকা নেই"}`}
        action={
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${c.phone}`} className="btn btn-primary">📞 {bn(c.phone)}</a>
            <Link href={`/admin/orders/new?customer=${c.id}`} className="btn btn-ghost">+ অর্ডার</Link>
            <DeleteCustomerButton
              customerId={c.id}
              customerName={c.institutionName || c.name}
              customerPhone={c.phone}
              redirectTo="/admin/customers"
              label="গ্রাহক মুছুন"
              className="btn btn-ghost !border-red-200 !text-red-700 hover:!bg-red-50"
            />
          </div>
        }
      />

      {c.deletionRequestedAt && (
        <Card className="!border-red-200 !bg-red-50">
          <p className="font-semibold text-red-800">🔒 গ্রাহক তথ্য মুছে ফেলার অনুরোধ করেছেন ({fmtDateTime(c.deletionRequestedAt)})</p>
          <p className="text-sm text-red-700">ফোনে পরিচয় নিশ্চিত করে নিচের বোতামে নাম-পরিচয় মুছে ফেলুন। আর্থিক রেকর্ড নাম-পরিচয় ছাড়া থাকবে।</p>
          <form action={anonymizeCustomer.bind(null, id)} className="mt-2">
            <button className="btn btn-danger btn-sm">তথ্য মুছে ফেলুন (অপরিবর্তনীয়)</button>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="অবস্থা" value={<Badge tone={toneOf(CUSTOMER_STATUS, c.status)}>{labelOf(CUSTOMER_STATUS, c.status)}</Badge>} />
        <Stat label="গ্রাহকের কাছে জার" value={bn(bal.out)} tone={bal.out > s.maxJarsOut ? "red" : undefined} sub={`সীমা ${bn(s.maxJarsOut)}`} />
        <Stat label="জমা জামানত" value={taka(bal.deposit)} />
        <Stat label="মোট বিল" value={taka(money.billed)} sub={`পরিশোধ ${taka(money.paid)}`} />
        <Stat label="বকেয়া" value={taka(Math.max(0, money.due))} tone={money.due > 0 ? "red" : "green"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="তথ্য সম্পাদনা">
          <p className="mb-3 text-xs text-slate-500">
            সার্ভে: {c.surveyPrice ? labelOf(SURVEY_PRICES, c.surveyPrice) : "—"} • বর্তমান পানির উৎস: {c.currentSource ? labelOf(WATER_SOURCES, c.currentSource) : "—"} • পছন্দের সময়:{" "}
            {c.deliveryPref ? labelOf(SLOTS, c.deliveryPref) : "—"} • সম্মতি: {c.consentAt ? fmtDateTime(c.consentAt) : "নেই"} • উৎস: {c.source}
            {mapLink && (
              <>
                {" "}• <a href={mapLink} target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">ম্যাপে দেখুন</a>
              </>
            )}
          </p>
          <ActionForm action={updateCustomerAction.bind(null, id)} schemaKey="adminUpdateCustomer" submit="সংরক্ষণ করুন" resetOnOk={false}>
            <CustomerFields c={c} areas={areaList} />
            <Field label="অবস্থা">
              <Select name="status" options={CUSTOMER_STATUS} defaultValue={c.status} />
            </Field>
          </ActionForm>
        </Card>

        <div className="space-y-5">
          <Card title="জার খাতা (জার ও জামানত)">
            <ActionForm action={addLedgerAction.bind(null, id)} schemaKey="ledger" submit="যুক্ত করুন" className="mb-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-4">
                <Select name="reason" options={LEDGER_REASONS} defaultValue="return" />
                <input name="qty" type="number" min={0} placeholder="জার" className="input" />
                <input name="deposit" type="number" placeholder="জামানত ± ৳" className="input" />
                <Select name="dir" options={[{ value: "plus", label: "সমন্বয়: +" }, { value: "minus", label: "সমন্বয়: −" }]} />
              </div>
              <input name="note" placeholder="নোট (যেমন: ভাঙা জার, জামানত ফেরত −২০০)" className="input" />
            </ActionForm>
            <Table head={["তারিখ", "ধরন", "জার", "জামানত", "নোট", ""]} empty={ledger.length === 0 ? "খালি" : undefined}>
              {ledger.map((l) => (
                <tr key={l.id}>
                  <td className="td">{fmtDate(l.date)}</td>
                  <td className="td">{labelOf(LEDGER_REASONS, l.reason)}</td>
                  <td className="td">{l.change > 0 ? `+${bn(l.change)}` : bn(l.change)}</td>
                  <td className="td">{l.depositAmount ? taka(l.depositAmount) : "—"}</td>
                  <td className="td max-w-40 whitespace-normal">{l.note}</td>
                  <td className="td">
                    <form action={deleteRow.bind(null, "jarLedger", l.id)}><button className="text-xs text-red-600 underline">মুছুন</button></form>
                  </td>
                </tr>
              ))}
            </Table>
          </Card>

          <Card title="পেমেন্ট">
            <ActionForm action={addPaymentAction.bind(null, id)} schemaKey="adminPayment" submit="পেমেন্ট যুক্ত করুন" className="mb-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <input name="amount" type="number" min={1} placeholder="টাকা" className="input" required />
                <Select name="method" options={PAYMENT_METHODS} defaultValue="cash" />
                <input name="trxId" placeholder="TrxID (ঐচ্ছিক)" className="input" />
              </div>
            </ActionForm>
            <Table head={["তারিখ", "টাকা", "মাধ্যম", "TrxID", "অবস্থা", ""]} empty={pays.length === 0 ? "খালি" : undefined}>
              {pays.map((p) => (
                <tr key={p.id}>
                  <td className="td">{fmtDate(p.date)}</td>
                  <td className="td">{taka(p.amount)}</td>
                  <td className="td">{labelOf(PAYMENT_METHODS, p.method)}</td>
                  <td className="td">{p.trxId || "—"}</td>
                  <td className="td"><Badge tone={p.status === "verified" ? "green" : "amber"}>{p.status === "verified" ? "যাচাইকৃত" : "যাচাই বাকি"}</Badge></td>
                  <td className="td">
                    {p.status === "pending" && (
                      <div className="flex gap-1">
                        <form action={verifyPayment.bind(null, p.id, true)}><button className="btn btn-primary btn-sm">যাচাই</button></form>
                        <form action={verifyPayment.bind(null, p.id, false)}><button className="btn btn-ghost btn-sm text-red-700">বাতিল</button></form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>
      </div>

      <Card title="অর্ডারের ইতিহাস">
        <Table head={["তারিখ", "সময়", "জার", "বিল", "অবস্থা", "উৎস"]} empty={ords.length === 0 ? "কোনো অর্ডার নেই" : undefined}>
          {ords.map((o) => (
            <tr key={o.id}>
              <td className="td">{fmtDate(o.deliveryDate)}</td>
              <td className="td">{labelOf(SLOTS, o.slot).split(" ")[0]}</td>
              <td className="td">{bn(o.jars)}</td>
              <td className="td">{taka(o.jars * o.unitPrice + o.deliveryCharge)}</td>
              <td className="td"><Badge tone={toneOf(ORDER_STATUS, o.status)}>{labelOf(ORDER_STATUS, o.status)}</Badge></td>
              <td className="td">{o.source}</td>
            </tr>
          ))}
        </Table>
        {subs.length > 0 && (
          <p className="mt-3 text-sm text-slate-600">
            নিয়মিত অর্ডার: {subs.map((x) => `${bn(x.jars)}টি ${labelOf(FREQUENCIES, x.frequency)}${x.active ? "" : " (বন্ধ)"}`).join("; ")}
          </p>
        )}
      </Card>

      <Card
        title={`গ্রাহকের অভিযোগপত্র (${bn(custObjections.length)})`}
        action={<Link href="/admin/objections" className="text-xs font-semibold text-sky-700 underline">সব অভিযোগ →</Link>}
      >
        <AdminObjectionsList
          items={custObjections.map((o) => ({
            ...o,
            customerName: c.name,
            institutionName: c.institutionName,
          }))}
          hideCustomerLink
          empty="এই গ্রাহকের কোনো অভিযোগপত্র নেই।"
        />
      </Card>
    </div>
  );
}
