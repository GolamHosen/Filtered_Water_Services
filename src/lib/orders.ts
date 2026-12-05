import { and, eq, inArray, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers, deliveries, jarLedger, orders, payments, subscriptions } from "@/db/schema";
import { addDays, bn, CUSTOMER_TYPES, dhakaHour, FREQUENCIES, fmtDate, fmtDay, INSTITUTION_TYPES, labelOf, PAYMENT_METHODS, SLOTS, taka, todayDhaka } from "@/lib/constants";
import { emitOrderEvent } from "@/lib/order-events";
import { dispatchWhatsappForOrder, prepareOrderNotificationsTx } from "@/lib/order-notifications";
import { dailyCap, getSettings, type Settings } from "@/lib/settings";
import { sendSms } from "@/lib/sms";

type DbConn = Pick<typeof db, "select">;

export async function getBooked(date: string, conn: DbConn = db) {
  const [r] = await conn
    .select({ n: sql<number>`coalesce(sum(${orders.jars}),0)::int` })
    .from(orders)
    .where(and(eq(orders.deliveryDate, date), ne(orders.status, "cancelled")));
  return r.n;
}

export type CapacityInfo = {
  date: string;
  cap: number;
  booked: number;
  remaining: number;
  closed: "past" | "cutoff" | null;
};

export async function capacityInfo(date: string): Promise<CapacityInfo> {
  const s = await getSettings();
  const cap = dailyCap(s);
  const booked = await getBooked(date);
  const today = todayDhaka();
  let closed: CapacityInfo["closed"] = null;
  if (date < today) closed = "past";
  else if (date === today && dhakaHour() >= s.sameDayCutoffHour) closed = "cutoff";
  return { date, cap, booked, remaining: Math.max(0, cap - booked), closed };
}

export type DayChipOption = { date: string; label: string; remaining: number; closed: boolean };

export async function upcomingDays(count = 8): Promise<DayChipOption[]> {
  const today = todayDhaka();
  const list = await Promise.all(Array.from({ length: count }, (_, i) => capacityInfo(addDays(today, i))));
  return list.map((d, i) => ({
    date: d.date,
    label: i === 0 ? "আজ" : i === 1 ? "আগামীকাল" : fmtDay(d.date),
    remaining: d.remaining,
    closed: d.closed !== null,
  }));
}

export async function jarBalance(customerId: number, conn: DbConn = db) {
  const [r] = await conn
    .select({
      out: sql<number>`coalesce(sum(${jarLedger.change}),0)::int`,
      deposit: sql<number>`coalesce(sum(${jarLedger.depositAmount}),0)::int`,
    })
    .from(jarLedger)
    .where(eq(jarLedger.customerId, customerId));
  return r;
}

export async function customerMoney(customerId: number) {
  const [b] = await db
    .select({
      billed: sql<number>`coalesce(sum(${orders.jars} * ${orders.unitPrice} + ${orders.deliveryCharge}),0)::int`,
    })
    .from(orders)
    .where(and(eq(orders.customerId, customerId), eq(orders.status, "delivered")));
  const [p] = await db
    .select({ paid: sql<number>`coalesce(sum(${payments.amount}),0)::int` })
    .from(payments)
    .where(and(eq(payments.customerId, customerId), eq(payments.status, "verified")));
  return { billed: b.billed, paid: p.paid, due: b.billed - p.paid };
}

/** Balances for every customer (jars out, deposit held, billed, paid). */
export async function allBalances() {
  const map = new Map<number, { jarsOut: number; deposit: number; billed: number; paid: number }>();
  const get = (id: number) => {
    let v = map.get(id);
    if (!v) {
      v = { jarsOut: 0, deposit: 0, billed: 0, paid: 0 };
      map.set(id, v);
    }
    return v;
  };
  const l = await db
    .select({
      id: jarLedger.customerId,
      out: sql<number>`sum(${jarLedger.change})::int`,
      dep: sql<number>`sum(${jarLedger.depositAmount})::int`,
    })
    .from(jarLedger)
    .groupBy(jarLedger.customerId);
  for (const r of l) {
    get(r.id).jarsOut = r.out;
    get(r.id).deposit = r.dep;
  }
  const b = await db
    .select({
      id: orders.customerId,
      billed: sql<number>`sum(${orders.jars} * ${orders.unitPrice} + ${orders.deliveryCharge})::int`,
    })
    .from(orders)
    .where(eq(orders.status, "delivered"))
    .groupBy(orders.customerId);
  for (const r of b) get(r.id).billed = r.billed;
  const p = await db
    .select({ id: payments.customerId, paid: sql<number>`sum(${payments.amount})::int` })
    .from(payments)
    .where(eq(payments.status, "verified"))
    .groupBy(payments.customerId);
  for (const r of p) get(r.id).paid = r.paid;
  return map;
}

