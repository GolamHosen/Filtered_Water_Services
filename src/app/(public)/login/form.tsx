"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendOtp, verifyOtp } from "./actions";

export function LoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [error, setError] = useState("");
  const [demo, setDemo] = useState<string | undefined>();
  const [pending, start] = useTransition();

  function request() {
    setError("");
    start(async () => {
      const r = await sendOtp(phone);
      if (!r.ok) return setError(r.error ?? "সমস্যা হয়েছে");
      setDemo(r.demoCode);
      setStep("code");
    });
  }

  function verify() {
    setError("");
    start(async () => {
      const r = await verifyOtp(phone, code);
      if (!r.ok) return setError(r.error ?? "সমস্যা হয়েছে");
      router.push("/account");
      router.refresh();
    });
  }

  return (
    <div className="card space-y-4">
      {step === "phone" ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            request();
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">মোবাইল নম্বর</span>
            <input className="input" type="tel" inputMode="numeric" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} required autoFocus />
          </label>
          <button className="btn btn-primary w-full" disabled={pending}>
            {pending ? "পাঠানো হচ্ছে…" : "ওটিপি কোড পাঠান"}
          </button>
        </form>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
        >
          <p className="text-sm text-slate-600">
            <b>{phone}</b> নম্বরে ৬ সংখ্যার কোড পাঠানো হয়েছে।
          </p>
          {demo && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              ⚠️ ডেমো মোড (এসএমএস গেটওয়ে সেট করা নেই): আপনার কোড <b className="text-lg tracking-widest">{demo}</b>
            </p>
          )}
          <input className="input text-center text-2xl tracking-[0.4em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="······" required autoFocus />
          <button className="btn btn-primary w-full" disabled={pending}>
            {pending ? "যাচাই হচ্ছে…" : "লগইন করুন"}
          </button>
          <button type="button" className="btn btn-ghost w-full" onClick={() => setStep("phone")}>
            নম্বর পরিবর্তন
          </button>
        </form>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}
      <p className="text-center text-sm text-slate-600">
        নতুন গ্রাহক? <Link href="/register" className="font-semibold text-sky-700 underline">নিবন্ধন করুন</Link>
      </p>
    </div>
  );
}
