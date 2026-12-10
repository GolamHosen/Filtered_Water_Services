import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { OrderNotificationsFeed } from "@/components/order-notifications-feed";
import { Badge, Card, PageTitle, Stat } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { bn } from "@/lib/constants";
import {
  fetchDashboardFeed,
  fetchNotificationCounts,
  resolveAdminWhatsappTarget,
} from "@/lib/order-notifications";
import { getSettings } from "@/lib/settings";
import { getWhatsappPublicStatus } from "@/lib/whatsapp";
import { markAllNotificationsReadAction, testWhatsappAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const filter = sp.status === "unread" ? "unread" : sp.status === "read" ? "read" : undefined;

  const [s, counts, items] = await Promise.all([
    getSettings(),
    fetchNotificationCounts(),
    fetchDashboardFeed({ limit: 50, statusFilter: filter }),
  ]);

  const waConfig = getWhatsappPublicStatus();
  const targetWa = resolveAdminWhatsappTarget(s);

  return (
    <div className="space-y-5">
      <PageTitle
        title="লাইভ অর্ডার বিজ্ঞপ্তি ও WhatsApp"
        sub="নতুন অর্ডার আসার সাথে সাথে ড্যাশবোর্ডে লাইভ দেখা যায় এবং আপনার WhatsApp নম্বরে সম্পূর্ণ বিবরণ পাঠানো হয়।"
        action={
          <div className="flex flex-wrap gap-2">
            {counts.unreadDashboard > 0 && (
              <form action={markAllNotificationsReadAction}>
                <button className="btn btn-primary btn-sm">সব পড়া হয়েছে চিহ্নিত করুন ({bn(counts.unreadDashboard)})</button>
              </form>
            )}
            <Link href="/admin/settings" className="btn btn-ghost btn-sm">
              ⚙️ WhatsApp সেটিংস
            </Link>
            <Link href="/admin" className="btn btn-ghost btn-sm">
              ← ড্যাশবোর্ড
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="নতুন (অপঠিত) বিজ্ঞপ্তি"
          value={bn(counts.unreadDashboard)}
          tone={counts.unreadDashboard > 0 ? "red" : undefined}
        />
        <Stat label="WhatsApp পাঠানো হয়েছে" value={bn(counts.whatsappSent)} tone="green" />
        <Stat
          label="WhatsApp ব্যর্থ / অপেক্ষমাণ"
          value={bn(counts.whatsappFailed + counts.whatsappPending)}
          tone={counts.whatsappFailed > 0 ? "red" : undefined}
        />
        <Stat label="মোট অর্ডার বিজ্ঞপ্তি" value={bn(counts.totalDashboard)} sub={`সিমুলেটেড: ${bn(counts.whatsappSimulated)}`} />
      </div>

      <Card
        title="WhatsApp অটো-নোটিফিকেশন সংযোগ ও টেস্ট"
        action={
          <Badge tone={waConfig.configured ? "green" : "amber"}>
            {waConfig.label}
          </Badge>
        }
      >
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-full px-3 py-1 font-semibold ${s.whatsappEnabled ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
              {s.whatsappEnabled ? "✔ অটো WhatsApp চালু" : "⚠️ অটো WhatsApp বন্ধ (সেটিংস থেকে চালু করুন)"}
            </span>
            <span className={`rounded-full px-3 py-1 font-semibold ${targetWa ? "bg-sky-100 text-sky-900" : "bg-amber-100 text-amber-800"}`}>
              {targetWa ? `📲 প্রাপক নম্বর: +${targetWa}` : "⚠️ প্রাপক WhatsApp নম্বর সেট করা নেই"}
            </span>
          </div>

          {!waConfig.configured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              <p className="font-semibold">রিয়েল-টাইমে সরাসরি আপনার WhatsApp-এ অর্ডার পেতে যেকোনো একটি API .env ফাইলে যুক্ত করুন:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>
                  <b>অফিশিয়াল Meta WhatsApp Cloud API (সুপারিশকৃত):</b> <code className="rounded bg-amber-100 px-1">WHATSAPP_CLOUD_TOKEN</code> এবং{" "}
                  <code className="rounded bg-amber-100 px-1">WHATSAPP_PHONE_NUMBER_ID</code> (ঐচ্ছিক টেমপ্লেট: <code className="rounded bg-amber-100 px-1">WHATSAPP_TEMPLATE_NAME</code>)
                </li>
                <li>
                  <b>সহজ ব্যক্তিগত অ্যালার্ট (CallMeBot — ফ্রি):</b>{" "}
                  <code className="rounded bg-amber-100 px-1">CALLMEBOT_API_KEY</code>
                </li>
                <li>
                  <b>Twilio / Webhook / UltraMsg / Green-API:</b>{" "}
                  <code className="rounded bg-amber-100 px-1">WHATSAPP_WEBHOOK_URL</code> বা{" "}
                  <code className="rounded bg-amber-100 px-1">TWILIO_ACCOUNT_SID</code> + <code className="rounded bg-amber-100 px-1">TWILIO_AUTH_TOKEN</code> +{" "}
                  <code className="rounded bg-amber-100 px-1">TWILIO_WHATSAPP_FROM</code>
                </li>
              </ul>
            </div>
          )}

          <ActionForm
            action={testWhatsappAction}
            schemaKey="testWhatsapp"
            submit="🔔 টেস্ট WhatsApp পাঠান"
            resetOnOk={false}
            className="flex flex-wrap items-end gap-2 pt-1"
            btnClass="btn btn-primary btn-sm"
          >
            <label className="block flex-1 min-w-56 max-w-xs">
              <span className="mb-1 block text-xs font-semibold text-slate-700">টেস্ট নম্বর (খালি রাখলে সেটিংসের নম্বর ব্যবহার হবে)</span>
              <input name="testPhone" defaultValue={targetWa ? `+${targetWa}` : ""} placeholder="01XXXXXXXXX" className="input !py-1.5 text-sm" />
            </label>
          </ActionForm>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/admin/notifications"
          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            !filter ? "bg-sky-600 text-white" : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          সব ({bn(counts.totalDashboard)})
        </Link>
        <Link
          href="/admin/notifications?status=unread"
          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            filter === "unread" ? "bg-sky-600 text-white" : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          নতুন / অপঠিত ({bn(counts.unreadDashboard)})
        </Link>
        <Link
          href="/admin/notifications?status=read"
          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            filter === "read" ? "bg-sky-600 text-white" : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          পড়া হয়েছে ({bn(Math.max(0, counts.totalDashboard - counts.unreadDashboard))})
        </Link>
      </div>

      <OrderNotificationsFeed
        items={items}
        empty={
          filter === "unread"
            ? "কোনো অপঠিত অর্ডার বিজ্ঞপ্তি নেই।"
            : "এখনও কোনো অর্ডার বিজ্ঞপ্তি তৈরি হয়নি। গ্রাহক নতুন অর্ডার দিলেই এখানে দেখাবে।"
        }
      />
    </div>
  );
}
