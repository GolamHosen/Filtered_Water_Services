"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DeleteCustomerButton } from "@/components/delete-customer-button";
import { Badge } from "@/components/ui";
import { bn, CUSTOMER_STATUS, labelOf, taka, toneOf } from "@/lib/constants";

export type DashboardCustomerRow = {
  id: number;
  name: string;
  institutionName: string;
  phone: string;
  areaName: string;
  status: string;
  jarsOut: number;
  due: number;
};

/** Searchable customer list on the main admin dashboard with one-click delete confirmation. */
export function DashboardCustomersCard({ customers }: { customers: DashboardCustomerRow[] }) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.institutionName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.areaName.toLowerCase().includes(q),
    );
  }, [customers, query]);

  const visible = showAll || query.trim() ? filtered : filtered.slice(0, 10);

  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            গ্রাহক তালিকা ও ব্যবস্থাপনা ({bn(customers.length)})
          </h2>
          <p className="text-xs text-slate-500">
            যেকোনো গ্রাহক খুঁজে দেখুন বা ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/customers/new" className="btn btn-primary btn-sm">
            + নতুন গ্রাহক
          </Link>
          <Link href="/admin/customers" className="btn btn-ghost btn-sm">
            পূর্ণ ফিল্টার পেজ →
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="নাম, প্রতিষ্ঠান, এলাকা বা মোবাইল দিয়ে গ্রাহক খুঁজুন…"
          className="input max-w-md !py-2 text-sm"
        />
        {filtered.length > 10 && !query.trim() && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="btn btn-ghost btn-sm"
          >
            {showAll ? "সংক্ষিপ্ত করুন" : `সব দেখুন (${bn(filtered.length)})`}
          </button>
        )}
      </div>

      {/* Mobile-first customer cards */}
      <div className="space-y-2.5 md:hidden">
        {visible.map((c) => (
          <article key={c.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm shadow-2xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/admin/customers/${c.id}`} className="font-bold text-sky-800 underline">
                  {c.name}
                </Link>
                {c.institutionName && <p className="text-xs text-slate-500">{c.institutionName}</p>}
                <p className="mt-0.5 text-xs text-slate-600">
                  {c.phone.startsWith("deleted-") ? (
                    <span className="text-slate-400">{c.phone}</span>
                  ) : (
                    <a href={`tel:${c.phone}`} className="font-medium text-sky-700 underline">
                      📞 {bn(c.phone)}
                    </a>
                  )}
                  {c.areaName ? ` • ${c.areaName}` : ""}
                </p>
              </div>
              <Badge tone={toneOf(CUSTOMER_STATUS, c.status)}>
                {labelOf(CUSTOMER_STATUS, c.status)}
              </Badge>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
              <span className="text-slate-600">
                জার: <b>{bn(c.jarsOut)}টি</b> • বকেয়া:{" "}
                <b className={c.due > 0 ? "text-red-600" : "text-slate-800"}>{c.due > 0 ? taka(c.due) : "—"}</b>
              </span>
              <DeleteCustomerButton
                customerId={c.id}
                customerName={c.institutionName || c.name}
                customerPhone={c.phone}
              />
            </div>
          </article>
        ))}
        {visible.length === 0 && (
          <p className="rounded-xl border border-slate-100 px-4 py-6 text-center text-sm text-slate-500">
            কোনো গ্রাহক পাওয়া যায়নি।
          </p>
        )}
      </div>

      {/* Tablet / Desktop table */}
      <div className="-mx-1 hidden overflow-x-auto rounded-xl border border-slate-100 md:block">
        <table className="w-full min-w-max border-collapse">
          <thead>
            <tr>
              <th className="th">গ্রাহক</th>
              <th className="th">মোবাইল</th>
              <th className="th">এলাকা</th>
              <th className="th">অবস্থা</th>
              <th className="th">জার আছে</th>
              <th className="th">বকেয়া</th>
              <th className="th">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((c) => (
              <tr key={c.id}>
                <td className="td">
                  <Link href={`/admin/customers/${c.id}`} className="font-semibold text-sky-800 underline">
                    {c.name}
                  </Link>
                  {c.institutionName && <p className="text-xs text-slate-500">{c.institutionName}</p>}
                </td>
                <td className="td">
                  {c.phone.startsWith("deleted-") ? (
                    <span className="text-xs text-slate-400">{c.phone}</span>
                  ) : (
                    <a href={`tel:${c.phone}`} className="text-sky-700">
                      {bn(c.phone)}
                    </a>
                  )}
                </td>
                <td className="td">{c.areaName || "—"}</td>
                <td className="td">
                  <Badge tone={toneOf(CUSTOMER_STATUS, c.status)}>
                    {labelOf(CUSTOMER_STATUS, c.status)}
                  </Badge>
                </td>
                <td className="td">{bn(c.jarsOut)}</td>
                <td className={`td ${c.due > 0 ? "font-semibold text-red-600" : ""}`}>
                  {c.due > 0 ? taka(c.due) : "—"}
                </td>
                <td className="td">
                  <DeleteCustomerButton
                    customerId={c.id}
                    customerName={c.institutionName || c.name}
                    customerPhone={c.phone}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-slate-500">
            কোনো গ্রাহক পাওয়া যায়নি।
          </p>
        )}
      </div>
    </section>
  );
}

