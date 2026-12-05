import { and, count, desc, eq, gt, inArray, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers, orderNotifications, orders } from "@/db/schema";
import {
  bn,
  fmtDate,
  labelOf,
  ORDER_SOURCE_LABELS,
  PAYMENT_METHODS,
  SLOTS,
  taka,
} from "@/lib/constants";
import { emitOrderEvent } from "@/lib/order-events";
import { getSettings, type Settings } from "@/lib/settings";
import {
  buildWhatsappShareUrl,
  getWhatsappPublicStatus,
  normalizeWhatsappNumber,
  sendWhatsappMessage,
  type WhatsappSendResult,
} from "@/lib/whatsapp";

type DbOrTx = Pick<typeof db, "select" | "insert" | "update">;

export type OrderNotificationDetails = {
  orderId: number;
  deliveryDate: string;
  slot: string;
  jars: number;
  empties: number;
  unitPrice: number;
  deliveryCharge: number;
  depositDue: number;
  orderStatus: string;
  source: string;
  notes: string;
  createdAt: Date;
  customerId: number;
  customerName: string;
  customerPhone: string;
  institutionName: string;
  contactPerson: string;
  address: string;
  landmark: string;
  areaName: string;
  floor: number;
  hasLift: boolean;
  paymentMethod: string;
  lat: number | null;
  lng: number | null;
  businessName: string;
};

/** Compute full itemized WhatsApp alert body containing every customer & order field. */
export function formatOrderWhatsappMessage(d: OrderNotificationDetails): string {
  const total = d.jars * d.unitPrice + d.deliveryCharge;
  const slotLabel = labelOf(SLOTS, d.slot);
  const payLabel = labelOf(PAYMENT_METHODS, d.paymentMethod);
  const sourceLabel = ORDER_SOURCE_LABELS[d.source] ?? d.source;
  const locationParts = [
    d.address,
    d.landmark ? `ল্যান্ডমার্ক: ${d.landmark}` : "",
    `${bn(d.floor)} তলা (${d.hasLift ? "লিফট আছে" : "লিফট নেই"})`,
  ].filter(Boolean);

  const lines = [
    `💧 *নতুন পানির অর্ডার #${bn(d.orderId)}* — ${d.businessName}`,
    `━━━━━━━━━━━━━━━━━━`,
    `👤 *গ্রাহক:* ${d.customerName}`,
    d.institutionName ? `🏢 *প্রতিষ্ঠান:* ${d.institutionName}${d.contactPerson ? ` (${d.contactPerson})` : ""}` : "",
    `📞 *মোবাইল:* ${d.customerPhone}`,
    d.areaName ? `📍 *এলাকা:* ${d.areaName}` : "",
    locationParts.length ? `🏠 *ঠিকানা:* ${locationParts.join(" • ")}` : "",
    d.lat && d.lng ? `🗺️ *ম্যাপ:* https://www.google.com/maps?q=${d.lat},${d.lng}` : "",
    `──────────────────`,
    `🪣 *পরিমাণ:* ${bn(d.jars)}টি জার${d.empties > 0 ? ` (খালি ফেরত: ${bn(d.empties)}টি)` : ""}`,
    `📅 *ডেলিভারি:* ${fmtDate(d.deliveryDate)} • ${slotLabel}`,
    `💰 *মোট বিল:* ${taka(total)}${d.deliveryCharge > 0 ? ` (সিঁড়ি চার্জ ${taka(d.deliveryCharge)} সহ)` : ""}`,
    d.depositDue > 0 ? `🪙 *জারের জামানত:* ${taka(d.depositDue)} (ডেলিভারির সময়)` : "",
    `💳 *পেমেন্ট:* ${payLabel}`,
    `🏷️ *মাধ্যম:* ${sourceLabel}`,
    d.notes ? `📝 *নোট:* ${d.notes}` : "",
  ].filter(Boolean);

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "").replace(/\/+$/, "");
  if (appUrl) lines.push(`🔗 ড্যাশবোর্ড: ${appUrl}/admin/orders`);

  return lines.join("\n");
}

