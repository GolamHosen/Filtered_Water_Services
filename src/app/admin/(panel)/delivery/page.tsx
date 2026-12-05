import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers, orders } from "@/db/schema";
import { PageTitle } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { fmtDate, labelOf, SLOTS, todayDhaka } from "@/lib/constants";
import { allBalances } from "@/lib/orders";
import { DeliveryBoard, type DeliveryRow } from "./board";

export const dynamic = "force-dynamic";

export default async function DeliveryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const today = todayDhaka();
  // delivery staff only ever see today's route; admins may browse other dates
  const date = staff.role === "admin" && sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;

  const [list, bal] = await Promise.all([
    db
      .select({ o: orders, c: customers, area: areas.name })
      .from(orders)
      .innerJoin(customers, eq(orders.customerId, customers.id))
      .leftJoin(areas, eq(customers.areaId, areas.id))
      .where(and(eq(orders.deliveryDate, date), ne(orders.status, "cancelled")))
      .orderBy(areas.deliveryOrder, orders.slot, orders.id),
    allBalances(),
  ]);

  const rows: DeliveryRow[] = list.map(({ o, c, area }) => {
    const b = bal.get(c.id);
    return {
      id: o.id,
      name: c.institutionName ? `${c.institutionName} (${c.name})` : c.name,
      phone: c.phone,
      area: area ?? "",
      address: [c.address, c.landmark].filter(Boolean).join(" — "),
      floor: c.floor,
      hasLift: c.hasLift,
      lat: c.lat,
      lng: c.lng,
      jars: o.jars,
      empties: o.empties,
      slot: o.slot,
      slotLabel: labelOf(SLOTS, o.slot),
      notes: o.notes,
      total: o.jars * o.unitPrice + o.deliveryCharge,
      depositDue: o.depositDue,
      jarsOut: b?.jarsOut ?? 0,
      due: b ? Math.max(0, b.billed - b.paid) : 0,
      status: o.status,
    };
  });

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="আজকের ডেলিভারি রুট" sub={`${fmtDate(date)} • এলাকা অনুযায়ী সাজানো`} />
      {staff.role === "admin" && (
        <form className="mb-4 flex items-end gap-2">
          <input type="date" name="date" defaultValue={date} className="input !w-auto" />
          <button className="btn btn-ghost">তারিখ বদলান</button>
        </form>
      )}
      <DeliveryBoard key={date} rows={rows} />
    </div>
  );
}
