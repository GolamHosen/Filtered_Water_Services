import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Badge } from "@/components/ui";
import { db } from "@/db";
import { labTests } from "@/db/schema";
import { allowDirectOrder } from "@/lib/auth";
import { bn, CUSTOMER_TYPES, fmtDate, labelOf, LAB_RESULTS, SAMPLE_STAGES } from "@/lib/constants";
import { NINE_FILTRATION_STAGES } from "@/lib/purification";
import { getSettings } from "@/lib/settings";
import { isReportImageUrl, isSafeReportUrl } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const s = await getSettings();
  const open = s.ordersOpen;
  const directOrder = allowDirectOrder();
  const [latestReport] = await db
    .select()
    .from(labTests)
    .where(eq(labTests.publicVisible, true))
    .orderBy(desc(labTests.date), desc(labTests.id))
    .limit(1);

  return (
    <div className="space-y-5 sm:space-y-8">
      <section className="overflow-hidden rounded-3xl bg-cyan-400 p-5 text-slate-950 shadow-lg sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <p className="inline-block rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-cyan-950 sm:text-sm">
            {open ? "অর্ডার চালু আছে" : "পরিকল্পিত সেবা — সার্ভে চলছে"}
          </p>
        </div>
        <h1 className="mt-3 text-2xl font-bold leading-tight text-slate-950 sm:mt-4 sm:text-5xl">
          নাচোলে ঘরে ঘরে
          <br />
          ২০ লিটার জারের বিশুদ্ধ খাবার পানি
        </h1>
        <p className="mt-3 max-w-xl text-base font-medium text-slate-900 sm:text-lg">
          {open
            ? "ফোনে বা অনলাইনে অর্ডার দিন, সকাল ৮টা থেকে রাত ৮টার মধ্যে বাসা/দোকান/অফিসে ডেলিভারি।"
            : "আমরা নাচোলে নিয়মিত ২০ লিটার জারের পানি সরবরাহের পরিকল্পনা করছি। আপনার প্রয়োজন ও পছন্দের দাম জানিয়ে ২ মিনিটে নিবন্ধন করুন — এখনও কোনো অর্ডার বা পেমেন্ট নেওয়া হচ্ছে না।"}
        </p>
        {open && (
          <div className="mt-4 inline-flex items-center rounded-2xl border border-amber-400 bg-amber-300 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md sm:text-base">
            <p className="leading-snug">
              সরাসরি অর্ডার করতে{" "}
              <span className="mx-0.5 inline-block rounded-lg bg-white px-2 py-0.5 text-cyan-950 shadow-2xs">
                অর্ডার করুন
              </span>{" "}
              বাটনে ক্লিক করুন
            </p>
          </div>
        )}
        <div className="mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-3">
          {open && directOrder ? (
            <>
              <Link href="/order" className="btn w-full bg-white text-cyan-950 shadow-md hover:bg-cyan-50 sm:w-auto">
                অর্ডার করুন
              </Link>
              <Link
                href="/register"
                className="btn w-full border border-cyan-950/35 bg-cyan-950/10 text-cyan-950 hover:bg-cyan-950/15 sm:w-auto"
              >
                নতুন গ্রাহক নিবন্ধন
              </Link>
            </>
          ) : (
            <>
              <Link href="/register" className="btn w-full bg-white text-cyan-950 shadow-md hover:bg-cyan-50 sm:w-auto">
                {open ? "নতুন গ্রাহক নিবন্ধন" : "সার্ভে ফর্ম পূরণ করুন"}
              </Link>
              {open && (
                <Link
                  href="/login"
                  className="btn w-full border border-cyan-950/35 bg-cyan-950/10 text-cyan-950 hover:bg-cyan-950/15 sm:w-auto"
                >
                  অর্ডার করুন
                </Link>
              )}
            </>
          )}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { t: "১. নিবন্ধন", d: "নাম, মোবাইল, ঠিকানা ও প্রতি সপ্তাহে কয়টি জার লাগবে — মাত্র ২ মিনিট।" },
          { t: "২. অর্ডার", d: "পছন্দের দিন ও সময় (সকাল/দুপুর/বিকাল) বেছে নিন। একবার বা নিয়মিত অর্ডার।" },
          { t: "৩. ডেলিভারি", d: "খালি জার ফেরত দিন, নতুন ভরা জার নিন। ক্যাশ, বিকাশ বা মাসিক বিল।" },
        ].map((x) => (
          <div key={x.t} className="card">
            <h3 className="text-lg font-bold text-sky-800">{x.t}</h3>
            <p className="mt-1 text-slate-600">{x.d}</p>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 className="text-xl font-bold">কারা অর্ডার করতে পারেন?</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {CUSTOMER_TYPES.map((t) => (
            <span key={t.value} className="rounded-full bg-sky-50 px-4 py-1.5 font-medium text-sky-800">
              {t.label}
            </span>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-600">
          প্রতিষ্ঠানের জন্য আলাদা ফর্ম পথ (দায়িত্বপ্রাপ্ত ব্যক্তি, মাসিক পরিমাণ) এবং চুক্তি অনুযায়ী বিশেষ দর পাওয়া যাবে।{" "}
          <Link href="/policy" className="font-semibold text-sky-700 underline">
            জামানত, ডেলিভারি ও ব্যবসায়িক নীতিমালা পড়ুন →
          </Link>
        </p>
      </section>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900">৯-ধাপের আধুনিক পানি পরিশোধন প্রক্রিয়া</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              মাল্টি-স্টেজ প্রি-ফিল্টার, ০.০০০১ µm RO মেমব্রেন, মিনারেল-pH সমন্বয়, ২৫৪ nm UV ও UF হলো-ফাইবার সুরক্ষায় পরিশোধিত এবং স্বাস্থ্যসম্মতভাবে সিলকৃত।
            </p>
          </div>
          <Link href="/quality#filtration-stages" className="btn btn-ghost btn-sm">
            সব ধাপ বিস্তারিত দেখুন →
          </Link>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {NINE_FILTRATION_STAGES.map((st) => (
            <div key={st.step} className="rounded-xl border border-sky-100 bg-sky-50/45 p-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">
                  {bn(st.step)}
                </span>
                <p className="text-sm font-bold text-slate-900">{st.bnTitle}</p>
              </div>
              <p className="mt-1 text-xs text-slate-600">{st.removes}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          প্রতিটি ধাপের পর খাদ্যোপযোগী ট্যাংকে সংরক্ষণ, ফেরত জার ধোয়া-স্যানিটাইজ ও টেম্পার-এভিডেন্ট সিল নিশ্চিত করা হয়।{" "}
          <Link href="/quality" className="font-semibold text-sky-700 underline">
            পানির মান ও ল্যাব রিপোর্ট দেখুন ↗
          </Link>
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="card">
          <h2 className="text-lg font-bold">ফোনে অর্ডার</h2>
          <p className="mt-1 text-slate-600">স্মার্টফোন না থাকলেও সমস্যা নেই — ফোনে বা এসএমএসে জানান, আমাদের স্টাফ আপনার পক্ষে অর্ডার ও নিবন্ধন করে দেবেন।</p>
          {s.adminPhone && (
            <a href={`tel:${s.adminPhone}`} className="btn btn-primary mt-3">
              📞 {bn(s.adminPhone)}
            </a>
          )}
        </div>
        <div className="card">
          <h2 className="text-lg font-bold">পানির মান ও স্বচ্ছতা</h2>
          {latestReport ? (
            <div className="mt-2 space-y-2 text-sm text-slate-700">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">
                  {fmtDate(latestReport.date)} • {labelOf(SAMPLE_STAGES, latestReport.sampleStage)}
                </span>
                <Badge
                  tone={latestReport.result === "pass" ? "green" : latestReport.result === "fail" ? "red" : "amber"}
                >
                  {labelOf(LAB_RESULTS, latestReport.result)}
                </Badge>
              </div>
              {latestReport.labName && <p className="text-slate-600">ল্যাব: {latestReport.labName}</p>}
              {latestReport.parameters && <p className="text-slate-600">{latestReport.parameters}</p>}
              {isSafeReportUrl(latestReport.fileUrl) && isReportImageUrl(latestReport.fileUrl) && (
                <a href={latestReport.fileUrl} target="_blank" rel="noopener noreferrer" className="block pt-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={latestReport.fileUrl}
                    alt={`সর্বশেষ ল্যাব রিপোর্ট — ${fmtDate(latestReport.date)}`}
                    className="max-h-44 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                  />
                </a>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {isSafeReportUrl(latestReport.fileUrl) && (
                  <a
                    href={latestReport.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    📄 রিপোর্ট দেখুন
                  </a>
                )}
                <Link href="/quality" className="btn btn-ghost btn-sm">
                  সব ল্যাব রিপোর্ট
                </Link>
              </div>
            </div>
          ) : (
            <>
              <p className="mt-1 text-slate-600">আমাদের ল্যাব পরীক্ষার রিপোর্ট পাওয়া গেলে এখানে প্রকাশ করা হবে। প্রকৃত লাইসেন্স ও রিপোর্ট ছাড়া কোনো সনদের দাবি করা হয় না।</p>
              <Link href="/quality" className="btn btn-ghost mt-3">
                পানির মান দেখুন
              </Link>
            </>
          )}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">সেবা নিয়ে কোনো সমস্যা বা অভিযোগ আছে?</h2>
          <p className="text-sm text-slate-600">
            ডেলিভারি, পানির স্বাদ, জারের অবস্থা বা বিল সংক্রান্ত যেকোনো বিষয়ে সরাসরি অ্যাডমিনকে অভিযোগপত্র পাঠান।
          </p>
        </div>
        <Link href="/objection" className="btn btn-ghost btn-sm !border-amber-300 !bg-white !text-amber-900">
          ✉️ অভিযোগ বাক্সে লিখুন
        </Link>
      </section>
    </div>
  );
}