/** Concise one-paragraph summary stored for the admin dashboard notification item. */
export function formatDashboardOrderSummary(d: OrderNotificationDetails): string {
  const total = d.jars * d.unitPrice + d.deliveryCharge;
  const who = d.institutionName ? `${d.institutionName} (${d.customerName})` : d.customerName;
  const where = [d.areaName, d.address].filter(Boolean).join(" — ");
  return `#${bn(d.orderId)} • ${who} (${d.customerPhone}) • ${bn(d.jars)}টি জার • ${fmtDate(d.deliveryDate)}, ${labelOf(SLOTS, d.slot).split(" ")[0]} • ${taka(total)}${where ? ` • ${where}` : ""}`;
}

/** Short positional parameters for Meta WhatsApp pre-approved utility templates. */
export function buildOrderTemplateParams(d: OrderNotificationDetails): string[] {
  const total = d.jars * d.unitPrice + d.deliveryCharge;
  const who = d.institutionName ? `${d.institutionName} - ${d.customerName}` : d.customerName;
  const addr = [d.areaName, d.address].filter(Boolean).join(", ") || "ঠিকানা উল্লেখ নেই";
  return [
    `#${d.orderId}`,
    `${who} (${d.customerPhone})`,
    `${d.jars} জার — ${fmtDate(d.deliveryDate)} (${labelOf(SLOTS, d.slot).split(" ")[0]})`,
    `${taka(total)}${d.depositDue > 0 ? ` + জামানত ${taka(d.depositDue)}` : ""}`,
    addr,
  ];
}

export function resolveAdminWhatsappTarget(s: Settings, override?: string): string {
  return (override ?? "").trim() || s.adminWhatsapp.trim() || (process.env.ADMIN_WHATSAPP_NUMBER || "").trim();
}

/** Load complete joined order details for notification generation or retry. */
export async function loadOrderNotificationDetails(orderId: number, conn: DbOrTx = db): Promise<OrderNotificationDetails | null> {
  const [row] = await conn
    .select({
      orderId: orders.id,
      deliveryDate: orders.deliveryDate,
      slot: orders.slot,
      jars: orders.jars,
      empties: orders.empties,
      unitPrice: orders.unitPrice,
      deliveryCharge: orders.deliveryCharge,
      depositDue: orders.depositDue,
      orderStatus: orders.status,
      source: orders.source,
      notes: orders.notes,
      createdAt: orders.createdAt,
      customerId: customers.id,
      customerName: customers.name,
      customerPhone: customers.phone,
      institutionName: customers.institutionName,
      contactPerson: customers.contactPerson,
      address: customers.address,
      landmark: customers.landmark,
      areaName: areas.name,
      floor: customers.floor,
      hasLift: customers.hasLift,
      paymentMethod: customers.paymentMethod,
      lat: customers.lat,
      lng: customers.lng,
    })
    .from(orders)
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .leftJoin(areas, eq(customers.areaId, areas.id))
    .where(eq(orders.id, orderId));

  if (!row) return null;
  const s = await getSettings();

  return {
    ...row,
    areaName: row.areaName ?? "",
    businessName: s.businessName,
  };
}

