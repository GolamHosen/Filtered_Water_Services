"use client";

import { useState } from "react";
import { bn, taka } from "@/lib/constants";

export type DailyTrendPoint = {
  date: string;
  label: string;
  shortLabel: string;
  booked: number;
  delivered: number;
  revenue: number;
};

export function DemandRevenueChart({
  data,
  cap,
}: {
  data: DailyTrendPoint[];
  cap: number;
}) {
  const [mode, setMode] = useState<"jars" | "revenue">("jars");
  const [activeIdx, setActiveIdx] = useState<number>(data.length - 1);

  const selected = data[activeIdx] ?? data[data.length - 1];

  const maxJars = Math.max(cap, ...data.map((d) => d.booked), 10);
  const maxRev = Math.max(...data.map((d) => d.revenue), 500);
  const capPct = Math.min(100, Math.round((cap / maxJars) * 100));

  const totalJars14 = data.reduce((a, d) => a + d.booked, 0);
  const totalDel14 = data.reduce((a, d) => a + d.delivered, 0);
  const totalRev14 = data.reduce((a, d) => a + d.revenue, 0);

  return (
    <section className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">১৪ দিনের চাহিদা ও আয় প্রবণতা</h2>
          <p className="text-xs text-slate-500">
            মোট বুকড: <b>{bn(totalJars14)}</b> জার • ডেলিভারি: <b>{bn(totalDel14)}</b> জার • আয়: <b>{taka(totalRev14)}</b>
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("jars")}
            className={`rounded-lg px-3 py-1.5 transition ${mode === "jars" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
          >
            জার সংখ্যা
          </button>
          <button
            type="button"
            onClick={() => setMode("revenue")}
            className={`rounded-lg px-3 py-1.5 transition ${mode === "revenue" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
          >
            দৈনিক আয় (৳)
          </button>
        </div>
      </div>

      {/* Selected Day Readout */}
      {selected && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-50/80 px-3.5 py-2.5 text-sm">
          <span className="font-semibold text-sky-950">{selected.label}</span>
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <span>
              বুকড: <b className="text-sky-800">{bn(selected.booked)}</b> জার
            </span>
            <span>
              ডেলিভারি: <b className="text-emerald-700">{bn(selected.delivered)}</b> জার
            </span>
            <span>
              আয়: <b className="text-slate-900">{taka(selected.revenue)}</b>
            </span>
            <span className="text-slate-500">
              সক্ষমতা: {bn(cap ? Math.round((selected.booked / cap) * 100) : 0)}%
            </span>
          </div>
        </div>
      )}

      {/* Bar Chart */}
      <div className="pt-4">
        <div className="relative h-44">
          {mode === "jars" && cap > 0 && (
            <div
              className="pointer-events-none absolute right-0 left-0 z-10 border-t border-dashed border-amber-500/80"
              style={{ bottom: `${capPct}%` }}
            >
              <span className="-top-5 left-0 absolute rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                দৈনিক সীমা: {bn(cap)}
              </span>
            </div>
          )}

          <div
            className="grid h-full items-end gap-1 sm:gap-2"
            style={{ gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))` }}
          >
            {data.map((d, i) => {
              const val = mode === "jars" ? d.booked : d.revenue;
              const max = mode === "jars" ? maxJars : maxRev;
              const totalPct = max > 0 ? Math.max(val > 0 ? 4 : 0, Math.round((val / max) * 100)) : 0;
              const delPct = mode === "jars" && d.booked > 0 ? Math.round((d.delivered / d.booked) * 100) : 100;
              const isActive = i === activeIdx;
              const overCap = mode === "jars" && d.booked > cap;

              return (
                <button
                  key={d.date}
                  type="button"
                  onMouseEnter={() => setActiveIdx(i)}
                  onFocus={() => setActiveIdx(i)}
                  onClick={() => setActiveIdx(i)}
                  className="group flex h-full w-full items-end justify-center focus:outline-none"
                  aria-label={`${d.label}: ${mode === "jars" ? `${bn(d.booked)} জার` : taka(d.revenue)}`}
                >
                  <div
                    className={`relative w-full max-w-[26px] overflow-hidden rounded-t-md transition-all ${
                      isActive ? "ring-2 ring-sky-600 ring-offset-1" : "opacity-90 group-hover:opacity-100"
                    } ${
                      mode === "revenue"
                        ? "bg-emerald-500"
                        : overCap
                          ? "bg-red-200"
                          : "bg-sky-200"
                    }`}
                    style={{ height: `${totalPct}%`, minHeight: val > 0 ? "6px" : "2px" }}
                  >
                    {mode === "jars" && d.delivered > 0 && (
                      <div
                        className={`absolute right-0 bottom-0 left-0 rounded-t-sm ${overCap ? "bg-red-500" : "bg-sky-600"}`}
                        style={{ height: `${delPct}%` }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="mt-1.5 grid gap-1 text-center sm:gap-2"
          style={{ gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))` }}
        >
          {data.map((d, i) => (
            <button
              key={d.date}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={`truncate text-[10px] leading-tight ${i === activeIdx ? "font-bold text-sky-800" : "text-slate-400 hover:text-slate-600"}`}
            >
              {d.shortLabel}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
          {mode === "jars" ? (
            <>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-600" /> ডেলিভারি সম্পন্ন
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-200" /> বুকড (অপেক্ষমাণ)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> দৈনিক সীমা অতিক্রম
              </span>
            </>
          ) : (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> ডেলিভারি থেকে দৈনিক আয় (৳)
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
