import Link from "next/link";
import {
  confirmOrderFromNotificationAction,
  markNotificationReadAction,
  retryWhatsappAction,
} from "@/app/admin/(panel)/actions";
import { Badge } from "@/components/ui";
import {
  bn,
  fmtDate,
  fmtDateTime,
  labelOf,
  NOTIFICATION_STATUS,
  ORDER_SOURCE_LABELS,
  ORDER_STATUS,
  PAYMENT_METHODS,
  SLOTS,
  taka,
  toneOf,
} from "@/lib/constants";
import type { DashboardFeedItem } from "@/lib/order-notifications";

const WA_PROVIDER_NAMES: Record<string, string> = {
  meta_cloud: "Meta Cloud API",
  callmebot: "CallMeBot",
  twilio: "Twilio",
  webhook: "Webhook",
  simulated: "সিমুলেটেড",
};

/**
 * Rich order notification feed showing complete order details and WhatsApp delivery status.
 * Reused on both /admin Dashboard and /admin/notifications.
 */
export function OrderNotificationsFeed({
  items,
  empty = "এখনও কোনো অর্ডার বিজ্ঞপ্তি নেই।",
}: {
  items: DashboardFeedItem[];
  empty?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
        {empty}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const unread = item.notifStatus === "unread";
        const waTone = toneOf(NOTIFICATION_STATUS, item.whatsapp.status);
        const waProvider = WA_PROVIDER_NAMES[item.whatsapp.provider] ?? item.whatsapp.provider;

        return (
          <article
            key={item.notifId}
            className={`rounded-2xl border p-4 transition ${
              unread ? "border-sky-300 bg-sky-50/45 shadow-xs" : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {unread && <Badge tone="red">নতুন বিজ্ঞপ্তি</Badge>}
                  <Link
                    href={`/admin/orders?date=${item.deliveryDate}`}
                    className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white"
                  >
                    অর্ডার #{bn(item.orderId)}
                  </Link>
                  <Badge tone={toneOf(ORDER_STATUS, item.orderStatus)}>{labelOf(ORDER_STATUS, item.orderStatus)}</Badge>
                  <Badge tone="slate">{ORDER_SOURCE_LABELS[item.source] ?? item.source}</Badge>
                </div>

                <h3 className="text-base font-bold text-slate-900">
                  <Link href={`/admin/customers/${item.customerId}`} className="text-sky-900 underline">
                    {item.institutionName || item.customerName}
                  </Link>
                  {item.institutionName && item.customerName && (
                    <span className="ml-1.5 text-sm font-medium text-slate-600">({item.customerName})</span>
                  )}
                </h3>

                <p className="text-xs text-slate-600">
                  📞{" "}
                  <a href={`tel:${item.customerPhone}`} className="font-semibold text-sky-700 underline">
                    {bn(item.customerPhone)}
                  </a>
                  {item.areaName && <> • 📍 <b>{item.areaName}</b></>}
                </p>
              </div>

              <div className="text-right text-xs text-slate-500">
                <p>{fmtDateTime(item.createdAt)}</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {fmtDate(item.deliveryDate)} • {labelOf(SLOTS, item.slot).split(" ")[0]}
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-2 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-500">পরিমাণ ও বিল:</span>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {bn(item.jars)}টি জার • {taka(item.total)}
                </p>
                <p className="text-slate-600">
                  {item.empties > 0 && `খালি ফেরত: ${bn(item.empties)}টি • `}
                  {item.depositDue > 0 && `জামানত: ${taka(item.depositDue)} • `}
                  {labelOf(PAYMENT_METHODS, item.paymentMethod)}
                </p>
              </div>

              <div className="sm:col-span-2">
                <span className="text-slate-500">ডেলিভারি ঠিকানা:</span>
                <p className="mt-0.5 font-medium text-slate-800">
                  {item.address || "ঠিকানা উল্লেখ নেই"}
                  {item.landmark ? ` (${item.landmark})` : ""}
                </p>
                <p className="text-slate-600">
                  {bn(item.floor)} তলা • {item.hasLift ? "লিফট আছে" : "লিফট নেই"}
                  {item.deliveryCharge > 0 ? ` • সিঁড়ি চার্জ ${taka(item.deliveryCharge)}` : ""}
                </p>
                {item.notes && <p className="mt-1 font-medium text-amber-900">📝 নোট: {item.notes}</p>}
              </div>
            </div>

            {/* WhatsApp Status + Actions */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={waTone}>WhatsApp: {labelOf(NOTIFICATION_STATUS, item.whatsapp.status)}</Badge>
                <span className="text-slate-500">
                  ({waProvider}
                  {item.whatsapp.recipient ? ` → +${item.whatsapp.recipient}` : ""})
                </span>
                {item.whatsapp.sentAt && (
                  <span className="text-emerald-700">• {fmtDateTime(item.whatsapp.sentAt)}</span>
                )}
                {item.whatsapp.error && (
                  <span className="font-medium text-red-700">• {item.whatsapp.error}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {item.orderStatus === "new" && (
                  <form action={confirmOrderFromNotificationAction.bind(null, item.orderId, item.notifId)}>
                    <button className="btn btn-primary btn-sm">✔ নিশ্চিত করুন</button>
                  </form>
                )}
                {unread && (
                  <form action={markNotificationReadAction.bind(null, item.notifId)}>
                    <button className="btn btn-ghost btn-sm">পড়া হয়েছে</button>
                  </form>
                )}
                <form action={retryWhatsappAction.bind(null, item.orderId)}>
                  <button className="btn btn-ghost btn-sm">
                    {item.whatsapp.status === "sent" ? "আবার WA পাঠান" : "📲 WhatsApp পাঠান"}
                  </button>
                </form>
                {item.whatsapp.shareUrl && (
                  <a
                    href={item.whatsapp.shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm !text-emerald-700"
                  >
                    WhatsApp অ্যাপে খুলুন ↗
                  </a>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
