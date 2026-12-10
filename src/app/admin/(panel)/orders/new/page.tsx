import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Card, Field, PageTitle, Select } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { fmtDate, SLOTS, todayDhaka } from "@/lib/constants";
import { capacityInfo } from "@/lib/orders";
import { staffOrderAction } from "../../actions";
import { CapacityBar } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayDhaka();
  const list = await db.select({ id: customers.id, name: customers.name, phone: customers.phone }).from(customers).orderBy(customers.name).limit(1000);
  const pre = sp.customer ? await db.select({ phone: customers.phone, name: customers.name }).from(customers).where(eq(customers.id, Number(sp.customer) || 0)) : [];
  const cap = await capacityInfo(date);

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="ফোন / স্টাফের পক্ষে অর্ডার" sub="ফোন বা এসএমএসে পাওয়া অর্ডার এখানে এন্ট্রি করুন। গ্রাহক না থাকলে আগে নতুন গ্রাহক যুক্ত করুন।" />
      <Card className="mb-4">
        <CapacityBar booked={cap.booked} cap={cap.cap} label={`নির্বাচিত দিনের (${fmtDate(date)}) ক্যাপাসিটি`} />
      </Card>
      <Card>
        <ActionForm action={staffOrderAction} schemaKey="staffOrder" submit="অর্ডার সংরক্ষণ করুন" resetOnOk={false}>
          <Field label="গ্রাহক (নাম বা মোবাইল লিখে বেছে নিন)">
            <input name="customer" list="customers" className="input" required defaultValue={pre[0] ? `${pre[0].name} — ${pre[0].phone}` : ""} autoComplete="off" />
            <datalist id="customers">
              {list
                .filter((c) => !c.phone.startsWith("deleted-"))
                .map((c) => (
                  <option key={c.id} value={`${c.name} — ${c.phone}`} />
                ))}
            </datalist>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ডেলিভারির তারিখ">
              <input type="date" name="date" defaultValue={date} min={todayDhaka()} className="input" required />
            </Field>
            <Field label="সময়">
              <Select name="slot" options={SLOTS.map((s) => ({ value: s.value, label: s.label }))} defaultValue="morning" />
            </Field>
            <Field label="জার সংখ্যা">
              <input name="jars" type="number" min={1} max={50} defaultValue={2} className="input" required />
            </Field>
            <Field label="খালি জার ফেরত">
              <input name="empties" type="number" min={0} defaultValue={0} className="input" />
            </Field>
          </div>
          <Field label="অর্ডারের মাধ্যম">
            <Select name="source" options={[{ value: "phone", label: "ফোন কল" }, { value: "staff", label: "সরাসরি / এসএমএস" }]} defaultValue="phone" />
          </Field>
          <Field label="নোট">
            <input name="notes" className="input" placeholder="আসার আগে কল দিন…" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="force" className="h-4 w-4" /> ক্যাপাসিটি/জার সীমা অতিক্রম করলেও অর্ডার নিন (সতর্কতা উপেক্ষা)
          </label>
        </ActionForm>
      </Card>
    </div>
  );
}
