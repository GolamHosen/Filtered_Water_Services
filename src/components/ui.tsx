import type { ReactNode } from "react";
import { bn } from "@/lib/constants";

export function Card({ title, children, className = "", action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold text-slate-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-semibold text-slate-800">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const TONES: Record<string, string> = {
  amber: "bg-amber-100 text-amber-800",
  sky: "bg-sky-100 text-sky-800",
  green: "bg-emerald-100 text-emerald-800",
  red: "bg-red-100 text-red-800",
  slate: "bg-slate-100 text-slate-700",
};

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: string }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone] ?? TONES.slate}`}>{children}</span>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: "red" | "green" | "amber" }) {
  const color = tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-600" : tone === "amber" ? "text-amber-600" : "text-slate-900";
  return (
    <div className="card !p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function CapacityBar({ booked, cap, label }: { booked: number; cap: number; label?: string }) {
  const pct = cap > 0 ? Math.min(100, Math.round((booked / cap) * 100)) : 100;
  const over = booked > cap;
  const color = over ? "bg-red-500" : pct >= 85 ? "bg-amber-500" : "bg-sky-500";
  return (
    <div>
      {label && <p className="mb-1 text-sm font-semibold text-slate-700">{label}</p>}
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold text-slate-900">
          {bn(cap)}টির মধ্যে {bn(booked)}টি বুকড
        </span>
        <span className={over ? "font-semibold text-red-600" : "text-slate-500"}>{bn(pct)}%</span>
      </div>
      <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      {over && <p className="mt-1 text-xs font-semibold text-red-600">সীমার চেয়ে {bn(booked - cap)}টি বেশি বুক হয়েছে!</p>}
    </div>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: string }) {
  return (
    <div className="-mx-1 overflow-x-auto rounded-xl border border-slate-100">
      <table className="w-full min-w-max border-collapse">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className="th">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <p className="px-4 py-6 text-center text-sm text-slate-500">{empty}</p>}
    </div>
  );
}

export function Select({ name, options, defaultValue, required, allLabel, className = "" }: { name: string; options: readonly { value: string | number; label: string }[]; defaultValue?: string | number | null; required?: boolean; allLabel?: string; className?: string }) {
  return (
    <select name={name} defaultValue={defaultValue ?? ""} required={required} className={`input ${className}`}>
      {allLabel !== undefined && <option value="">{allLabel}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
