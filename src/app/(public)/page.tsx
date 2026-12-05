import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Badge } from "@/components/ui";
import { db } from "@/db";
import { labTests } from "@/db/schema";
import { allowDirectOrder } from "@/lib/auth";
import { bn, CUSTOMER_TYPES, fmtDate, labelOf, LAB_RESULTS, SAMPLE_STAGES, taka, todayDhaka } from "@/lib/constants";
import { capacityInfo } from "@/lib/orders";
import { dailyCap, getSettings } from "@/lib/settings";
import { isSafeReportUrl } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const s = await getSettings();
  const open = s.ordersOpen;
  const directOrder = allowDirectOrder();
  const cap = dailyCap(s);
  const [todayCap, [latestReport]] = await Promise.all([
    open ? capacityInfo(todayDhaka()) : Promise.resolve(null),
    db
      .select()
      .from(labTests)
      .where(eq(labTests.publicVisible, true))
      .orderBy(desc(labTests.date), desc(labTests.id))
      .limit(1),
  ]);

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-sky-600 via-sky-500 to-cyan-400 p-6 text-white shadow-lg sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <p className="inline-block rounded-full bg-white/20 px-3 py-1 text-sm font-semibold">
            {open ? "অর্ডার চালু আছে" : "পরিকল্পিত সেবা — সার্ভে চলছে"}
          </p>
          {todayCap && !todayCap.closed && (
            <p className="inline-block rounded-full bg-emerald-500/30 px-3 py-1 text-sm font-semibold">
              আজ বাকি {bn(todayCap.remaining)}টি জার
            </p>
          )}
        </div>
        <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-5xl">
          নাচোলে ঘরে ঘরে
          <br />
          ২০ লিটার জারের খাবার পানি
        </h1>
        <p className="mt-3 max-w-xl text-lg text-sky-50">
          {open
            ? `ফোনে বা অনলাইনে অর্ডার দিন, সকাল ৮টা থেকে রাত ৮টার মধ্যে বাসা/দোকান/অফিসে ডেলিভারি। প্রতি জার ${taka(s.defaultPrice)}।`
            : "আমরা নাচোলে নিয়মিত ২০ লিটার জারের পানি সরবরাহের পরিকল্পনা করছি। আপনার প্রয়োজন ও পছন্দের দাম জানিয়ে ২ মিনিটে নিবন্ধন করুন — এখনও কোনো অর্ডার বা পেমেন্ট নেওয়া হচ্ছে না।"}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {open && directOrder ? (
            <>
              <Link href="/order" className="btn bg-white text-sky-800 hover:bg-sky-50">
                জার অর্ডার করুন
              </Link>
              <Link href="/register" className="btn border border-white/70 text-white hover:bg-white/10">
                নতুন গ্রাহক নিবন্ধন
              </Link>
            </>
          ) : (
            <>
              <Link href="/register" className="btn bg-white text-sky-800 hover:bg-sky-50">
                {open ? "নতুন গ্রাহক নিবন্ধন" : "সার্ভে ফর্ম পূরণ করুন"}
              </Link>
              {open && (
                <Link href="/login" className="btn border border-white/70 text-white hover:bg-white/10">
                  জার অর্ডার করুন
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
          প্রতিষ্ঠানের জন্য আলাদা ফর্ম পথ (দায়িত্বপ্রাপ্ত ব্যক্তি, মাসিক পরিমাণ) এবং চুক্তি অনুযায়ী বিশেষ দর পাওয়া যাবে।
          {open && ` প্রতিদিন সর্বোচ্চ ${bn(cap)}টি জার সরবরাহ করা সম্ভব — তাই আগে থেকে অর্ডার করাই ভালো।`}{" "}
          <Link href="/policy" className="font-semibold text-sky-700 underline">
            জামানত, ডেলিভারি ও ব্যবসায়িক নীতিমালা পড়ুন →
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
