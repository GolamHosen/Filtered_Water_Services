"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { LabTestUploadForm } from "@/components/lab-test-upload-form";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { addExpenseAction, addStockAction, sendCustomSmsAction } from "@/app/admin/(panel)/actions";

export function DashboardQuickPanel({
  today,
  defaultFilledJars,
  defaultTankLitres,
  cloudinaryActive = false,
}: {
  today: string;
  defaultFilledJars?: number;
  defaultTankLitres?: number;
  cloudinaryActive?: boolean;
}) {
  const [tab, setTab] = useState<"stock" | "expense" | "sms" | "report">("stock");

  return (
    <section className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900">দ্রুত এন্ট্রি</h2>
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("stock")}
            className={`rounded-lg px-2.5 py-1.5 transition ${tab === "stock" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600"}`}
          >
            স্টক আপডেট
          </button>
          <button
            type="button"
            onClick={() => setTab("expense")}
            className={`rounded-lg px-2.5 py-1.5 transition ${tab === "expense" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600"}`}
          >
            খরচ যোগ
          </button>
          <button
            type="button"
            onClick={() => setTab("sms")}
            className={`rounded-lg px-2.5 py-1.5 transition ${tab === "sms" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600"}`}
          >
            এসএমএস
          </button>
          <button
            type="button"
            onClick={() => setTab("report")}
            className={`rounded-lg px-2.5 py-1.5 transition ${tab === "report" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600"}`}
          >
            পানির রিপোর্ট
          </button>
        </div>
      </div>

      {tab === "stock" && (
        <ActionForm action={addStockAction} schemaKey="stock" submit="স্টক সংরক্ষণ করুন" resetOnOk={false} className="space-y-3">
          <input type="hidden" name="date" value={today} />
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">ভরা জার (স্টকে)</span>
              <input name="filledJars" type="number" min={0} defaultValue={defaultFilledJars ?? 0} className="input !py-2 text-sm" required />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">ট্যাংক পানি (লিটার)</span>
              <input name="tankLitres" type="number" min={0} defaultValue={defaultTankLitres ?? 0} className="input !py-2 text-sm" required />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input name="supplier" placeholder="সরবরাহকারী (ঐচ্ছিক)" className="input !py-2 text-sm" />
            <input name="note" placeholder="নোট (ঐচ্ছিক)" className="input !py-2 text-sm" />
          </div>
        </ActionForm>
      )}

      {tab === "expense" && (
        <ActionForm action={addExpenseAction} schemaKey="expense" submit="খরচ যুক্ত করুন" className="space-y-3">
          <input type="hidden" name="date" value={today} />
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">খাত</span>
              <select name="category" defaultValue="power" className="input !py-2 text-sm">
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">টাকা (৳)</span>
              <input name="amount" type="number" min={1} placeholder="যেমন: ৫০০" className="input !py-2 text-sm" required />
            </label>
          </div>
          <input name="note" placeholder="বিবরণ / নোট" className="input !py-2 text-sm" />
        </ActionForm>
      )}

      {tab === "sms" && (
        <ActionForm action={sendCustomSmsAction} schemaKey="customSms" submit="এসএমএস পাঠান" className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-700">মোবাইল নম্বর</span>
            <input name="phone" type="tel" placeholder="01XXXXXXXXX" className="input !py-2 text-sm" required />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-700">বার্তা</span>
            <textarea name="message" rows={2} placeholder="বার্তা লিখুন…" maxLength={300} className="input !py-2 text-sm" required />
          </label>
        </ActionForm>
      )}

      {tab === "report" && <LabTestUploadForm today={today} compact cloudinaryActive={cloudinaryActive} />}
    </section>
  );
}