export type PlaceOrderInput = {
  customerId: number;
  date: string;
  slot: string;
  jars: number;
  empties: number;
  notes: string;
  source: "web" | "phone" | "staff" | "subscription";
  staff: boolean; // staff may override limits
  force?: boolean;
  subscriptionId?: number;
};

export type PlaceOrderResult =
  | { ok: true; orderId: number; total: number; depositDue: number }
  | { ok: false; error: string };

type TxConn = Parameters<Parameters<typeof db.transaction>[0]>[0];
type CustomerRow = typeof customers.$inferSelect;

function validateOrderBasics(s: Settings, input: { date: string; slot: string; jars: number; staff: boolean }): string | null {
  const jars = Math.floor(input.jars);
  if (!input.staff && !s.ordersOpen) {
    return "এখনও অর্ডার নেওয়া শুরু হয়নি। এটি একটি পরিকল্পিত সেবা — আপাতত শুধু নিবন্ধন করুন।";
  }
  if (!Number.isFinite(jars) || jars < 1 || jars > 50) return "জারের সংখ্যা ১ থেকে ৫০ এর মধ্যে দিন।";
  if (!SLOTS.some((x) => x.value === input.slot)) return "ডেলিভারির সময় বেছে নিন।";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return "তারিখ সঠিক নয়।";
  const today = todayDhaka();
  if (input.date < today) return "অতীতের তারিখে অর্ডার করা যাবে না।";
  if (input.date > addDays(today, 45)) return "৪৫ দিনের বেশি আগে অর্ডার করা যাবে না।";
  return null;
}

async function checkSlotAndCapacityTx(
  tx: TxConn,
  s: Settings,
  input: { date: string; jars: number; staff: boolean; force?: boolean },
): Promise<string | null> {
  const force = input.staff && input.force;
  if (force) return null;
  const today = todayDhaka();
  if (input.date === today && dhakaHour() >= s.sameDayCutoffHour && !input.staff) {
    return "আজকের অর্ডারের সময় শেষ। অনুগ্রহ করে আগামীকাল বা পরের দিন বেছে নিন।";
  }
  const cap = dailyCap(s);
  const booked = await getBooked(input.date, tx);
  if (booked + input.jars > cap) {
    const left = Math.max(0, cap - booked);
    return left === 0
      ? `${fmtDate(input.date)} তারিখে আর জার নেই (দৈনিক সীমা পূর্ণ)। অন্য দিন বেছে নিন।`
      : `${fmtDate(input.date)} তারিখে মাত্র ${bn(left)}টি জার বাকি আছে।`;
  }
  return null;
}

type NotifyMeta = {
  dashboardNotifId: number;
  whatsappNotifId: number;
  orderId: number;
  customerPhone: string;
  customerName: string;
  jars: number;
  date: string;
  slotLabel: string;
  total: number;
  depositDue: number;
  createdAt: Date;
};

type TxInsertResult =
  | { ok: true; orderId: number; total: number; depositDue: number; notify: NotifyMeta }
  | { ok: false; error: string };

async function finalizeOrderNotifications(s: Settings, n: NotifyMeta) {
  emitOrderEvent({
    type: "new_order",
    notifId: n.dashboardNotifId,
    orderId: n.orderId,
    at: n.createdAt.toISOString(),
  });

  await Promise.allSettled([
    dispatchWhatsappForOrder(n.orderId, n.whatsappNotifId),
    sendSms(
      n.customerPhone,
      `অর্ডার গৃহীত: ${bn(n.jars)}টি জার, ${fmtDate(n.date)}, ${n.slotLabel}। মোট ${taka(n.total)}${n.depositDue ? ` (+জামানত ${taka(n.depositDue)})` : ""}। ধন্যবাদ।`,
      "order_confirm",
    ),
    s.adminPhone
      ? sendSms(
          s.adminPhone,
          `নতুন অর্ডার: ${n.customerName} (${n.customerPhone}) — ${bn(n.jars)}টি জার, ${fmtDate(n.date)}, ${n.slotLabel}`,
          "order_alert",
        )
      : Promise.resolve(true),
  ]);
}

