import { and, desc, eq, ilike, isNotNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers, expenses, orders } from "@/db/schema";
import { getStaff } from "@/lib/auth";
import { CUSTOMER_STATUS, CUSTOMER_TYPES, EXPENSE_CATEGORIES, labelOf, ORDER_STATUS, SLOTS, SURVEY_PRICES, todayDhaka } from "@/lib/constants";
import { allBalances } from "@/lib/orders";

export const dynamic = "force-dynamic";

function csv(rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // prevent spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const staff = await getStaff();
  if (!staff || staff.role !== "admin") return new Response("Unauthorized", { status: 401 });
  const { kind } = await ctx.params;
  const url = new URL(req.url);
  const headers = (name: string) => ({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${name}-${todayDhaka()}.csv"`,
  });

  if (kind === "customers") {
    const conds: SQL[] = [];
    const q = url.searchParams.get("q")?.trim();
    if (q) conds.push(or(ilike(customers.name, `%${q}%`), ilike(customers.phone, `%${q}%`), ilike(customers.address, `%${q}%`))!);
    const area = url.searchParams.get("area");
    if (area) conds.push(eq(customers.areaId, Number(area) || 0));
    const type = url.searchParams.get("type");
    if (type) conds.push(eq(customers.type, type));
    const price = url.searchParams.get("price");
    if (price) conds.push(eq(customers.surveyPrice, price));
    const status = url.searchParams.get("status");
    if (status) conds.push(eq(customers.status, status));
    if (url.searchParams.get("filter") === "deletion") conds.push(isNotNull(customers.deletionRequestedAt));
    const [rows, bal] = await Promise.all([
      db.select({ c: customers, area: areas.name }).from(customers).leftJoin(areas, eq(customers.areaId, areas.id)).where(conds.length ? and(...conds) : undefined),
      allBalances(),
    ]);
    const body = csv([
      ["নাম", "মোবাইল", "ধরন", "প্রতিষ্ঠান", "দায়িত্বপ্রাপ্ত", "এলাকা", "ঠিকানা", "তলা", "লিফট", "সাপ্তাহিক জার", "সার্ভে দাম", "চুক্তি দাম", "অবস্থা", "জার আছে", "জামানত", "বকেয়া", "সম্মতির সময়", "নিবন্ধনের তারিখ"],
      ...rows.map(({ c, area }) => {
        const b = bal.get(c.id);
        return [c.name, c.phone, labelOf(CUSTOMER_TYPES, c.type), c.institutionName, c.contactPerson, area, c.address, c.floor, c.hasLift ? "হ্যাঁ" : "না", c.weeklyJars, c.surveyPrice ? labelOf(SURVEY_PRICES, c.surveyPrice) : "", c.pricePerJar, labelOf(CUSTOMER_STATUS, c.status), b?.jarsOut ?? 0, b?.deposit ?? 0, b ? b.billed - b.paid : 0, c.consentAt?.toISOString() ?? "", c.createdAt.toISOString().slice(0, 10)];
      }),
    ]);
    return new Response(body, { headers: headers("customers") });
  }

  if (kind === "orders") {
    const date = url.searchParams.get("date");
    const status = url.searchParams.get("status");
    const conds: SQL[] = [];
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) conds.push(eq(orders.deliveryDate, date));
    if (status && ORDER_STATUS.some((s) => s.value === status)) conds.push(eq(orders.status, status));
    const rows = await db
      .select({ o: orders, name: customers.name, phone: customers.phone, area: areas.name, address: customers.address, floor: customers.floor })
      .from(orders)
      .innerJoin(customers, eq(orders.customerId, customers.id))
      .leftJoin(areas, eq(customers.areaId, areas.id))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(orders.deliveryDate, orders.slot);
    const body = csv([
      ["অর্ডার নং", "তারিখ", "সময়", "গ্রাহক", "মোবাইল", "এলাকা", "ঠিকানা", "তলা", "জার", "দাম/জার", "সিঁড়ি চার্জ", "জামানত", "অবস্থা", "উৎস", "নোট"],
      ...rows.map(({ o, name, phone, area, address, floor }) => [o.id, o.deliveryDate, labelOf(SLOTS, o.slot), name, phone, area, address, floor, o.jars, o.unitPrice, o.deliveryCharge, o.depositDue, labelOf(ORDER_STATUS, o.status), o.source, o.notes]),
    ]);
    return new Response(body, { headers: headers("orders") });
  }

  if (kind === "expenses") {
    const month = url.searchParams.get("month");
    const rows = await db.select().from(expenses).orderBy(desc(expenses.date), desc(expenses.id)).limit(1000);
    const filtered = month && /^\d{4}-\d{2}$/.test(month) ? rows.filter((r) => r.date.startsWith(month)) : rows;
    const body = csv([
      ["তারিখ", "খাত", "টাকা", "নোট"],
      ...filtered.map((r) => [r.date, labelOf(EXPENSE_CATEGORIES, r.category), r.amount, r.note]),
    ]);
    return new Response(body, { headers: headers("expenses") });
  }

  if (kind === "billing") {
    const [list, bal] = await Promise.all([
      db.select({ c: customers, area: areas.name }).from(customers).leftJoin(areas, eq(customers.areaId, areas.id)),
      allBalances(),
    ]);
    const body = csv([
      ["গ্রাহক", "মোবাইল", "এলাকা", "জার আছে", "জামানত", "মোট বিল", "পরিশোধিত", "বকেয়া"],
      ...list
        .map(({ c, area }) => {
          const b = bal.get(c.id);
          const due = b ? b.billed - b.paid : 0;
          return { c, area, b, due };
        })
        .filter((x) => x.due > 0 || (x.b?.jarsOut ?? 0) > 0)
        .sort((a, b) => b.due - a.due)
        .map(({ c, area, b, due }) => [c.name, c.phone, area ?? "", b?.jarsOut ?? 0, b?.deposit ?? 0, b?.billed ?? 0, b?.paid ?? 0, due]),
    ]);
    return new Response(body, { headers: headers("billing-dues") });
  }

  return new Response("Not found", { status: 404 });
}
