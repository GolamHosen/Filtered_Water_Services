import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getStaff } from "@/lib/auth";
import { markDelivered } from "@/lib/orders";
import { todayDhaka } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "bad json" }, { status: 400 });
  }
  const n = (k: string) => {
    const v = Number(body[k]);
    return Number.isFinite(v) ? v : 0;
  };
  const orderId = n("orderId");
  if (!Number.isInteger(orderId) || orderId < 1) return Response.json({ ok: false, error: "bad order" }, { status: 400 });

  // Delivery staff may only complete orders scheduled up to today.
  const [o] = await db.select({ d: orders.deliveryDate }).from(orders).where(eq(orders.id, orderId));
  if (!o) return Response.json({ ok: false, error: "not found" }, { status: 404 });
  if (staff.role === "delivery" && o.d > todayDhaka()) return Response.json({ ok: false, error: "future order" }, { status: 400 });

  const r = await markDelivered({
    orderId,
    jarsDelivered: n("jarsDelivered"),
    emptiesCollected: n("emptiesCollected"),
    cashCollected: n("cashCollected"),
    depositCollected: n("depositCollected"),
    staffName: staff.name,
  });
  return Response.json(r, { status: r.ok ? 200 : 400 });
}