async function insertOrderForCustomerTx(
  tx: TxConn,
  s: Settings,
  cust: CustomerRow,
  input: Omit<PlaceOrderInput, "customerId">,
): Promise<TxInsertResult> {
  const jars = Math.floor(input.jars);
  const force = input.staff && input.force;
  const bal = await jarBalance(cust.id, tx);
  const empties = Math.max(0, Math.min(Math.floor(input.empties || 0), Math.max(bal.out, 0)));
  const outAfter = Math.max(0, bal.out + jars - empties);
  if (!force && outAfter > s.maxJarsOut) {
    return {
      ok: false,
      error: `একজন গ্রাহকের কাছে সর্বোচ্চ ${bn(s.maxJarsOut)}টি জার থাকতে পারে। আপনার কাছে এখন ${bn(bal.out)}টি আছে — খালি জার ফেরত দিন বা কম জার অর্ডার করুন।`,
    };
  }

  const unitPrice = cust.pricePerJar ?? s.defaultPrice;
  const stairs = !cust.hasLift && cust.floor >= s.stairFromFloor ? s.stairChargePerJar * jars : 0;
  const depositedJars = s.depositPerJar > 0 ? Math.floor(bal.deposit / s.depositPerJar) : 0;
  const depositDue = s.depositPerJar > 0 ? Math.max(0, outAfter - depositedJars) * s.depositPerJar : 0;

  const [o] = await tx
    .insert(orders)
    .values({
      customerId: cust.id,
      deliveryDate: input.date,
      slot: input.slot,
      jars,
      empties,
      unitPrice,
      deliveryCharge: stairs,
      depositDue,
      status: input.source === "staff" || input.source === "phone" ? "confirmed" : "new",
      source: input.source,
      notes: input.notes.slice(0, 500),
      subscriptionId: input.subscriptionId,
    })
    .returning();

  if (cust.status !== "active") await tx.update(customers).set({ status: "active" }).where(eq(customers.id, cust.id));

  const prepared = await prepareOrderNotificationsTx(tx, s, cust, o);
  const total = unitPrice * jars + stairs;
  const slotLabel = labelOf(SLOTS, input.slot);

  return {
    ok: true,
    orderId: o.id,
    total,
    depositDue,
    notify: {
      dashboardNotifId: prepared.dashboardNotifId,
      whatsappNotifId: prepared.whatsappNotifId,
      orderId: o.id,
      customerPhone: cust.phone,
      customerName: cust.name,
      jars,
      date: input.date,
      slotLabel,
      total,
      depositDue,
      createdAt: o.createdAt,
    },
  };
}

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const s = await getSettings();
  const jars = Math.floor(input.jars);
  const basicErr = validateOrderBasics(s, { ...input, jars });
  if (basicErr) return { ok: false, error: basicErr };

  const [cust] = await db.select().from(customers).where(eq(customers.id, input.customerId));
  if (!cust) return { ok: false, error: "গ্রাহক পাওয়া যায়নি।" };

  const txRes = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7001)`);
    const capErr = await checkSlotAndCapacityTx(tx, s, { ...input, jars });
    if (capErr) return { ok: false, error: capErr } as const;
    return insertOrderForCustomerTx(tx, s, cust, { ...input, jars });
  });

  if (!txRes.ok) return txRes;
  await finalizeOrderNotifications(s, txRes.notify);
  return { ok: true, orderId: txRes.orderId, total: txRes.total, depositDue: txRes.depositDue };
}

export type DirectOrderInput = {
  mode: "new" | "existing";
  phone: string;
  newCustomer?: {
    name: string;
    type: string;
    institutionName: string;
    contactPerson: string;
    areaId: number;
    address: string;
    floor: number;
    hasLift: boolean;
    paymentMethod: string;
    consent: boolean;
  };
  date: string;
  slot: string;
  jars: number;
  empties: number;
  notes: string;
};

export type DirectOrderResult =
  | { ok: true; orderId: number; total: number; depositDue: number; createdCustomer: boolean }
  | { ok: false; error: string; existingPhone?: boolean; missingPhone?: boolean };

/** Direct customer checkout without OTP: creates a new customer (if needed) and places an order atomically. */
export async function placeDirectOrder(input: DirectOrderInput): Promise<DirectOrderResult> {
  const s = await getSettings();
  const jars = Math.floor(input.jars);
  const basicErr = validateOrderBasics(s, { date: input.date, slot: input.slot, jars, staff: false });
  if (basicErr) return { ok: false, error: basicErr };

  if (input.mode === "new") {
    const nc = input.newCustomer;
    if (!nc) return { ok: false, error: "গ্রাহকের তথ্য দিন।" };
    if (nc.name.length < 2) return { ok: false, error: "আপনার নাম লিখুন।" };
    if (!CUSTOMER_TYPES.some((t) => t.value === nc.type)) return { ok: false, error: "গ্রাহকের ধরন বেছে নিন।" };
    if (INSTITUTION_TYPES.includes(nc.type) && (!nc.institutionName || !nc.contactPerson)) {
      return { ok: false, error: "প্রতিষ্ঠানের নাম ও দায়িত্বপ্রাপ্ত ব্যক্তির নাম দিন।" };
    }
    if (!nc.areaId) return { ok: false, error: "এলাকা/মহল্লা বেছে নিন।" };
    if (nc.address.length < 3) return { ok: false, error: "বিস্তারিত ঠিকানা ও কাছের পরিচিত স্থান লিখুন।" };
    if (!nc.consent) return { ok: false, error: "চালিয়ে যেতে তথ্য ব্যবহারের সম্মতি দিতে হবে।" };
  }

  const txRes = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7001)`);
    const capErr = await checkSlotAndCapacityTx(tx, s, { date: input.date, jars, staff: false });
    if (capErr) return { ok: false, error: capErr } as const;

    const [existing] = await tx.select().from(customers).where(eq(customers.phone, input.phone));

    if (input.mode === "existing") {
      if (!existing || existing.phone.startsWith("deleted-")) {
        return {
          ok: false,
          missingPhone: true,
          error: "এই নম্বরে কোনো নিবন্ধিত গ্রাহক পাওয়া যায়নি। প্রথমবার হলে 'নতুন গ্রাহক' বেছে নাম ও ঠিকানা দিন।",
        } as const;
      }
      const res = await insertOrderForCustomerTx(tx, s, existing, {
        date: input.date,
        slot: input.slot,
        jars,
        empties: input.empties,
        notes: input.notes,
        source: "web",
        staff: false,
      });
      return res.ok ? { ...res, createdCustomer: false } : res;
    }

    if (existing) {
      return {
        ok: false,
        existingPhone: true,
        error: "এই মোবাইল নম্বরটি আগেই নিবন্ধিত আছে। ওপরে 'আগে নিবন্ধিত গ্রাহক' বেছে নিয়ে শুধু মোবাইল নম্বর দিয়ে অর্ডার দিন।",
      } as const;
    }

    const nc = input.newCustomer!;
    const [area] = await tx.select({ id: areas.id }).from(areas).where(eq(areas.id, nc.areaId));
    if (!area) return { ok: false, error: "এলাকা সঠিক নয়।" } as const;
    if (jars > s.maxJarsOut) {
      return {
        ok: false,
        error: `একজন গ্রাহকের কাছে সর্বোচ্চ ${bn(s.maxJarsOut)}টি জার থাকতে পারে।`,
      } as const;
    }

    const isInst = INSTITUTION_TYPES.includes(nc.type);
    const [created] = await tx
      .insert(customers)
      .values({
        name: nc.name,
        phone: input.phone,
        type: nc.type,
        institutionName: isInst ? nc.institutionName : "",
        contactPerson: isInst ? nc.contactPerson : "",
        areaId: nc.areaId,
        address: nc.address,
        floor: Math.max(0, Math.min(nc.floor, 60)),
        hasLift: nc.hasLift,
        weeklyJars: Math.min(jars * 2, 500),
        paymentMethod: PAYMENT_METHODS.some((p) => p.value === nc.paymentMethod) ? nc.paymentMethod : "cash",
        consentAt: new Date(),
        source: "web",
        status: "active",
      })
      .returning();

    const res = await insertOrderForCustomerTx(tx, s, created, {
      date: input.date,
      slot: input.slot,
      jars,
      empties: 0,
      notes: input.notes,
      source: "web",
      staff: false,
    });
    return res.ok ? { ...res, createdCustomer: true } : res;
  });

  if (!txRes.ok) return txRes;
  await finalizeOrderNotifications(s, txRes.notify);
  return {
    ok: true,
    orderId: txRes.orderId,
    total: txRes.total,
    depositDue: txRes.depositDue,
    createdCustomer: txRes.createdCustomer,
  };
}

