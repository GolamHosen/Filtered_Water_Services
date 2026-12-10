"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState } from "react";
import { CUSTOMER_TYPES, INSTITUTION_TYPES, PAYMENT_METHODS, SLOTS, SURVEY_PRICES, WATER_SOURCES } from "@/lib/constants";
import type { FormState } from "@/lib/form";
import { parseWithSchema, registerSchema } from "@/lib/validation";
import { registerAction } from "./actions";

type Area = { id: number; name: string };

function FieldErr({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-1 text-xs font-medium text-red-600">{msg}</p>;
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block text-sm font-semibold text-slate-800">{children}</span>;
}

function Choice({ name, options, defaultValue, required }: { name: string; options: readonly { value: string; label: string }[]; defaultValue?: string; required?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o, i) => (
        <label key={o.value} className="chip">
          <input type="radio" name={name} value={o.value} defaultChecked={defaultValue === o.value} required={required && i === 0} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

export function RegisterForm({ areas, open, directOrder }: { areas: Area[]; open: boolean; directOrder: boolean }) {
  const [state, run, pending] = useActionState(registerAction, {} as FormState);
  const [clientErr, setClientErr] = useState<{ error?: string; fieldErrors?: Record<string, string> }>({});
  const [clearedServer, setClearedServer] = useState(false);
  const [type, setType] = useState("family");
  const [geo, setGeo] = useState<{ lat: string; lng: string } | null>(null);
  const [geoMsg, setGeoMsg] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const isInst = INSTITUTION_TYPES.includes(type);
  const fieldErrors = clientErr.fieldErrors ?? (!clearedServer ? state.fieldErrors : undefined) ?? {};
  const bannerError = clientErr.error ?? (!clearedServer ? state.error : undefined);

  const clearField = (name: string) => {
    setClearedServer(true);
    if (!name || !clientErr.fieldErrors?.[name]) return;
    setClientErr((prev) => {
      const next = { ...prev.fieldErrors };
      delete next[name];
      const rem = Object.values(next);
      return rem.length > 0 ? { error: rem[0], fieldErrors: next } : {};
    });
  };

  if (state.ok) {
    return (
      <div className="card text-center">
        <p className="text-5xl">✅</p>
        <h2 className="mt-2 text-2xl font-bold text-emerald-700">{state.message}</h2>
        <p className="mt-2 text-slate-600">
          {open
            ? directOrder
              ? "এখন ওটিপি ছাড়াই সরাসরি প্রথম অর্ডারটি দিতে পারেন।"
              : "এখন লগইন করে প্রথম অর্ডারটি দিতে পারেন।"
            : "সেবা চালু হলে আমরা আপনার সাথে যোগাযোগ করব।"}
        </p>
        <div className="mt-5 flex justify-center gap-3">
          {open && (
            <Link href={directOrder ? "/order?mode=existing" : "/login"} className="btn btn-primary">
              {directOrder ? "সরাসরি অর্ডার দিন" : "লগইন ও অর্ডার"}
            </Link>
          )}
          <Link href="/" className="btn btn-ghost">
            হোম
          </Link>
        </div>
      </div>
    );
  }

  function locate() {
    if (!navigator.geolocation) return setGeoMsg("আপনার ব্রাউজারে লোকেশন সুবিধা নেই।");
    setGeoMsg("লোকেশন খোঁজা হচ্ছে…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo({ lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) });
        setGeoMsg("লোকেশন যুক্ত হয়েছে ✓");
      },
      () => setGeoMsg("লোকেশন পাওয়া যায়নি (অনুমতি দিন বা বাদ দিন)।"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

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
        const check = parseWithSchema(registerSchema, fd);
        if (!check.ok) {
          setClientErr({ error: check.error, fieldErrors: check.fieldErrors });
          const firstKey = Object.keys(check.fieldErrors)[0];
          if (firstKey && firstKey !== "_form") {
            formRef.current?.querySelector<HTMLElement>(`[name="${firstKey}"]`)?.focus();
          }
          return;
        }
        setClientErr({});
        setClearedServer(false);
        startTransition(() => run(fd));
      }}
    >
      <div className="card space-y-4">
        <h2 className="text-lg font-bold text-sky-800">১. আপনার পরিচয়</h2>
        <label className="block">
          <Label>নাম</Label>
          <input name="name" className="input" required minLength={2} maxLength={100} aria-invalid={fieldErrors.name ? "true" : undefined} autoComplete="name" />
          <FieldErr msg={fieldErrors.name} />
        </label>
        <label className="block">
          <Label>মোবাইল নম্বর</Label>
          <input name="phone" className="input" type="tel" inputMode="numeric" placeholder="01XXXXXXXXX" required aria-invalid={fieldErrors.phone ? "true" : undefined} autoComplete="tel" />
          <FieldErr msg={fieldErrors.phone} />
        </label>
        <div>
          <Label>গ্রাহকের ধরন</Label>
          <div className="flex flex-wrap gap-2">
            {CUSTOMER_TYPES.map((t) => (
              <label key={t.value} className="chip">
                <input type="radio" name="type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="sr-only" />
                {t.label}
              </label>
            ))}
          </div>
          <FieldErr msg={fieldErrors.type} />
        </div>
        {isInst && (
          <div className="grid gap-4 rounded-xl bg-sky-50 p-4 sm:grid-cols-2">
            <label className="block">
              <Label>প্রতিষ্ঠানের নাম</Label>
              <input name="institutionName" className="input" required minLength={2} maxLength={150} aria-invalid={fieldErrors.institutionName ? "true" : undefined} />
              <FieldErr msg={fieldErrors.institutionName} />
            </label>
            <label className="block">
              <Label>দায়িত্বপ্রাপ্ত ব্যক্তি</Label>
              <input name="contactPerson" className="input" required minLength={2} maxLength={100} aria-invalid={fieldErrors.contactPerson ? "true" : undefined} />
              <FieldErr msg={fieldErrors.contactPerson} />
            </label>
          </div>
        )}
      </div>

      <div className="card space-y-4">
        <h2 className="text-lg font-bold text-sky-800">২. ঠিকানা</h2>
        <label className="block">
          <Label>এলাকা / মহল্লা / ওয়ার্ড</Label>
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
        <label className="block">
          <Label>বিস্তারিত ঠিকানা ও কাছের পরিচিত স্থান (ল্যান্ডমার্ক)</Label>
          <textarea name="address" className="input" rows={2} required minLength={3} maxLength={300} aria-invalid={fieldErrors.address ? "true" : undefined} placeholder="যেমন: কলেজ মোড়ের পাশে, মসজিদের পেছনে, লাল বাড়ি" />
          <FieldErr msg={fieldErrors.address} />
        </label>
        <input type="hidden" name="landmark" value="" />
        <div>
          <button type="button" onClick={locate} className="btn btn-ghost btn-sm">
            📍 আমার লোকেশন যুক্ত করুন (ঐচ্ছিক)
          </button>
          {geoMsg && <span className="ml-2 text-sm text-slate-600">{geoMsg}</span>}
          <input type="hidden" name="lat" value={geo?.lat ?? ""} />
          <input type="hidden" name="lng" value={geo?.lng ?? ""} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <Label>কত তলা?</Label>
            <input name="floor" type="number" min={0} max={60} defaultValue={1} className="input" aria-invalid={fieldErrors.floor ? "true" : undefined} />
            <FieldErr msg={fieldErrors.floor} />
          </label>
          <div>
            <Label>লিফট আছে?</Label>
            <Choice name="hasLift" options={[{ value: "yes", label: "আছে" }, { value: "no", label: "নেই" }]} defaultValue="no" />
          </div>
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="text-lg font-bold text-sky-800">৩. প্রয়োজন ও পছন্দ</h2>
        <label className="block">
          <Label>প্রতি সপ্তাহে কয়টি জার লাগবে?</Label>
          <input name="weeklyJars" type="number" min={0} max={500} defaultValue={2} className="input" />
        </label>
        <div>
          <Label>ডেলিভারির পছন্দের সময়</Label>
          <Choice name="deliveryPref" options={SLOTS.map((s) => ({ value: s.value, label: s.short }))} defaultValue="morning" />
        </div>
        <div>
          <Label>বর্তমানে খাবার পানি কোথা থেকে পান?</Label>
          <Choice name="currentSource" options={WATER_SOURCES} />
        </div>
        <div>
          <Label>কোন দামে (প্রতি ২০ লিটার জার) নিয়মিত কিনবেন?</Label>
          <Choice name="surveyPrice" options={SURVEY_PRICES} />
          <p className="mt-1 text-xs text-slate-500">এটি শুধু আপনার মতামত — কোনো বাধ্যবাধকতা নেই।</p>
        </div>
        <div>
          <Label>পেমেন্ট পদ্ধতি</Label>
          <Choice name="paymentMethod" options={PAYMENT_METHODS} defaultValue="cash" />
        </div>
      </div>

      <div className="card space-y-3">
        <h2 className="text-lg font-bold text-sky-800">৪. সম্মতি</h2>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="consent" className="mt-1 h-5 w-5 accent-sky-600" required />
          <span>
            আমার তথ্য শুধু পানি সরবরাহ ও বিলের জন্য ব্যবহার হবে — এতে আমি সম্মত। আমি যেকোনো সময় সম্মতি প্রত্যাহার বা তথ্য মুছে ফেলার অনুরোধ করতে পারব।{" "}
            <Link href="/policy" className="text-sky-700 underline" target="_blank">
              ব্যবসায়িক নীতিমালা
            </Link>{" "}
            •{" "}
            <Link href="/privacy" className="text-sky-700 underline" target="_blank">
              গোপনীয়তা নীতি
            </Link>
          </span>
        </label>
        <FieldErr msg={fieldErrors.consent} />
        <label className="flex items-start gap-3 text-sm text-slate-600">
          <input type="checkbox" name="promo" className="mt-1 h-5 w-5 accent-sky-600" />
          <span>(ঐচ্ছিক) অফার ও প্রচারমূলক এসএমএস পেতে চাই।</span>
        </label>
        {bannerError && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {bannerError}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn btn-primary w-full text-lg">
          {pending ? "জমা হচ্ছে…" : "জমা দিন"}
        </button>
      </div>
    </form>
  );
}
