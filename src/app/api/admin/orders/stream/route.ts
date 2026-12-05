import { and, count, desc, eq, gt } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { orderNotifications } from "@/db/schema";
import { getStaff } from "@/lib/auth";
import { subscribeOrderEvents, type OrderRealtimeEvent } from "@/lib/order-events";
import { fetchDashboardFeed } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";

const encoder = new TextEncoder();

function sseFrame(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/** Real-time Server-Sent Events stream of new customer orders and WhatsApp status updates for admins. */
export async function GET(request: NextRequest) {
  const staff = await getStaff();
  if (!staff || staff.role !== "admin") {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const afterParam = Number(request.nextUrl.searchParams.get("afterId") ?? "0");
  const [[latestRow], [unreadRow]] = await Promise.all([
    db
      .select({ id: orderNotifications.id })
      .from(orderNotifications)
      .where(eq(orderNotifications.channel, "dashboard"))
      .orderBy(desc(orderNotifications.id))
      .limit(1),
    db
      .select({ n: count() })
      .from(orderNotifications)
      .where(and(eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread"))),
  ]);

  let lastNotifId = Number.isInteger(afterParam) && afterParam > 0 ? afterParam : (latestRow?.id ?? 0);

  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let syncing = false;

      const send = (event: string, payload: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(sseFrame(event, payload));
        } catch {
          closed = true;
          cleanup();
        }
      };

      const syncNewFromDb = async () => {
        if (closed || syncing) return;
        syncing = true;
        try {
          const fresh = await fetchDashboardFeed({ sinceId: lastNotifId, limit: 15 });
          if (fresh.length > 0) {
            // Deliver oldest-first so client prepends in chronological order
            const ordered = [...fresh].reverse();
            lastNotifId = Math.max(lastNotifId, ...fresh.map((x) => x.notifId));
            send("new_order", { items: ordered, latestNotifId: lastNotifId });
          }
        } catch {
          // Transient DB errors are ignored; next tick retries.
        } finally {
          syncing = false;
        }
      };

      send("connected", { latestNotifId: latestRow?.id ?? 0, unreadCount: unreadRow?.n ?? 0 });

      // Catch up immediately if the client supplied an older afterId on reconnect.
      if (Number.isInteger(afterParam) && afterParam > 0 && (latestRow?.id ?? 0) > afterParam) {
        void syncNewFromDb();
      }

      const unsubscribe = subscribeOrderEvents((evt: OrderRealtimeEvent) => {
        if (closed) return;
        if (evt.type === "new_order") {
          void syncNewFromDb();
        } else if (evt.type === "notif_updated") {
          send("notif_updated", evt);
        }
      });

      // Fallback cross-process DB check every 5s while stream stays open.
      const dbPoll = setInterval(() => {
        if (closed) return;
        void (async () => {
          try {
            const [newer] = await db
              .select({ id: orderNotifications.id })
              .from(orderNotifications)
              .where(and(eq(orderNotifications.channel, "dashboard"), gt(orderNotifications.id, lastNotifId)))
              .limit(1);
            if (newer) await syncNewFromDb();
          } catch {
            // Ignore transient poll errors
          }
        })();
      }, 5000);

      const ping = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
          cleanup();
        }
      }, 20000);

      cleanup = () => {
        closed = true;
        unsubscribe();
        clearInterval(dbPoll);
        clearInterval(ping);
      };

      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