export type DeliveryInput = {
  orderId: number;
  jarsDelivered: number;
  emptiesCollected: number;
  cashCollected: number;
  depositCollected: number;
  staffName: string;
};

export async function markDelivered(input: DeliveryInput): Promise<{ ok: boolean; error?: string; already?: boolean }> {
  const today = todayDhaka();
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, input.orderId)).for("update");
    if (!o) return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
    if (o.status === "delivered") return { ok: true, already: true };
    if (o.status === "cancelled") return { ok: false, error: "অর্ডারটি বাতিল" };

    const jars = Math.max(0, Math.min(Math.floor(input.jarsDelivered), 100));
    const empties = Math.max(0, Math.min(Math.floor(input.emptiesCollected), 100));
    const cash = Math.max(0, Math.floor(input.cashCollected));
    const deposit = Math.max(0, Math.min(Math.floor(input.depositCollected), cash));

    await tx.insert(deliveries).values({
      orderId: o.id,
      staffName: input.staffName,
      jarsDelivered: jars,
      emptiesCollected: empties,
      cashCollected: cash,
      depositCollected: deposit,
    });
    await tx.update(orders).set({ status: "delivered", jars }).where(eq(orders.id, o.id));

    const entries: (typeof jarLedger.$inferInsert)[] = [];
    if (jars > 0 || deposit > 0)
      entries.push({ customerId: o.customerId, change: jars, reason: "issue", depositAmount: deposit, date: today, orderId: o.id });
    if (empties > 0)
      entries.push({ customerId: o.customerId, change: -empties, reason: "return", depositAmount: 0, date: today, orderId: o.id });
    if (entries.length) await tx.insert(jarLedger).values(entries);

    const waterCash = cash - deposit;
    if (waterCash > 0) {
      await tx.insert(payments).values({
        customerId: o.customerId,
        orderId: o.id,
        amount: waterCash,
        method: "cash",
        date: today,
        status: "verified",
        note: `ডেলিভারিতে নগদ (${input.staffName || "স্টাফ"})`,
      });
    }
    return { ok: true };
  });
}

