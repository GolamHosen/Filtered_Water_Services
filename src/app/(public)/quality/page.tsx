import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { labTests } from "@/db/schema";
import { Badge, Card } from "@/components/ui";
import { bn, fmtDate, labelOf, LAB_RESULTS, SAMPLE_STAGES } from "@/lib/constants";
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
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">পানির মান — ল্যাব রিপোর্ট</h1>
        {tests.length > 0 && <Badge tone="sky">মোট {bn(tests.length)}টি প্রকাশিত রিপোর্ট</Badge>}
      </div>
      <p className="text-slate-600">
        শুধু প্রকৃত ল্যাব রিপোর্ট এখানে প্রকাশ করা হয়। কোনো সরকারি সনদ বা মানচিহ্নের দাবি তখনই করা হবে যখন বৈধ লাইসেন্স থাকবে।
      </p>
      {tests.length === 0 ? (
        <Card>
          <p className="text-slate-600">এখনও কোনো রিপোর্ট প্রকাশিত হয়নি। পরীক্ষার ফলাফল পাওয়া গেলে এখানে দেখা যাবে।</p>
        </Card>
      ) : (
        tests.map((t) => {
          const hasReport = isSafeReportUrl(t.fileUrl);
          const isImg = hasReport && isReportImageUrl(t.fileUrl);
          const local = hasReport && isLocalReportUrl(t.fileUrl);

          return (
            <Card key={t.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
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
                        {local && (
                          <a
                            href={localReportDownloadHref(t.fileUrl)}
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
                        {local && (
                          <a
                            href={localReportDownloadHref(t.fileUrl)}
                            download
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            ⬇ ডাউনলোড করুন
                          </a>
                        )}
                      </div>
                      {local && (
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
        })
      )}
    </div>
  );
}
