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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";

  if (action === "mark_read") {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return Response.json({ ok: false, error: "Invalid notification id" }, { status: 400 });
    }
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.id, id), eq(orderNotifications.channel, "dashboard")));
    revalidatePath("/admin", "layout");
    revalidatePath("/admin");
    revalidatePath("/admin/notifications");
    return Response.json({ ok: true });
  }

  if (action === "mark_all_read") {
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread")));
    revalidatePath("/admin", "layout");
    revalidatePath("/admin");
    revalidatePath("/admin/notifications");
    return Response.json({ ok: true });
  }

  if (action === "confirm_order") {
    const orderId = Number(body.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return Response.json({ ok: false, error: "Invalid order id" }, { status: 400 });
    }
    await db.update(orders).set({ status: "confirmed" }).where(and(eq(orders.id, orderId), eq(orders.status, "new")));
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.orderId, orderId), eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread")));
    revalidatePath("/admin", "layout");
    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/notifications");
    return Response.json({ ok: true });
  }

  if (action === "retry_whatsapp") {
    const orderId = Number(body.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return Response.json({ ok: false, error: "Invalid order id" }, { status: 400 });
    }
    const result = await dispatchWhatsappForOrder(orderId);
    revalidatePath("/admin", "layout");
    revalidatePath("/admin");
    revalidatePath("/admin/notifications");
    return Response.json({ ok: result.ok, result }, { status: result.status === "failed" ? 502 : 200 });
  }

  return Response.json({ ok: false, error: "Unknown action" }, { status: 400 });
}
