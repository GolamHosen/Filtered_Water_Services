import { Field, Select } from "@/components/ui";
import { CUSTOMER_TYPES, PAYMENT_METHODS } from "@/lib/constants";
import type { customers } from "@/db/schema";

type C = Partial<typeof customers.$inferSelect>;

export function CustomerFields({ c, areas }: { c?: C; areas: { id: number; name: string }[] }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="নাম">
          <input name="name" className="input" defaultValue={c?.name} required />
        </Field>
        <Field label="গ্রাহকের ধরন">
          <Select name="type" options={CUSTOMER_TYPES} defaultValue={c?.type ?? "family"} />
        </Field>
        <Field label="প্রতিষ্ঠানের নাম (প্রতিষ্ঠান হলে)">
          <input name="institutionName" className="input" defaultValue={c?.institutionName} />
        </Field>
        <Field label="দায়িত্বপ্রাপ্ত ব্যক্তি / বিলের যোগাযোগ">
          <input name="contactPerson" className="input" defaultValue={c?.contactPerson} />
        </Field>
        <Field label="এলাকা">
          <Select name="areaId" options={areas.map((a) => ({ value: a.id, label: a.name }))} allLabel="— বেছে নিন —" defaultValue={c?.areaId} />
        </Field>
        <Field label="পেমেন্ট পদ্ধতি">
          <Select name="paymentMethod" options={PAYMENT_METHODS} defaultValue={c?.paymentMethod ?? "cash"} />
        </Field>
      </div>
      <Field label="বিস্তারিত ঠিকানা ও ল্যান্ডমার্ক">
        <input name="address" className="input" defaultValue={c?.address} />
      </Field>
      <input type="hidden" name="landmark" value={c?.landmark ?? ""} />
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="তলা">
          <input name="floor" type="number" min={0} className="input" defaultValue={c?.floor ?? 1} />
        </Field>
        <label className="flex items-end gap-2 pb-3">
          <input type="checkbox" name="hasLift" defaultChecked={c?.hasLift} className="h-5 w-5" /> লিফট আছে
        </label>
        <Field label="সাপ্তাহিক জার">
          <input name="weeklyJars" type="number" min={0} className="input" defaultValue={c?.weeklyJars ?? 0} />
        </Field>
        <Field label="চুক্তি দাম/জার (খালি = ডিফল্ট)">
          <input name="pricePerJar" type="number" min={1} className="input" defaultValue={c?.pricePerJar ?? ""} />
        </Field>
      </div>
      <Field label="অভ্যন্তরীণ নোট">
        <textarea name="notes" rows={2} className="input" defaultValue={c?.notes} />
      </Field>
    </>
  );
}