/** Persist both dashboard and pending WhatsApp notification rows atomically inside the order transaction. */
export async function prepareOrderNotificationsTx(
  tx: DbOrTx,
  s: Settings,
  cust: typeof customers.$inferSelect,
  order: typeof orders.$inferSelect,
) {
  let areaName = "";
  if (cust.areaId) {
    const [a] = await tx.select({ name: areas.name }).from(areas).where(eq(areas.id, cust.areaId));
    areaName = a?.name ?? "";
  }

  const details: OrderNotificationDetails = {
    orderId: order.id,
    deliveryDate: order.deliveryDate,
    slot: order.slot,
    jars: order.jars,
    empties: order.empties,
    unitPrice: order.unitPrice,
    deliveryCharge: order.deliveryCharge,
    depositDue: order.depositDue,
    orderStatus: order.status,
    source: order.source,
    notes: order.notes,
    createdAt: order.createdAt,
    customerId: cust.id,
    customerName: cust.name,
    customerPhone: cust.phone,
    institutionName: cust.institutionName,
    contactPerson: cust.contactPerson,
    address: cust.address,
    landmark: cust.landmark,
    areaName,
    floor: cust.floor,
    hasLift: cust.hasLift,
    paymentMethod: cust.paymentMethod,
    lat: cust.lat,
    lng: cust.lng,
    businessName: s.businessName,
  };

  const whatsappTargetRaw = resolveAdminWhatsappTarget(s);
  const whatsappTarget = normalizeWhatsappNumber(whatsappTargetRaw) ?? whatsappTargetRaw;
  const waStatus = getWhatsappPublicStatus();
  const waMsg = formatOrderWhatsappMessage(details);
  const dashMsg = formatDashboardOrderSummary(details);

  const [dashNotif] = await tx
    .insert(orderNotifications)
    .values({
      orderId: order.id,
      channel: "dashboard",
      provider: "internal",
      recipient: "admin-dashboard",
      message: dashMsg,
      status: "unread",
      attempts: 1,
      sentAt: new Date(),
    })
    .returning({ id: orderNotifications.id });

  const [waNotif] = await tx
    .insert(orderNotifications)
    .values({
      orderId: order.id,
      channel: "whatsapp",
      provider: waStatus.configured ? waStatus.provider : "simulated",
      recipient: whatsappTarget,
      message: waMsg,
      status: "pending",
      attempts: 0,
    })
    .returning({ id: orderNotifications.id });

  return {
    details,
    dashboardNotifId: dashNotif.id,
    whatsappNotifId: waNotif.id,
  };
}

/** Dispatch (or retry) WhatsApp notification to the configured admin number and persist attempt audit log. */
export async function dispatchWhatsappForOrder(orderId: number, existingNotifId?: number): Promise<WhatsappSendResult> {
  const [s, details] = await Promise.all([getSettings(), loadOrderNotificationDetails(orderId)]);
  if (!details) {
    return {
      ok: false,
      status: "failed",
      provider: "simulated",
      recipient: "",
      providerMessageId: "",
      error: "অর্ডার পাওয়া যায়নি।",
    };
  }

  const targetRaw = resolveAdminWhatsappTarget(s);
  const message = formatOrderWhatsappMessage(details);

  let row = existingNotifId
    ? (await db.select().from(orderNotifications).where(eq(orderNotifications.id, existingNotifId)))[0]
    : (
        await db
          .select()
          .from(orderNotifications)
          .where(and(eq(orderNotifications.orderId, orderId), eq(orderNotifications.channel, "whatsapp")))
          .orderBy(desc(orderNotifications.id))
          .limit(1)
      )[0];

  if (!row) {
    [row] = await db
      .insert(orderNotifications)
      .values({
        orderId,
        channel: "whatsapp",
        provider: "simulated",
        recipient: normalizeWhatsappNumber(targetRaw) ?? targetRaw,
        message,
        status: "pending",
        attempts: 0,
      })
      .returning();
  }

  if (!s.whatsappEnabled) {
    await db
      .update(orderNotifications)
      .set({
        status: "skipped",
        error: "সেটিংস থেকে স্বয়ংক্রিয় হোয়াটসঅ্যাপ নোটিফিকেশন বন্ধ রাখা হয়েছে।",
        message,
      })
      .where(eq(orderNotifications.id, row.id));
    emitOrderEvent({ type: "notif_updated", orderId, channel: "whatsapp", status: "skipped", at: new Date().toISOString() });
    return {
      ok: false,
      status: "skipped",
      provider: "simulated",
      recipient: targetRaw,
      providerMessageId: "",
      error: "সেটিংস থেকে স্বয়ংক্রিয় হোয়াটসঅ্যাপ নোটিফিকেশন বন্ধ রাখা হয়েছে।",
    };
  }

  if (!targetRaw) {
    const err = "সেটিংস-এ অ্যাডমিন হোয়াটসঅ্যাপ নম্বর যুক্ত করা হয়নি।";
    await db
      .update(orderNotifications)
      .set({
        status: "skipped",
        error: err,
        recipient: "",
        message,
      })
      .where(eq(orderNotifications.id, row.id));
    emitOrderEvent({ type: "notif_updated", orderId, channel: "whatsapp", status: "skipped", at: new Date().toISOString() });
    return {
      ok: false,
      status: "skipped",
      provider: "simulated",
      recipient: "",
      providerMessageId: "",
      error: err,
    };
  }

  const total = details.jars * details.unitPrice + details.deliveryCharge;
  const result = await sendWhatsappMessage({
    to: targetRaw,
    message,
    templateParams: buildOrderTemplateParams(details),
    meta: {
      orderId: details.orderId,
      customerId: details.customerId,
      customerName: details.customerName,
      customerPhone: details.customerPhone,
      jars: details.jars,
      total,
      deliveryDate: details.deliveryDate,
      slot: details.slot,
    },
  });

  await db
    .update(orderNotifications)
    .set({
      provider: result.provider,
      recipient: result.recipient,
      message,
      status: result.status,
      providerMessageId: result.providerMessageId,
      error: result.error,
      attempts: row.attempts + 1,
      sentAt: result.status === "sent" ? new Date() : row.sentAt,
    })
    .where(eq(orderNotifications.id, row.id));

  emitOrderEvent({
    type: "notif_updated",
    orderId,
    channel: "whatsapp",
    status: result.status,
    at: new Date().toISOString(),
  });

  return result;
}

