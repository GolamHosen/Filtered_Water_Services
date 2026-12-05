import Link from "next/link";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers, orders } from "@/db/schema";
import { bn, fmtDate, labelOf, ORDER_STATUS, SLOTS, taka, toneOf } from "@/lib/constants";
import { setOrderStatus } from "@/app/admin/(panel)/actions";
import { Badge, Table } from "@/components/ui";

export async function fetchOrders(where?: SQL, opts?: { latestFirst?: boolean; limit?: number }) {
  const q = db
    .select({
      id: orders.id,
      date: orders.deliveryDate,
      slot: orders.slot,
      jars: orders.jars,
      unitPrice: orders.unitPrice,
      deliveryCharge: orders.deliveryCharge,
      depositDue: orders.depositDue,
      status: orders.status,
      source: orders.source,
      notes: orders.notes,
      customerId: customers.id,
      name: customers.name,
      phone: customers.phone,
      floor: customers.floor,
      hasLift: customers.hasLift,
      area: areas.name,
    })
    .from(orders)
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .leftJoin(areas, eq(customers.areaId, areas.id))
    .where(where ? and(where) : undefined)
    .orderBy(
      ...(opts?.latestFirst
        ? [desc(orders.deliveryDate), desc(orders.id)]
        : [orders.deliveryDate, orders.slot, areas.deliveryOrder, orders.id]),
    );
  return opts?.limit ? q.limit(opts.limit) : q;
}

type Row = Awaited<ReturnType<typeof fetchOrders>>[number];

const SOURCE: Record<string, string> = { web: "ওয়েব", phone: "ফোন", staff: "স্টাফ", subscription: "নিয়মিত" };

export function OrdersTable({ rows, showDate = false }: { rows: Row[]; showDate?: boolean }) {
  return (
    <Table
      head={[...(showDate ? ["তারিখ"] : []), "গ্রাহক", "মোবাইল", "এলাকা", "তলা", "জার", "সময়", "বিল", "উৎস", "অবস্থা", "অ্যাকশন"]}
      empty={rows.length === 0 ? "কোনো অর্ডার নেই।" : undefined}
    >
      {rows.map((r) => (
        <tr key={r.id}>
          {showDate && <td className="td">{fmtDate(r.date)}</td>}
          <td className="td">
            <Link href={`/admin/customers/${r.customerId}`} className="font-semibold text-sky-800 underline">
              {r.name}
            </Link>
            {r.notes && <p className="max-w-52 whitespace-normal text-xs text-slate-500">📝 {r.notes}</p>}
          </td>
          <td className="td">
            <a href={`tel:${r.phone}`} className="text-sky-700 underline">
              {bn(r.phone)}
            </a>
          </td>
          <td className="td max-w-40 whitespace-normal">{r.area ?? "—"}</td>
          <td className="td">
            {bn(r.floor)}
            {r.hasLift ? " (লিফট)" : ""}
          </td>
          <td className="td font-bold">{bn(r.jars)}</td>
          <td className="td">{labelOf(SLOTS, r.slot).split(" ")[0]}</td>
          <td className="td">
            {taka(r.jars * r.unitPrice + r.deliveryCharge)}
            {r.depositDue > 0 && <p className="text-xs text-amber-700">জামানত {taka(r.depositDue)}</p>}
          </td>
          <td className="td">{SOURCE[r.source] ?? r.source}</td>
          <td className="td">
            <Badge tone={toneOf(ORDER_STATUS, r.status)}>{labelOf(ORDER_STATUS, r.status)}</Badge>
          </td>
          <td className="td">
            <div className="flex flex-wrap gap-1.5">
              {r.status === "new" && (
                <form action={setOrderStatus.bind(null, r.id, "confirmed")}>
                  <button className="btn btn-primary btn-sm">নিশ্চিত</button>
                </form>
              )}
              {(r.status === "new" || r.status === "confirmed") && (
                <form action={setOrderStatus.bind(null, r.id, "cancelled")}>
                  <button className="btn btn-ghost btn-sm text-red-700">বাতিল</button>
                </form>
              )}
              {r.status === "cancelled" && (
                <form action={setOrderStatus.bind(null, r.id, "confirmed")}>
                  <button className="btn btn-ghost btn-sm">পুনরায় চালু</button>
                </form>
              )}
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}
