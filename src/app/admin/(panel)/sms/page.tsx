import { desc } from "drizzle-orm";
import { db } from "@/db";
import { smsLog } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageTitle, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { bn, fmtDateTime } from "@/lib/constants";
import { smsConfigured } from "@/lib/sms";
import { sendCustomSmsAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function SmsPage() {
  await requireAdmin();
  const rows = await db.select().from(smsLog).orderBy(desc(smsLog.id)).limit(100);
  const configured = smsConfigured();
  return (
    <div className="space-y-5">
      <PageTitle title="এসএমএস লগ" />
      <Card>
        {configured ? (
          <p className="text-sm text-emerald-700">✔ এসএমএস গেটওয়ে সংযুক্ত (SMS_API_URL)।</p>
        ) : (
          <p className="text-sm text-amber-800">
            ⚠️ কোনো এসএমএস গেটওয়ে সংযুক্ত নেই — বার্তাগুলো শুধু এখানে লগ হচ্ছে (সিমুলেটেড), এবং গ্রাহক লগইন কোড স্ক্রিনে দেখানো হচ্ছে। চালু করতে পরিবেশ ভেরিয়েবল <code className="rounded bg-amber-100 px-1">SMS_API_URL</code> দিন, যেমন:{" "}
            <code className="break-all rounded bg-amber-100 px-1">https://your-provider/send?token=XXXX&amp;to={"{to}"}&amp;message={"{message}"}</code>
          </p>
        )}
      </Card>
      <Card title="বার্তা পাঠান">
        <ActionForm action={sendCustomSmsAction} schemaKey="customSms" submit="পাঠান">
          <div className="grid gap-3 sm:grid-cols-3">
            <input name="phone" placeholder="মোবাইল নম্বর" className="input" required />
            <input name="message" placeholder="বার্তা" className="input sm:col-span-2" required maxLength={300} />
          </div>
        </ActionForm>
      </Card>
      <Table head={["সময়", "নম্বর", "ধরন", "অবস্থা", "বার্তা"]} empty={rows.length === 0 ? "কোনো বার্তা নেই" : undefined}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="td">{fmtDateTime(r.createdAt)}</td>
            <td className="td">{bn(r.phone)}</td>
            <td className="td">{r.kind}</td>
            <td className="td"><Badge tone={r.status === "sent" ? "green" : r.status === "failed" ? "red" : "slate"}>{r.status}</Badge></td>
            <td className="td max-w-md whitespace-normal">{r.kind === "otp" ? "••• (লগইন কোড)" : r.message}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
