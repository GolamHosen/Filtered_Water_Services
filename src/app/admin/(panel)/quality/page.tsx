import Link from "next/link";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { labTests, maintenance } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { LabTestUploadForm } from "@/components/lab-test-upload-form";
import { Badge, Card, PageTitle, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { addDays, fmtDate, labelOf, LAB_RESULTS, SAMPLE_STAGES, todayDhaka } from "@/lib/constants";
import { isLocalReportUrl, isSafeReportUrl } from "@/lib/uploads";
import { addMaintenanceAction, deleteRow, markMaintenanceDoneAction, toggleLabPublic } from "../actions";

export const dynamic = "force-dynamic";

export default async function QualityAdminPage() {
  await requireAdmin();
  const today = todayDhaka();
  const [labs, maint] = await Promise.all([
    db.select().from(labTests).orderBy(desc(labTests.date), desc(labTests.id)).limit(50),
    db.select().from(maintenance).orderBy(maintenance.nextDueOn),
  ]);

  return (
    <div className="space-y-5">
      <PageTitle
        title="মান নিয়ন্ত্রণ ও রক্ষণাবেক্ষণ"
        sub="কাঁচা পানি, RO/UV-র পরের পানি ও ভরা জার — তিন ধাপেই ল্যাব পরীক্ষা করে রেকর্ড ও রিপোর্ট আপলোড করুন।"
        action={
          <Link href="/quality" target="_blank" className="btn btn-ghost btn-sm">
            🌐 পাবলিক পেজ দেখুন ↗
          </Link>
        }
      />

      <Card title="ল্যাব টেস্ট রেকর্ড ও রিপোর্ট আপলোড">
        <LabTestUploadForm today={today} />
        <Table head={["তারিখ", "ধাপ", "ল্যাব", "প্যারামিটার", "ফল", "রিপোর্ট", "প্রকাশ", ""]} empty={labs.length === 0 ? "কোনো ল্যাব রেকর্ড নেই" : undefined}>
          {labs.map((l) => (
            <tr key={l.id}>
              <td className="td">{fmtDate(l.date)}</td>
              <td className="td">{labelOf(SAMPLE_STAGES, l.sampleStage)}</td>
              <td className="td">{l.labName || "—"}</td>
              <td className="td max-w-48 whitespace-normal">{l.parameters || "—"}</td>
              <td className="td"><Badge tone={l.result === "pass" ? "green" : l.result === "fail" ? "red" : "amber"}>{labelOf(LAB_RESULTS, l.result)}</Badge></td>
              <td className="td">
                {isSafeReportUrl(l.fileUrl) ? (
                  <a className="text-sky-700 underline" href={l.fileUrl} target="_blank" rel="noopener noreferrer">
                    {isLocalReportUrl(l.fileUrl) ? "📎 ফাইল" : "🔗 লিংক"}
                  </a>
                ) : (
                  "—"
                )}
              </td>
              <td className="td">
                <form action={toggleLabPublic.bind(null, l.id, !l.publicVisible)}>
                  <button className="btn btn-ghost btn-sm">{l.publicVisible ? "প্রকাশিত ✓ (লুকান)" : "প্রকাশ করুন"}</button>
                </form>
              </td>
              <td className="td"><form action={deleteRow.bind(null, "labTests", l.id)}><button className="text-xs text-red-600 underline">মুছুন</button></form></td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="রক্ষণাবেক্ষণ সূচি (ফিল্টার, মেমব্রেন, UV ল্যাম্প)">
        <p className="mb-3 text-xs text-slate-500">নির্দিষ্ট মাস ধরে নেবেন না — আপনার সরবরাহকারীর লিখিত মানদণ্ড অনুযায়ী পরবর্তী তারিখ ঠিক করুন।</p>
        <ActionForm action={addMaintenanceAction} submit="যুক্ত করুন" className="mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <input name="item" placeholder="আইটেম (যেমন: UV ল্যাম্প)" className="input" required />
            <label className="text-xs font-semibold">সর্বশেষ বদল<input type="date" name="lastChangedOn" className="input mt-1" /></label>
            <label className="text-xs font-semibold">পরবর্তী বদল<input type="date" name="nextDueOn" className="input mt-1" /></label>
            <input name="criteria" placeholder="সরবরাহকারীর মানদণ্ড (যেমন: ৯০০০ ঘণ্টা)" className="input" />
          </div>
        </ActionForm>
        <Table head={["আইটেম", "সর্বশেষ বদল", "পরবর্তী বদল", "মানদণ্ড", "হালনাগাদ", ""]} empty={maint.length === 0 ? "কোনো আইটেম নেই" : undefined}>
          {maint.map((m) => {
            const overdue = m.nextDueOn && m.nextDueOn < today;
            const soon = m.nextDueOn && m.nextDueOn <= addDays(today, 7);
            return (
              <tr key={m.id}>
                <td className="td font-semibold">{m.item}</td>
                <td className="td">{fmtDate(m.lastChangedOn)}</td>
                <td className="td">
                  {fmtDate(m.nextDueOn)}{" "}
                  {overdue ? <Badge tone="red">সময় পেরিয়েছে</Badge> : soon ? <Badge tone="amber">শীঘ্রই</Badge> : null}
                </td>
                <td className="td max-w-52 whitespace-normal">{m.criteria || "—"}</td>
                <td className="td">
                  <form action={markMaintenanceDoneAction.bind(null, m.id)} className="flex flex-wrap items-center gap-1.5">
                    <input type="date" name="nextDueOn" min={today} className="input !w-auto !px-2 !py-1 text-xs" title="পরবর্তী পরিবর্তনের তারিখ" />
                    <button className="btn btn-ghost btn-sm">আজ বদলানো হয়েছে ✓</button>
                  </form>
                </td>
                <td className="td"><form action={deleteRow.bind(null, "maintenance", m.id)}><button className="text-xs text-red-600 underline">মুছুন</button></form></td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}
