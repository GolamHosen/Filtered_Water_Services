import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { orderNotifications, orders } from "@/db/schema";
import { getStaff } from "@/lib/auth";
import {
  dispatchWhatsappForOrder,
  fetchDashboardFeed,
  fetchNotificationCounts,
} from "@/lib/order-notifications";
import { formatZodErrors, notificationActionApiSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Fetch live admin order notifications and unread counters. */
export async function GET(request: NextRequest) {
  const staff = await getStaff();
  if (!staff || staff.role !== "admin") {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const sinceIdRaw = Number(sp.get("sinceId") ?? "0");
  const limitRaw = Number(sp.get("limit") ?? "15");
  const sinceId = Number.isInteger(sinceIdRaw) && sinceIdRaw > 0 ? sinceIdRaw : undefined;
  const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(limitRaw, 50)) : 15;

  const [counts, notifications] = await Promise.all([
    fetchNotificationCounts(),
    fetchDashboardFeed({ limit, sinceId }),
  ]);

  return Response.json({
    unreadCount: counts.unreadDashboard,
    whatsappFailed: counts.whatsappFailed,
    notifications,
  });
}

/** Handle quick actions from the live admin notification header/feed. */
export async function POST(request: Request) {
  const staff = await getStaff();
  if (!staff || staff.role !== "admin") {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = notificationActionApiSchema.safeParse(body);
  if (!parsed.success) {
    const { error, fieldErrors } = formatZodErrors(parsed.error);
    return Response.json({ ok: false, error, fieldErrors }, { status: 400 });
  }
  const payload = parsed.data;

  if (payload.action === "mark_read") {
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.id, payload.id), eq(orderNotifications.channel, "dashboard")));
    revalidatePath("/admin", "layout");
    revalidatePath("/admin");
    revalidatePath("/admin/notifications");
    return Response.json({ ok: true });
  }

  if (payload.action === "mark_all_read") {
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread")));
    revalidatePath("/admin", "layout");
    revalidatePath("/admin");
    revalidatePath("/admin/notifications");
    return Response.json({ ok: true });
  }

  if (payload.action === "confirm_order") {
    await db.update(orders).set({ status: "confirmed" }).where(and(eq(orders.id, payload.orderId), eq(orders.status, "new")));
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.orderId, payload.orderId), eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread")));
    revalidatePath("/admin", "layout");
    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/notifications");
    return Response.json({ ok: true });
  }

  const result = await dispatchWhatsappForOrder(payload.orderId);
  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/notifications");
  return Response.json({ ok: result.ok, result }, { status: result.status === "failed" ? 502 : 200 });
}
