"use client";

import { ActionForm } from "@/components/action-form";
import { bn, OBJECTION_CATEGORIES } from "@/lib/constants";
import { submitObjectionAction } from "@/app/(public)/objection/actions";

type Props = {
  customer?: {
    name: string;
    phone: string;
  } | null;
};

/** Formal customer objection letter form used on /objection and /account. */
export function ObjectionForm({ customer }: Props) {
  return (
    <ActionForm
      action={submitObjectionAction}
      schemaKey={customer ? "loggedObjection" : "publicObjection"}
      submit="অভিযোগপত্র পাঠান"
      btnClass="btn btn-primary w-full sm:w-auto"
    >
      {customer ? (
        <div className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-sm text-sky-900">
          প্রেরক: <b>{customer.name}</b> ({bn(customer.phone)})
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-800">আপনার নাম</span>
            <input name="name" className="input" placeholder="পূর্ণ নাম লিখুন" required minLength={2} maxLength={100} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-800">মোবাইল নম্বর</span>
            <input
              name="phone"
              type="tel"
              inputMode="numeric"
              className="input"
              placeholder="01XXXXXXXXX"
              required
            />
          </label>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-slate-800">অভিযোগের ধরন</span>
          <select name="category" defaultValue="delivery" className="input" required>
            {OBJECTION_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-slate-800">বিষয়</span>
          <input
            name="subject"
            className="input"
            placeholder="যেমন: ডেলিভারি দেরি হয়েছে / জারের সিল সমস্যা"
            required
            minLength={3}
            maxLength={150}
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-slate-800">বিস্তারিত অভিযোগপত্র</span>
        <textarea
          name="message"
          rows={5}
          className="input resize-y"
          placeholder="কবে, কী সমস্যা হয়েছে বা কোন সেবায় অসন্তুষ্ট হয়েছেন তা বিস্তারিত লিখুন…"
          required
          minLength={10}
          maxLength={2000}
        />
      </label>
    </ActionForm>
  );
}

