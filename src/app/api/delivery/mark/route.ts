import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getStaff } from "@/lib/auth";
import { todayDhaka } from "@/lib/constants";
import { markDelivered } from "@/lib/orders";
import { deliveryMarkApiSchema, formatZodErrors } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "অবৈধ JSON তথ্য।" }, { status: 400 });
  }

  const parsed = deliveryMarkApiSchema.safeParse(body);
  if (!parsed.success) {
    const { error, fieldErrors } = formatZodErrors(parsed.error);
    return Response.json({ ok: false, error, fieldErrors }, { status: 400 });
  }
  const d = parsed.data;

  // Delivery staff may only complete orders scheduled up to today.
  const [o] = await db.select({ d: orders.deliveryDate }).from(orders).where(eq(orders.id, d.orderId));
  if (!o) return Response.json({ ok: false, error: "অর্ডার পাওয়া যায়নি।" }, { status: 404 });
  if (staff.role === "delivery" && o.d > todayDhaka()) {
    return Response.json({ ok: false, error: "আগাম তারিখের অর্ডার আজ সম্পন্ন করা যাবে না।" }, { status: 400 });
  }

  const r = await markDelivered({
    orderId: d.orderId,
    jarsDelivered: d.jarsDelivered,
    emptiesCollected: d.emptiesCollected,
    cashCollected: d.cashCollected,
    depositCollected: d.depositCollected,
    staffName: staff.name,
  });
  return Response.json(r, { status: r.ok ? 200 : 400 });
}