/** Send a live WhatsApp verification message from /admin/settings or /admin/notifications. */
export async function sendTestWhatsappNotification(overrideTarget?: string): Promise<WhatsappSendResult> {
  const s = await getSettings();
  const target = resolveAdminWhatsappTarget(s, overrideTarget);
  const message = [
    `✅ *টেস্ট হোয়াটসঅ্যাপ নোটিফিকেশন* — ${s.businessName}`,
    `আপনার নতুন অর্ডার হোয়াটসঅ্যাপ অ্যালার্ট সিস্টেম সঠিকভাবে কাজ করছে।`,
    `এখন থেকে কোনো গ্রাহক নতুন অর্ডার দিলেই সাথে সাথে সম্পূর্ণ বিবরণ এই নম্বরে চলে আসবে।`,
  ].join("\n");

  return sendWhatsappMessage({
    to: target,
    message,
    templateParams: [
      "TEST",
      s.businessName,
      "টেস্ট নোটিফিকেশন",
      taka(s.defaultPrice),
      "নাচোল",
    ],
    meta: { event: "test_notification" },
  });
}

export type DashboardFeedItem = {
  notifId: number;
  orderId: number;
  notifStatus: string;
  readAt: Date | null;
  createdAt: Date;
  deliveryDate: string;
  slot: string;
  jars: number;
  empties: number;
  unitPrice: number;
  deliveryCharge: number;
  depositDue: number;
  total: number;
  orderStatus: string;
  source: string;
  notes: string;
  customerId: number;
  customerName: string;
  institutionName: string;
  customerPhone: string;
  address: string;
  landmark: string;
  areaName: string;
  floor: number;
  hasLift: boolean;
  paymentMethod: string;
  whatsapp: {
    id: number | null;
    status: string;
    provider: string;
    recipient: string;
    error: string;
    attempts: number;
    sentAt: Date | null;
    shareUrl: string | null;
  };
};

