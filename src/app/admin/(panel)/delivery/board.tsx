"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { deliveryMarkApiSchema } from "@/lib/validation";

export type DeliveryRow = {
  id: number;
  name: string;
  phone: string;
  area: string;
  address: string;
  floor: number;
  hasLift: boolean;
  lat: number | null;
  lng: number | null;
  jars: number;
  empties: number;
  slot: string;
  slotLabel: string;
  notes: string;
  total: number;
  depositDue: number;
  jarsOut: number;
  due: number;
  status: string;
};

type Payload = { orderId: number; jarsDelivered: number; emptiesCollected: number; cashCollected: number; depositCollected: number };
const QKEY = "deliveryQueue.v1";
const bn = (v: number | string) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

const QUEUE_EVENT = "delivery-queue-change";

function readQueue(): Payload[] {
  try {
    return JSON.parse(localStorage.getItem(QKEY) || "[]");
  } catch {
    return [];
  }
}
function writeQueue(q: Payload[]) {
  localStorage.setItem(QKEY, JSON.stringify(q));
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function subscribeQueue(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(QUEUE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(QUEUE_EVENT, cb);
  };
}

export function DeliveryBoard({ rows }: { rows: DeliveryRow[] }) {
  const router = useRouter();
  const [state, setState] = useState<Record<number, "sent" | "queued">>(() =>
    Object.fromEntries(rows.filter((r) => r.status === "delivered").map((r) => [r.id, "sent" as const])),
  );
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const queued = useSyncExternalStore(subscribeQueue, () => readQueue().length, () => 0);
  const [busy, setBusy] = useState<number | null>(null);
  const [rowErr, setRowErr] = useState<Record<number, string>>({});
  const flushingRef = useRef(false);
  const [vals, setVals] = useState<Record<number, Payload>>(() =>
    Object.fromEntries(
      rows.map((r) => [
        r.id,
        { orderId: r.id, jarsDelivered: r.jars, emptiesCollected: Math.min(r.empties, r.jarsOut), cashCollected: r.total + r.depositDue, depositCollected: r.depositDue },
      ]),
    ),
  );

  const flush = useCallback(async () => {
    if (flushingRef.current) return;
    const q = readQueue();
    if (q.length === 0) return;
    flushingRef.current = true;
    try {
      const remain: Payload[] = [];
      let any = false;
      for (const item of q) {
        try {
          const res = await fetch("/api/delivery/mark", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item) });
          if (res.ok) {
            any = true;
            setState((s) => ({ ...s, [item.orderId]: "sent" }));
          } else if (res.status >= 500 || res.status === 401) remain.push(item);
        } catch {
          remain.push(item);
        }
      }
      writeQueue(remain);
      if (any) router.refresh();
    } finally {
      flushingRef.current = false;
    }
  }, [router]);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const on = () => void flush();
    window.addEventListener("online", on);
    const timer = window.setTimeout(() => void flush(), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", on);
    };
  }, [flush]);

  async function submit(r: DeliveryRow) {
    const raw = vals[r.id];
    const parsed = deliveryMarkApiSchema.safeParse(raw);
    if (!parsed.success) {
      setRowErr((e) => ({ ...e, [r.id]: parsed.error.issues[0]?.message ?? "সংখ্যা সঠিক নয়।" }));
      return;
    }
    const p = parsed.data;
    setRowErr((e) => {
      const next = { ...e };
      delete next[r.id];
      return next;
    });
    setBusy(r.id);
    try {
      const res = await fetch("/api/delivery/mark", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
      if (res.ok) {
        setState((s) => ({ ...s, [r.id]: "sent" }));
        router.refresh();
      } else if (res.status >= 500) throw new Error("server");
      else {
        const j = await res.json().catch(() => ({}));
        setRowErr((e) => ({ ...e, [r.id]: j.error || "সংরক্ষণ করা যায়নি" }));
      }
    } catch {
      const q = readQueue().filter((x) => x.orderId !== r.id);
      q.push(p);
      writeQueue(q);
      setState((s) => ({ ...s, [r.id]: "queued" }));
    } finally {
      setBusy(null);
    }
  }

  const set = (id: number, k: keyof Payload, v: number) => setVals((s) => ({ ...s, [id]: { ...s[id], [k]: Math.max(0, v || 0) } }));

  const groups = rows.reduce<Record<string, DeliveryRow[]>>((acc, r) => {
    (acc[r.area || "এলাকা নেই"] ||= []).push(r);
    return acc;
  }, {});
  const doneCount = rows.filter((r) => state[r.id]).length;

  return (
    <div className="space-y-5">
      <div className="sticky top-[52px] z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
        <p className="font-semibold">
          সম্পন্ন {bn(doneCount)}/{bn(rows.length)}
        </p>
        <p className={`text-sm font-semibold ${online ? "text-emerald-700" : "text-red-600"}`}>{online ? "● অনলাইন" : "● অফলাইন — ডেলিভারি জমা থাকবে, নেট এলে পাঠানো হবে"}</p>
        {queued > 0 && (
          <button onClick={() => void flush()} className="btn btn-ghost btn-sm">
            {bn(queued)}টি পাঠানো বাকি — এখনই পাঠান
          </button>
        )}
      </div>

      {rows.length === 0 && <p className="card text-center text-slate-500">আজ কোনো ডেলিভারি নেই।</p>}

      {Object.entries(groups).map(([area, list]) => (
        <section key={area}>
          <h2 className="mb-2 text-lg font-bold text-sky-900">📍 {area} ({bn(list.length)})</h2>
          <div className="space-y-3">
            {list.map((r) => {
              const st = state[r.id];
              const p = vals[r.id];
              return (
                <article key={r.id} className={`card ${st ? "!border-emerald-200 !bg-emerald-50/60" : ""}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-bold">{r.name}</p>
                      <p className="text-sm text-slate-700">{r.address}</p>
                      <p className="text-sm text-slate-500">
                        {bn(r.floor)} তলা{r.hasLift ? " (লিফট আছে)" : r.floor >= 3 ? " — লিফট নেই ⚠️" : ""} • {r.slotLabel}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-extrabold text-sky-700">{bn(r.jars)}<span className="text-base font-semibold"> জার</span></p>
                      <p className="text-xs text-slate-500">খালি ফেরত আশা: {bn(r.empties)} • গ্রাহকের কাছে: {bn(r.jarsOut)}</p>
                    </div>
                  </div>
                  {r.notes && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-sm text-amber-900">📝 {r.notes}</p>}
                  {r.due > 0 && <p className="mt-2 text-sm font-semibold text-red-600">পুরোনো বকেয়া: ৳{bn(r.due)}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={`tel:${r.phone}`} className="btn btn-primary btn-sm">📞 কল</a>
                    {r.lat && r.lng && (
                      <a href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">🗺️ ম্যাপ</a>
                    )}
                  </div>
                  {st ? (
                    <p className="mt-3 font-semibold text-emerald-700">{st === "queued" ? "⏳ জমা আছে — নেট এলে পাঠানো হবে" : "✔ ডেলিভারি সম্পন্ন"}</p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <label className="text-xs font-semibold">দেওয়া জার<input type="number" inputMode="numeric" className="input mt-1" value={p.jarsDelivered} onChange={(e) => set(r.id, "jarsDelivered", Number(e.target.value))} /></label>
                        <label className="text-xs font-semibold">খালি নেওয়া<input type="number" inputMode="numeric" className="input mt-1" value={p.emptiesCollected} onChange={(e) => set(r.id, "emptiesCollected", Number(e.target.value))} /></label>
                        <label className="text-xs font-semibold">মোট নগদ নেওয়া ৳<input type="number" inputMode="numeric" className="input mt-1" value={p.cashCollected} onChange={(e) => set(r.id, "cashCollected", Number(e.target.value))} /></label>
                        <label className="text-xs font-semibold">এর মধ্যে জামানত ৳<input type="number" inputMode="numeric" className="input mt-1" value={p.depositCollected} onChange={(e) => set(r.id, "depositCollected", Number(e.target.value))} /></label>
                      </div>
                      <p className="text-xs text-slate-500">বিল ৳{bn(r.total)}{r.depositDue > 0 ? ` + জামানত ৳${bn(r.depositDue)}` : ""}। মাসিক বিলের গ্রাহক হলে নগদ ০ দিন।</p>
                      {rowErr[r.id] && (
                        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                          {rowErr[r.id]}
                        </p>
                      )}
                      <button onClick={() => void submit(r)} disabled={busy === r.id} className="btn btn-primary w-full text-lg">
                        {busy === r.id ? "সংরক্ষণ হচ্ছে…" : "✔ ডেলিভারি হয়েছে"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
