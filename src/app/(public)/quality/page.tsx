import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { labTests } from "@/db/schema";
import { Badge, Card, Stat } from "@/components/ui";
import { cloudinaryDownloadHref, isCloudinaryReportUrl } from "@/lib/cloudinary";
import { bn, fmtDate, labelOf, LAB_RESULTS, SAMPLE_STAGES } from "@/lib/constants";
import {
  LAB_TESTING_PILLARS,
  NINE_FILTRATION_STAGES,
  PLANT_HYGIENE_SAFEGUARDS,
} from "@/lib/purification";
import { isLocalReportUrl, isReportImageUrl, isSafeReportUrl, localReportDownloadHref } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export default async function QualityPage() {
  const tests = await db
    .select()
    .from(labTests)
    .where(eq(labTests.publicVisible, true))
    .orderBy(desc(labTests.date), desc(labTests.id))
    .limit(30);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="sky">স্বচ্ছতা ও মান নিয়ন্ত্রণ</Badge>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            পানির মান, ৯-ধাপের পরিশোধন ও ল্যাব রিপোর্ট
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            কাঁচা পানি সংগ্রহ থেকে শুরু করে জারে সিল লাগানো পর্যন্ত প্রতিটি ধাপ বিজ্ঞানসম্মত ও স্বাস্থ্যসম্মত প্রক্রিয়ায় পরিচালিত।
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/order" className="btn btn-primary btn-sm">
            জার অর্ডার করুন
          </Link>
          <Link href="/objection" className="btn btn-ghost btn-sm">
            মান নিয়ে প্রশ্ন / অভিযোগ
          </Link>
        </div>
      </div>

      {/* Key Engineering & Trust Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="পরিশোধন স্তর" value="৯ ধাপ" sub="RO + UV + UF সুরক্ষা" />
        <Stat label="RO মেমব্রেন ছিদ্র" value="০.০০০১ µm" sub="ভারী ধাতু ও TDS পৃথকীকরণ" />
        <Stat label="UV জীবাণুনাশক" value="২৫৪ nm" sub="রাসায়নিক ছাড়াই জীবাণু নিষ্ক্রিয়" />
        <Stat label="প্রকাশিত ল্যাব রিপোর্ট" value={`${bn(tests.length)}টি`} sub="বাস্তব পরীক্ষার প্রমাণ" tone={tests.length > 0 ? "green" : undefined} />
      </div>

      {/* Real Uploaded Lab Reports */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-900">প্রকাশিত ল্যাব পরীক্ষার রিপোর্ট</h2>
          {tests.length > 0 && <Badge tone="green">মোট {bn(tests.length)}টি রিপোর্ট</Badge>}
        </div>
        <p className="text-sm text-slate-600">
          শুধু প্রকৃত ল্যাব রিপোর্ট এখানে প্রকাশ করা হয়। কোনো সরকারি সনদ বা মানচিহ্নের দাবি তখনই করা হবে যখন বৈধ লাইসেন্স থাকবে।
        </p>

        {tests.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">
              এখনও কোনো ল্যাব রিপোর্ট প্রকাশিত হয়নি। পরীক্ষার ফলাফল হাতে এলে এখানে আপলোড করা হবে।
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {tests.map((t) => {
              const hasReport = isSafeReportUrl(t.fileUrl);
              const isImg = hasReport && isReportImageUrl(t.fileUrl);
              const local = hasReport && isLocalReportUrl(t.fileUrl);
              const cld = hasReport && isCloudinaryReportUrl(t.fileUrl);
              const downloadHref = local
                ? localReportDownloadHref(t.fileUrl)
                : cld
                  ? cloudinaryDownloadHref(t.fileUrl)
                  : null;

              return (
                <Card key={t.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">
                      {fmtDate(t.date)} • {labelOf(SAMPLE_STAGES, t.sampleStage)}
                    </p>
                    <Badge tone={t.result === "pass" ? "green" : t.result === "fail" ? "red" : "amber"}>
                      {labelOf(LAB_RESULTS, t.result)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">ল্যাব: {t.labName || "—"}</p>
                  {t.parameters && <p className="text-sm text-slate-600">{t.parameters}</p>}
                  {hasReport && (
                    <div className="mt-3 space-y-2.5">
                      {isImg ? (
                        <>
                          <a href={t.fileUrl} target="_blank" rel="noopener noreferrer" className="block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={t.fileUrl}
                              alt={`ল্যাব রিপোর্ট — ${fmtDate(t.date)}`}
                              className="max-h-96 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                            />
                          </a>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={t.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
                            >
                              🔍 বড় করে দেখুন
                            </a>
                            {downloadHref && (
                              <a
                                href={downloadHref}
                                download
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                              >
                                ⬇ ডাউনলোড
                              </a>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={t.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 rounded-xl bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-700 transition hover:bg-sky-100"
                            >
                              📄 রিপোর্ট দেখুন (PDF)
                            </a>
                            {downloadHref && (
                              <a
                                href={downloadHref}
                                download
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                              >
                                ⬇ ডাউনলোড করুন
                              </a>
                            )}
                          </div>
                          {(local || cld) && (
                            <details className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                              <summary className="cursor-pointer px-2 py-1 text-xs font-semibold text-slate-700">
                                👁 এই পেজেই PDF প্রিভিউ দেখুন
                              </summary>
                              <iframe
                                src={t.fileUrl}
                                title={`ল্যাব রিপোর্ট — ${fmtDate(t.date)}`}
                                className="mt-2 h-[480px] w-full rounded-lg border border-slate-200 bg-white"
                              />
                            </details>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* 9-Stage Commercial RO + UV + UF Filtration Process */}
      <section id="filtration-stages" className="scroll-mt-20">
        <Card
          title="৯-ধাপের কমার্শিয়াল RO পানি পরিশোধন প্রক্রিয়া"
          action={<Badge tone="sky">RO + UV + UF</Badge>}
        >
          <p className="mb-4 text-sm text-slate-600">
            WHO পানীয় জলের নির্দেশিকা, NSF/ANSI 58 (RO) ও NSF/ANSI 55 (UV) প্রকৌশল নীতি এবং বাংলাদেশ BSTI BDS 1240 মানদণ্ডের সাথে সামঞ্জস্য রেখে পরিকল্পিত ৯টি পরিশোধন স্তর:
          </p>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {NINE_FILTRATION_STAGES.map((st) => (
              <div
                key={st.step}
                className="flex flex-col justify-between rounded-2xl border border-sky-100 bg-sky-50/40 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">
                      {bn(st.step)}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 border border-sky-100">
                      {st.spec}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-slate-900">{st.bnTitle}</h3>
                  <p className="text-[11px] font-medium text-slate-500">{st.title}</p>
                  <p className="mt-2 text-xs text-slate-700">
                    <b>যা দূর করে:</b> {st.removes}
                  </p>
                </div>
                <p className="mt-2 border-t border-sky-100 pt-2 text-xs leading-relaxed text-slate-600">
                  {st.purpose}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* Post-RO Tank, Jar Washing & Sealing Safeguards */}
      <Card title="শুধু ফিল্টার নয় — পরিশোধনের পর ৪টি স্বাস্থ্যনিরাপত্তা ধাপ">
        <p className="mb-3 text-sm text-slate-600">
          পানি RO হলেই কাজ শেষ হয় না — পরিষ্কার রিজার্ভ ট্যাংক, জার স্যানিটাইজেশন এবং সিলিং সমান গুরুত্বপূর্ণ:
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {PLANT_HYGIENE_SAFEGUARDS.map((item) => (
            <div key={item.title} className="rounded-xl border border-emerald-100 bg-emerald-50/45 p-3.5">
              <h3 className="text-sm font-bold text-emerald-950">✔ {item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{item.desc}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* 4-Layer Testing & Honest Quality Commitment */}
      <Card title="৪ স্তরের মান যাচাই ও সৎ মান-নিয়ন্ত্রণ নীতি">
        <div className="grid gap-3 sm:grid-cols-2">
          {LAB_TESTING_PILLARS.map((p) => (
            <div key={p.kind} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <h3 className="text-sm font-bold text-slate-900">{p.kind}</h3>
              <p className="mt-1 text-xs text-slate-700">
                <b>পরীক্ষিত বিষয়:</b> {p.items}
              </p>
              <p className="mt-1 text-xs text-slate-600">{p.why}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
          <b>গুরুত্বপূর্ণ স্বচ্ছতা নোট:</b> কেবল TDS বা pH মিটারের রিডিং দেখেই কোনো পানি নিরাপদ বলা যায় না, এবং কোনো মেশিন একাই শতভাগ নিশ্চয়তা দেয় না। এজন্যই আমরা রুটিন পর্যবেক্ষণের পাশাপাশি রাসায়নিক ও মাইক্রোবায়োলজিক্যাল ল্যাব পরীক্ষা, নিয়মিত কার্টিজ/UV ল্যাম্প পরিবর্তন ও জীবাণুনাশক জার ধোয়ার ওপর গুরুত্ব দিই। ডেলিভারির সময় সিল বা মান নিয়ে সামান্য সন্দেহ থাকলেও{" "}
          <Link href="/policy" className="font-semibold underline">
            ব্যবসায়িক নীতিমালা
          </Link>{" "}
          অনুযায়ী জার না নিয়ে বিনামূল্যে বদলে নিতে পারবেন।
        </div>
      </Card>
    </div>
  );
}
