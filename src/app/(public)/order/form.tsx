"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useRef, useState } from "react";
import { bn, CUSTOMER_TYPES, INSTITUTION_TYPES, PAYMENT_METHODS, SLOTS } from "@/lib/constants";
import type { DayChipOption } from "@/lib/orders";
import { directOrderSchema, parseWithSchema } from "@/lib/validation";
import { directOrderAction, type DirectOrderState } from "./actions";

function FieldErr({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-1 text-xs font-medium text-red-600">{msg}</p>;
}

type Area = { id: number; name: string };

type Props = {
  days: DayChipOption[];
  areas: Area[];
  maxJarsOut: number;
  adminPhone: string;
  initialMode: "new" | "existing";
};

export function DirectOrderForm(props: Props) {
  const router = useRouter();
  const [resetKey, setResetKey] = useState(0);

  return (
    <DirectOrderInner
      key={resetKey}
      {...props}
      onReset={() => {
        setResetKey((k) => k + 1);
        router.refresh();
      }}
    />
  );
}

function DirectOrderInner({
  days,
  areas,
  maxJarsOut,
  adminPhone,
  initialMode,
  onReset,
}: Props & { onReset: () => void }) {
  const [state, run, pending] = useActionState(directOrderAction, {} as DirectOrderState);
  const [dismissedState, setDismissedState] = useState<DirectOrderState | null>(null);
  const [clientErr, setClientErr] = useState<{ error?: string; fieldErrors?: Record<string, string> }>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<"new" | "existing">(initialMode);
  const [phone, setPhone] = useState("");
  const [type, setType] = useState("family");
  const [floor, setFloor] = useState(1);
  const [hasLift, setHasLift] = useState<"yes" | "no">("no");
  const firstOpen = days.find((d) => !d.closed && d.remaining > 0)?.date ?? "";
  const [selectedDate, setSelectedDate] = useState(firstOpen);
  const activeDate = days.some((d) => d.date === selectedDate && !d.closed && d.remaining > 0) ? selectedDate : firstOpen;
  const [selectedSlot, setSelectedSlot] = useState<string>("morning");
  const [jars, setJars] = useState(2);
  const [empties, setEmpties] = useState(0);

  function switchMode(next: "new" | "existing") {
    setMode(next);
    setClientErr({});
    setDismissedState(state);
  }

  if (state.ok && state.order) {
    const o = state.order;
    return (
      <div className="card space-y-4 text-center">
        <p className="text-5xl">✅</p>
        <div>
          <h2 className="text-2xl font-bold text-emerald-700">অর্ডার গৃহীত হয়েছে!</h2>
          <p className="mt-1 text-sm text-slate-600">
            অর্ডার নম্বর: <b className="font-mono text-slate-900">#{bn(o.id)}</b>
            {o.createdCustomer && " • আপনার গ্রাহক প্রোফাইলও সংরক্ষিত হয়েছে"}
          </p>
        </div>

        <div className="mx-auto max-w-md rounded-2xl bg-sky-50 p-4 text-left text-sm space-y-1.5">
          <p>
            <span className="text-slate-600">ডেলিভারির তারিখ:</span> <b>{o.dateLabel}</b>
          </p>
          <p>
            <span className="text-slate-600">সময়:</span> <b>{o.slotLabel}</b>
          </p>
          <p>
            <span className="text-slate-600">জারের সংখ্যা:</span> <b>{bn(o.jars)}টি</b>
          </p>
        </div>

        <p className="text-xs text-slate-500">
          আমাদের টিম অর্ডারটি নিশ্চিত করে নির্ধারিত সময়ে ডেলিভারি করবে।
          {adminPhone && (
            <>
              {" "}জরুরি পরিবর্তনে কল করুন:{" "}
              <a href={`tel:${adminPhone}`} className="font-semibold text-sky-700 underline">
                {bn(adminPhone)}
              </a>
            </>
          )}
        </p>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button type="button" onClick={onReset} className="btn btn-primary">
            আরেকটি অর্ডার দিন
          </button>
          <Link href="/" className="btn btn-ghost">
            হোমে ফিরুন
          </Link>
        </div>
      </div>
    );
  }

  const isInst = INSTITUTION_TYPES.includes(type);
  const showError = Boolean(state.error && dismissedState !== state);
  const fieldErrors = clientErr.fieldErrors ?? (showError ? state.fieldErrors : undefined) ?? {};
  const bannerError = clientErr.error ?? (showError ? state.error : undefined);

  const clearField = (name: string) => {
    setDismissedState(state);
    if (!name || !clientErr.fieldErrors?.[name]) return;
    setClientErr((prev) => {
      const next = { ...prev.fieldErrors };
      delete next[name];
      const rem = Object.values(next);
      return rem.length > 0 ? { error: rem[0], fieldErrors: next } : {};
    });
  };

  return (
    <form
      ref={formRef}
      noValidate
      className="space-y-6"
      onInput={(e) => clearField((e.target as HTMLElement | null)?.getAttribute("name") ?? "")}
      onChange={(e) => clearField((e.target as HTMLElement | null)?.getAttribute("name") ?? "")}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const check = parseWithSchema(directOrderSchema, fd);
        if (!check.ok) {
          setClientErr({ error: check.error, fieldErrors: check.fieldErrors });
          const firstKey = Object.keys(check.fieldErrors)[0];
          if (firstKey && firstKey !== "_form") {
            formRef.current?.querySelector<HTMLElement>(`[name="${firstKey}"]`)?.focus();
          }
          return;
        }
        setClientErr({});
        setDismissedState(null);
        startTransition(() => run(fd));
      }}
    >
      <input type="hidden" name="mode" value={mode} />

      <div className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-sky-800">১. গ্রাহকের তথ্য</h2>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold sm:text-sm">
            <button
              type="button"
              onClick={() => switchMode("new")}
              className={`rounded-lg px-3 py-1.5 transition ${mode === "new" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              নতুন গ্রাহক
            </button>
            <button
              type="button"
              onClick={() => switchMode("existing")}
              className={`rounded-lg px-3 py-1.5 transition ${mode === "existing" ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              আগে নিবন্ধিত গ্রাহক
            </button>
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-slate-800">মোবাইল নম্বর</span>
          <input
            name="phone"
            type="tel"
            inputMode="numeric"
            placeholder="01XXXXXXXXX"
            value={phone}
            aria-invalid={fieldErrors.phone ? "true" : undefined}
            onChange={(e) => setPhone(e.target.value)}
            className="input"
            autoComplete="tel"
            required
          />
          <FieldErr msg={fieldErrors.phone} />
          {mode === "existing" && (
            <span className="mt-1 block text-xs text-slate-500">আগে নিবন্ধন বা অর্ডার করা মোবাইল নম্বর দিন — ওটিপি ছাড়াই অর্ডার হবে।</span>
          )}
        </label>

        {mode === "new" && (
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-800">আপনার নাম</span>
                <input name="name" className="input" placeholder="পূর্ণ নাম" minLength={2} maxLength={100} aria-invalid={fieldErrors.name ? "true" : undefined} autoComplete="name" required />
                <FieldErr msg={fieldErrors.name} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-800">এলাকা / মহল্লা / ওয়ার্ড</span>
                <select name="areaId" className="input" required defaultValue="" aria-invalid={fieldErrors.areaId ? "true" : undefined}>
                  <option value="" disabled>
                    — বেছে নিন —
                  </option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <FieldErr msg={fieldErrors.areaId} />
              </label>
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-semibold text-slate-800">গ্রাহকের ধরন</span>
              <div className="flex flex-wrap gap-2">
                {CUSTOMER_TYPES.map((t) => (
                  <label key={t.value} className="chip">
                    <input
                      type="radio"
                      name="type"
                      value={t.value}
                      checked={type === t.value}
                      onChange={() => setType(t.value)}
                      className="sr-only"
                    />
                    {t.label}
                  </label>
                ))}
              </div>
            </div>

            {isInst && (
              <div className="grid gap-4 rounded-xl bg-sky-50 p-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-slate-800">প্রতিষ্ঠানের নাম</span>
                  <input name="institutionName" className="input" minLength={2} maxLength={150} aria-invalid={fieldErrors.institutionName ? "true" : undefined} required />
                  <FieldErr msg={fieldErrors.institutionName} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-slate-800">দায়িত্বপ্রাপ্ত ব্যক্তি</span>
                  <input name="contactPerson" className="input" minLength={2} maxLength={100} aria-invalid={fieldErrors.contactPerson ? "true" : undefined} required />
                  <FieldErr msg={fieldErrors.contactPerson} />
                </label>
              </div>
            )}

            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-800">বিস্তারিত ঠিকানা ও পরিচিত স্থান (ল্যান্ডমার্ক)</span>
              <textarea
                name="address"
                rows={2}
                className="input"
                minLength={3}
                maxLength={300}
                aria-invalid={fieldErrors.address ? "true" : undefined}
                placeholder="যেমন: কলেজ মোড়ের পাশে, মসজিদের পেছনে, লাল বাড়ি"
                required
              />
              <FieldErr msg={fieldErrors.address} />
            </label>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-800">কত তলা?</span>
                <input
                  name="floor"
                  type="number"
                  min={0}
                  max={60}
                  value={floor}
                  onChange={(e) => setFloor(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                  className="input"
                />
              </label>
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-slate-800">লিফট আছে?</span>
                <div className="flex gap-2">
                  {[
                    { value: "no" as const, label: "নেই" },
                    { value: "yes" as const, label: "আছে" },
                  ].map((opt) => (
                    <label key={opt.value} className="chip flex-1">
                      <input
                        type="radio"
                        name="hasLift"
                        value={opt.value}
                        checked={hasLift === opt.value}
                        onChange={() => setHasLift(opt.value)}
                        className="sr-only"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-800">পেমেন্ট পদ্ধতি</span>
                <select name="paymentMethod" className="input" defaultValue="cash">
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.value} value={pm.value}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}
      </div>

      <div className="card space-y-4">
        <h2 className="text-lg font-bold text-sky-800">২. ডেলিভারি ও জারের সংখ্যা</h2>

        <div>
          <span className="mb-1.5 block text-sm font-semibold text-slate-800">ডেলিভারির দিন</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {days.map((d) => (
              <label key={d.date} className="chip !px-2 text-sm">
                <input
                  type="radio"
                  name="date"
                  value={d.date}
                  checked={activeDate === d.date}
                  onChange={() => setSelectedDate(d.date)}
                  disabled={d.closed || d.remaining === 0}
                  required
                  className="sr-only"
                />
                <span className="block font-semibold">{d.label}</span>
                <span className="block text-xs text-slate-500">
                  {d.closed ? "সময় শেষ" : d.remaining === 0 ? "পূর্ণ" : "উপলব্ধ"}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-semibold text-slate-800">ডেলিভারির সময়</span>
          <div className="grid gap-2 sm:grid-cols-3">
            {SLOTS.map((s) => (
              <label key={s.value} className="chip">
                <input
                  type="radio"
                  name="slot"
                  value={s.value}
                  checked={selectedSlot === s.value}
                  onChange={() => setSelectedSlot(s.value)}
                  required
                  className="sr-only"
                />
                {s.label}
              </label>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-800">কয়টি জার নেবেন?</span>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-ghost !px-4" onClick={() => setJars(Math.max(1, jars - 1))}>
                −
              </button>
              <input
                name="jars"
                type="number"
                min={1}
                max={50}
                value={jars}
                onChange={(e) => setJars(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="input text-center text-xl font-bold"
                required
              />
              <button type="button" className="btn btn-ghost !px-4" onClick={() => setJars(Math.min(50, jars + 1))}>
                +
              </button>
            </div>
          </label>

          {mode === "existing" ? (
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-800">খালি জার ফেরত দেবেন</span>
              <input
                name="empties"
                type="number"
                min={0}
                max={100}
                value={empties}
                onChange={(e) => setEmpties(Math.max(0, Number(e.target.value) || 0))}
                className="input"
              />
              <span className="mt-1 block text-xs text-slate-500">আপনার কাছে খালি জার থাকলে ফেরতের সংখ্যা দিন</span>
            </label>
          ) : (
            <input type="hidden" name="empties" value="0" />
          )}
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-slate-800">নোট (ঐচ্ছিক)</span>
          <input name="notes" className="input" placeholder="যেমন: আসার আগে কল দিন, গেটের কোড…" maxLength={300} />
        </label>

        <div className="rounded-xl bg-sky-50 p-4 text-sm space-y-1.5">
          <p className="font-semibold text-sky-900">
            নির্বাচিত পরিমাণ: {bn(jars)}টি ২০ লিটার জার
          </p>
          {mode === "new" && jars > maxJarsOut && (
            <p className="text-xs font-medium text-amber-800">
              একজন গ্রাহকের কাছে সর্বোচ্চ {bn(maxJarsOut)}টি জার থাকতে পারে — জারের সংখ্যা {bn(maxJarsOut)} বা তার কম দিন।
            </p>
          )}
          <p className="text-xs text-slate-600">
            অর্ডার নিশ্চিত হলে নির্ধারিত সময়ে ডেলিভারি করা হবে।{" "}
            <Link href="/policy" className="text-sky-700 underline" target="_blank">
              ব্যবসায়িক নীতিমালা ও বাতিল শর্ত দেখুন
            </Link>
          </p>
        </div>

        {mode === "new" && (
          <label className="flex items-start gap-3 pt-1 text-sm">
            <input type="checkbox" name="consent" className="mt-1 h-5 w-5 accent-sky-600" required />
            <span>
              আমার তথ্য শুধু পানি সরবরাহ ও বিলের জন্য ব্যবহার হবে এবং আমি{" "}
              <Link href="/policy" className="text-sky-700 underline" target="_blank">
                ব্যবসায়িক নীতিমালা
              </Link>{" "}
              ও{" "}
              <Link href="/privacy" className="text-sky-700 underline" target="_blank">
                গোপনীয়তা নীতি
              </Link>
              -তে সম্মত।
            </span>
          </label>
        )}
        {mode === "new" && <FieldErr msg={fieldErrors.consent} />}

        {bannerError && (
          <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            <p>{bannerError}</p>
            {showError && state.switchToExisting && (
              <button type="button" onClick={() => switchMode("existing")} className="btn btn-ghost btn-sm !bg-white">
                নিবন্ধিত গ্রাহক হিসেবে অর্ডার দিন →
              </button>
            )}
            {showError && state.switchToNew && (
              <button type="button" onClick={() => switchMode("new")} className="btn btn-ghost btn-sm !bg-white">
                নতুন গ্রাহক হিসেবে নাম ও ঠিকানা দিন →
              </button>
            )}
          </div>
        )}

        <button type="submit" disabled={pending || !firstOpen} className="btn btn-primary w-full text-lg">
          {pending ? "অর্ডার পাঠানো হচ্ছে…" : !firstOpen ? "সামনের দিনগুলোতে কোনো ক্যাপাসিটি খালি নেই" : "অর্ডার নিশ্চিত করুন"}
        </button>
      </div>
    </form>
  );
}