/** Fetch dashboard order notifications enriched with full order details & paired WhatsApp delivery status. */
export async function fetchDashboardFeed(opts?: {
  limit?: number;
  sinceId?: number;
  statusFilter?: string;
}): Promise<DashboardFeedItem[]> {
  const conds: SQL[] = [eq(orderNotifications.channel, "dashboard")];
  if (opts?.sinceId && opts.sinceId > 0) conds.push(gt(orderNotifications.id, opts.sinceId));
  if (opts?.statusFilter === "unread" || opts?.statusFilter === "read") {
    conds.push(eq(orderNotifications.status, opts.statusFilter));
  }

  const [s, dashRows] = await Promise.all([
    getSettings(),
    db
      .select({
        notifId: orderNotifications.id,
        orderId: orderNotifications.orderId,
        notifStatus: orderNotifications.status,
        readAt: orderNotifications.readAt,
        createdAt: orderNotifications.createdAt,
        message: orderNotifications.message,
        deliveryDate: orders.deliveryDate,
        slot: orders.slot,
        jars: orders.jars,
        empties: orders.empties,
        unitPrice: orders.unitPrice,
        deliveryCharge: orders.deliveryCharge,
        depositDue: orders.depositDue,
        orderStatus: orders.status,
        source: orders.source,
        notes: orders.notes,
        customerId: customers.id,
        customerName: customers.name,
        institutionName: customers.institutionName,
        customerPhone: customers.phone,
        address: customers.address,
        landmark: customers.landmark,
        areaName: areas.name,
        floor: customers.floor,
        hasLift: customers.hasLift,
        paymentMethod: customers.paymentMethod,
      })
      .from(orderNotifications)
      .innerJoin(orders, eq(orderNotifications.orderId, orders.id))
      .innerJoin(customers, eq(orders.customerId, customers.id))
      .leftJoin(areas, eq(customers.areaId, areas.id))
      .where(and(...conds))
      .orderBy(desc(orderNotifications.id))
      .limit(opts?.limit ?? 20),
  ]);

  if (dashRows.length === 0) return [];

  const orderIds = dashRows.map((r) => r.orderId);
  const waRows = await db
    .select()
    .from(orderNotifications)
    .where(and(inArray(orderNotifications.orderId, orderIds), eq(orderNotifications.channel, "whatsapp")))
    .orderBy(desc(orderNotifications.id));

  const waByOrder = new Map<number, (typeof waRows)[number]>();
  for (const w of waRows) {
    if (!waByOrder.has(w.orderId)) waByOrder.set(w.orderId, w);
  }

  const adminTarget = resolveAdminWhatsappTarget(s);

  return dashRows.map((r) => {
    const wa = waByOrder.get(r.orderId);
    const total = r.jars * r.unitPrice + r.deliveryCharge;
    const shareTarget = wa?.recipient || adminTarget;
    const shareUrl = wa?.message ? buildWhatsappShareUrl(shareTarget, wa.message) : null;

    return {
      notifId: r.notifId,
      orderId: r.orderId,
      notifStatus: r.notifStatus,
      readAt: r.readAt,
      createdAt: r.createdAt,
      deliveryDate: r.deliveryDate,
      slot: r.slot,
      jars: r.jars,
      empties: r.empties,
      unitPrice: r.unitPrice,
      deliveryCharge: r.deliveryCharge,
      depositDue: r.depositDue,
      total,
      orderStatus: r.orderStatus,
      source: r.source,
      notes: r.notes,
      customerId: r.customerId,
      customerName: r.customerName,
      institutionName: r.institutionName,
      customerPhone: r.customerPhone,
      address: r.address,
      landmark: r.landmark,
      areaName: r.areaName ?? "",
      floor: r.floor,
      hasLift: r.hasLift,
      paymentMethod: r.paymentMethod,
      whatsapp: {
        id: wa?.id ?? null,
        status: wa?.status ?? "skipped",
        provider: wa?.provider ?? "simulated",
        recipient: wa?.recipient ?? adminTarget,
        error: wa?.error ?? "",
        attempts: wa?.attempts ?? 0,
        sentAt: wa?.sentAt ?? null,
        shareUrl,
      },
    };
  });
}

/** Summary notification counters for sidebar badges and KPI cards. */
export async function fetchNotificationCounts() {
  const rows = await db
    .select({
      channel: orderNotifications.channel,
      status: orderNotifications.status,
      n: count(),
    })
    .from(orderNotifications)
    .groupBy(orderNotifications.channel, orderNotifications.status);

  let unreadDashboard = 0;
  let totalDashboard = 0;
  let whatsappSent = 0;
  let whatsappFailed = 0;
  let whatsappPending = 0;
  let whatsappSimulated = 0;

  for (const r of rows) {
    if (r.channel === "dashboard") {
      totalDashboard += r.n;
      if (r.status === "unread") unreadDashboard += r.n;
    } else if (r.channel === "whatsapp") {
      if (r.status === "sent") whatsappSent += r.n;
      else if (r.status === "failed") whatsappFailed += r.n;
      else if (r.status === "pending") whatsappPending += r.n;
      else if (r.status === "simulated") whatsappSimulated += r.n;
    }
  }

  return {
    unreadDashboard,
    totalDashboard,
    whatsappSent,
    whatsappFailed,
    whatsappPending,
    whatsappSimulated,
  };
}
