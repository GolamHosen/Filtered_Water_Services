"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendOtpSchema, verifyOtpSchema } from "@/lib/validation";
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
    const parsed = sendOtpSchema.safeParse({ phone });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "সঠিক মোবাইল নম্বর দিন।");
      return;
    }
    start(async () => {
      const r = await sendOtp(parsed.data.phone);
      if (!r.ok) return setError(r.error ?? "সমস্যা হয়েছে");
      setPhone(r.phone ?? parsed.data.phone);
      setDemo(r.demoCode);
      setStep("code");
    });
  }

  function verify() {
    setError("");
    const parsed = verifyOtpSchema.safeParse({ phone, code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "৬ সংখ্যার ওটিপি কোড দিন।");
      return;
    }
    start(async () => {
      const r = await verifyOtp(parsed.data.phone, parsed.data.code);
      if (!r.ok) return setError(r.error ?? "সমস্যা হয়েছে");
      router.push("/account");
      router.refresh();
    });
  }

  return (
    <div className="card space-y-4">
      {step === "phone" ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            request();
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">মোবাইল নম্বর</span>
            <input
              className="input"
              type="tel"
              inputMode="numeric"
              placeholder="01XXXXXXXXX"
              value={phone}
              aria-invalid={error ? "true" : undefined}
              onChange={(e) => {
                setPhone(e.target.value);
                if (error) setError("");
              }}
              required
              autoFocus
            />
          </label>
          <button className="btn btn-primary w-full" disabled={pending}>
            {pending ? "পাঠানো হচ্ছে…" : "ওটিপি কোড পাঠান"}
          </button>
        </form>
      ) : (
        <form
          noValidate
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
          <input
            className="input text-center text-2xl tracking-[0.4em]"
            inputMode="numeric"
            maxLength={6}
            value={code}
            aria-invalid={error ? "true" : undefined}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError("");
            }}
            placeholder="······"
            required
            autoFocus
          />
          <button className="btn btn-primary w-full" disabled={pending}>
            {pending ? "যাচাই হচ্ছে…" : "লগইন করুন"}
          </button>
          <button
            type="button"
            className="btn btn-ghost w-full"
            onClick={() => {
              setStep("phone");
              setError("");
            }}
          >
            নম্বর পরিবর্তন
          </button>
        </form>
      )}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}
      <p className="text-center text-sm text-slate-600">
        নতুন গ্রাহক? <Link href="/register" className="font-semibold text-sky-700 underline">নিবন্ধন করুন</Link>
      </p>
    </div>
  );
}