/** Create orders for active, un-paused subscriptions up to (and including) `until`. */
export async function generateSubscriptionOrders(until: string) {
  const today = todayDhaka();
  const subs = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.active, true), lte(subscriptions.nextDate, until)));
  let created = 0;
  for (const sub of subs) {
    const days = FREQUENCIES.find((f) => f.value === sub.frequency)?.days ?? 7;
    let next = sub.nextDate;
    let guard = 0;
    while (next <= until && guard++ < 60) {
      const paused = sub.pausedUntil && next <= sub.pausedUntil;
      if (!paused && next >= today) {
        const exists = await db
          .select({ id: orders.id })
          .from(orders)
          .where(and(eq(orders.subscriptionId, sub.id), eq(orders.deliveryDate, next)));
        if (exists.length === 0) {
          const r = await placeOrder({
            customerId: sub.customerId,
            date: next,
            slot: sub.slot,
            jars: sub.jars,
            empties: sub.jars,
            notes: "নিয়মিত অর্ডার (সাবস্ক্রিপশন)",
            source: "subscription",
            staff: true,
            force: true,
            subscriptionId: sub.id,
          });
          if (r.ok) created++;
        }
      }
      next = addDays(next, days);
    }
    if (next !== sub.nextDate) await db.update(subscriptions).set({ nextDate: next }).where(eq(subscriptions.id, sub.id));
  }
  return created;
}

export async function ordersWithCustomers(ids: number[]) {
  if (ids.length === 0) return [];
  return db.select().from(orders).where(inArray(orders.id, ids));
}
