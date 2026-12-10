"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { bn, FREQUENCIES, SLOTS } from "@/lib/constants";
import { createSubscriptionAction, notifyPaymentAction, placeOrderAction } from "./actions";
import type { DayChipOption } from "@/lib/orders";

export type DayOption = DayChipOption;

export function OrderForm({
  days,
  jarsOut,
  defaultJars,
  defaultSlot,
}: {
  days: DayOption[];
  jarsOut: number;
  defaultJars: number;
  defaultSlot: string;
}) {
  const [jars, setJars] = useState(defaultJars);
  const [empties, setEmpties] = useState(Math.min(jarsOut, defaultJars));
  const firstOpen = days.find((d) => !d.closed && d.remaining > 0)?.date;

  return (
    <ActionForm action={placeOrderAction} schemaKey="accountOrder" submit="অর্ডার নিশ্চিত করুন" btnClass="btn btn-primary w-full text-lg" resetOnOk={false}>
      <div>
        <span className="mb-1.5 block text-sm font-semibold">ডেলিভারির দিন</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {days.map((d) => (
            <label key={d.date} className="chip !px-2 text-sm">
              <input type="radio" name="date" value={d.date} required defaultChecked={d.date === firstOpen} disabled={d.closed || d.remaining === 0} className="sr-only" />
              <span className="block font-semibold">{d.label}</span>
              <span className="block text-xs text-slate-500">{d.closed ? "সময় শেষ" : d.remaining === 0 ? "পূর্ণ" : "উপলব্ধ"}</span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-semibold">সময়</span>
        <div className="grid gap-2 sm:grid-cols-3">
          {SLOTS.map((s) => (
            <label key={s.value} className="chip">
              <input type="radio" name="slot" value={s.value} defaultChecked={s.value === defaultSlot} required className="sr-only" />
              {s.label}
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">কয়টি জার?</span>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-ghost !px-4" onClick={() => setJars(Math.max(1, jars - 1))}>−</button>
            <input name="jars" type="number" min={1} max={50} value={jars} onChange={(e) => setJars(Math.max(1, Number(e.target.value) || 1))} className="input text-center text-xl font-bold" />
            <button type="button" className="btn btn-ghost !px-4" onClick={() => setJars(Math.min(50, jars + 1))}>+</button>
          </div>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">খালি জার ফেরত দেবেন (আপনার কাছে আছে {bn(jarsOut)}টি)</span>
          <input name="empties" type="number" min={0} max={jarsOut} value={empties} onChange={(e) => setEmpties(Math.max(0, Number(e.target.value) || 0))} className="input" />
        </label>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">নোট (ঐচ্ছিক)</span>
        <input name="notes" className="input" placeholder="যেমন: আসার আগে কল দিন, গেটের কোড…" maxLength={300} />
      </label>
      <div className="rounded-xl bg-sky-50 p-4 text-sm">
        <p className="font-semibold text-sky-900">
          নির্বাচিত পরিমাণ: {bn(jars)}টি ২০ লিটার জার
        </p>
      </div>
    </ActionForm>
  );
}

export function PaymentForm({ bkash, nagad }: { bkash: string; nagad: string }) {
  return (
    <ActionForm action={notifyPaymentAction} schemaKey="paymentNotify" submit="পেমেন্ট জানান" className="space-y-3">
      <p className="text-sm text-slate-600">
        {bkash && <>বিকাশ: <b>{bn(bkash)}</b>{" "}</>}
        {nagad && <>নগদ: <b>{bn(nagad)}</b></>}
        {!bkash && !nagad && "বিকাশ/নগদ নম্বর এখনও যুক্ত হয়নি — ক্যাশে ডেলিভারির সময় দিন।"}
      </p>
      {(bkash || nagad) && (
        <div className="grid gap-3 sm:grid-cols-3">
          <select name="method" className="input" defaultValue="bkash" required>
            <option value="bkash">বিকাশ</option>
            <option value="nagad">নগদ</option>
          </select>
          <input name="amount" type="number" min={1} max={100000} className="input" placeholder="টাকা" required />
          <input name="trxId" className="input" placeholder="TrxID (যেমন 9AB12CD3)" minLength={6} maxLength={40} required />
        </div>
      )}
    </ActionForm>
  );
}

export function SubscriptionForm({ tomorrow, defaultSlot }: { tomorrow: string; defaultSlot: string }) {
  return (
    <ActionForm action={createSubscriptionAction} schemaKey="subscriptionCreate" submit="নিয়মিত অর্ডার চালু করুন" className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <input name="jars" type="number" min={1} max={30} defaultValue={2} className="input" aria-label="জার" required />
        <select name="frequency" className="input" defaultValue="weekly" aria-label="ফ্রিকোয়েন্সি">
          {FREQUENCIES.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
        <select name="slot" className="input" defaultValue={defaultSlot} aria-label="সময়">
          {SLOTS.map((s) => (
            <option key={s.value} value={s.value}>{s.short}</option>
          ))}
        </select>
        <input name="startDate" type="date" min={tomorrow} defaultValue={tomorrow} className="input" required aria-label="শুরুর তারিখ" />
      </div>
    </ActionForm>
  );
}
