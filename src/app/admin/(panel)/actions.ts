"use server";

import { and, eq, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  areas, customers, deliveries, expenses, jarLedger, labTests, maintenance, objections, orderNotifications, orders, otpCodes, payments, productionLog,
  settings, smsLog, stockEntries, subscriptions, washLog,
} from "@/db/schema";
import {
  adminPassword, clearStaffSession, deliveryPassword, rateLimit, requireAdmin, safeEqual, setStaffSession,
} from "@/lib/auth";
import { deleteCloudinaryReportIfUnreferenced } from "@/lib/cloudinary";
import { addDays, bn, INSTITUTION_TYPES, taka, todayDhaka } from "@/lib/constants";
import type { FormState } from "@/lib/form";
import { dispatchWhatsappForOrder, sendTestWhatsappNotification } from "@/lib/order-notifications";
import { allBalances, generateSubscriptionOrders, placeOrder } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { sendSms } from "@/lib/sms";
import { deleteLocalReportIfUnreferenced } from "@/lib/uploads";
import {
  adminCreateCustomerSchema,
  adminPaymentSchema,
  adminUpdateCustomerSchema,
  areaSchema,
  customSmsSchema,
  expenseSchema,
  extractCustomerPhone,
  generateOrdersSchema,
  isCalendarDate,
  labTestSchema,
  ledgerSchema,
  maintenanceSchema,
  objectionUpdateSchema,
  orderStatusSchema,
  parseWithSchema,
  productionSchema,
  quickPaymentSchema,
  settingsSchema,
  staffLoginSchema,
  staffOrderSchema,
  staffSubscriptionSchema,
  stockSchema,
  testWhatsappSchema,
  washSchema,
} from "@/lib/validation";

const isValidId = (id: number) => Number.isInteger(id) && id > 0;

// ---------- auth ----------
export async function staffLoginAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!rateLimit("staff-login", 10, 10 * 60 * 1000)) {
    return { error: "অনেকবার চেষ্টা হয়েছে। ১০ মিনিট পরে আবার চেষ্টা করুন।" };
  }
  const parsed = parseWithSchema(staffLoginSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const { password: pw, name } = parsed.data;

  if (safeEqual(pw, adminPassword())) {
    await setStaffSession("admin", name || "Admin");
    redirect("/admin");
  }
  if (safeEqual(pw, deliveryPassword())) {
    await setStaffSession("delivery", name || "ডেলিভারি স্টাফ");
    redirect("/admin/delivery");
  }
  return { error: "পাসওয়ার্ড ভুল।", fieldErrors: { password: "পাসওয়ার্ড সঠিক নয়।" } };
}

export async function logoutStaffAction() {
  await clearStaffSession();
  redirect("/admin/login");
}

// ---------- orders ----------
export async function setOrderStatus(id: number, status: string) {
  await requireAdmin();
  if (!isValidId(id)) return;
  const parsed = orderStatusSchema.safeParse(status);
  if (!parsed.success || parsed.data === "delivered") return;
  await db.update(orders).set({ status: parsed.data }).where(eq(orders.id, id));
  if (parsed.data !== "new") {
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.orderId, id), eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread")));
  }
  revalidateNotificationPaths();
}

export async function staffOrderAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(staffOrderSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  const phone = extractCustomerPhone(d.customer);
  let customerId = d.customerId ?? 0;
  if (phone) {
    const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
    if (c) customerId = c.id;
  }
  if (!isValidId(customerId)) {
    return {
      error: "গ্রাহক পাওয়া যায়নি — সঠিক মোবাইল নম্বর দিন বা তালিকা থেকে বেছে নিন।",
      fieldErrors: { customer: "গ্রাহক পাওয়া যায়নি।" },
    };
  }

  const r = await placeOrder({
    customerId,
    date: d.date,
    slot: d.slot,
    jars: d.jars,
    empties: d.empties,
    notes: d.notes,
    source: d.source,
    staff: true,
    force: d.force,
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin", "layout");
  redirect(`/admin/orders?date=${d.date}`);
}

// ---------- customers ----------
export async function createCustomerAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(adminCreateCustomerSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  if (d.areaId) {
    const [area] = await db.select({ id: areas.id }).from(areas).where(eq(areas.id, d.areaId));
    if (!area) return { error: "নির্বাচিত এলাকা সঠিক নয়।", fieldErrors: { areaId: "এলাকা সঠিক নয়।" } };
  }

  const [dup] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, d.phone));
  if (dup) {
    return { error: "এই নম্বরে গ্রাহক আগেই আছে।", fieldErrors: { phone: "এই নম্বরে গ্রাহক আগেই আছে।" } };
  }

  const isInst = INSTITUTION_TYPES.includes(d.type);
  const [c] = await db
    .insert(customers)
    .values({
      name: d.name,
      phone: d.phone,
      type: d.type,
      institutionName: isInst ? d.institutionName : "",
      contactPerson: isInst ? d.contactPerson : "",
      areaId: d.areaId,
      address: d.address,
      landmark: d.landmark,
      floor: d.floor,
      hasLift: d.hasLift,
      weeklyJars: d.weeklyJars,
      pricePerJar: d.pricePerJar,
      paymentMethod: d.paymentMethod,
      notes: d.notes,
      status: d.status === "lead" ? "lead" : "active",
      source: "staff",
      surveyPrice: d.surveyPrice || null,
      consentAt: d.consent ? new Date() : null,
    })
    .returning({ id: customers.id });
  revalidatePath("/admin", "layout");
  redirect(`/admin/customers/${c.id}`);
}

export async function updateCustomerAction(id: number, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  if (!isValidId(id)) return { error: "অবৈধ গ্রাহক আইডি।" };
  const parsed = parseWithSchema(adminUpdateCustomerSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  if (d.areaId) {
    const [area] = await db.select({ id: areas.id }).from(areas).where(eq(areas.id, d.areaId));
    if (!area) return { error: "নির্বাচিত এলাকা সঠিক নয়।", fieldErrors: { areaId: "এলাকা সঠিক নয়।" } };
  }

  const isInst = INSTITUTION_TYPES.includes(d.type);
  await db
    .update(customers)
    .set({
      name: d.name,
      type: d.type,
      institutionName: isInst ? d.institutionName : "",
      contactPerson: isInst ? d.contactPerson : "",
      areaId: d.areaId,
      address: d.address,
      landmark: d.landmark,
      floor: d.floor,
      hasLift: d.hasLift,
      weeklyJars: d.weeklyJars,
      pricePerJar: d.pricePerJar,
      paymentMethod: d.paymentMethod,
      notes: d.notes,
      status: d.status,
    })
    .where(eq(customers.id, id));
  revalidatePath("/admin", "layout");
  return { ok: true, message: "সংরক্ষিত হয়েছে।" };
}

export async function addLedgerAction(customerId: number, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  if (!isValidId(customerId)) return { error: "অবৈধ গ্রাহক আইডি।" };
  const parsed = parseWithSchema(ledgerSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  const sign = d.reason === "issue" ? 1 : d.reason === "adjust" ? (d.dir === "minus" ? -1 : 1) : -1;
  await db.insert(jarLedger).values({
    customerId,
    change: sign * d.qty,
    reason: d.reason,
    depositAmount: d.deposit,
    date: todayDhaka(),
    note: d.note,
  });
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, message: "জার খাতায় যুক্ত হয়েছে।" };
}

export async function addPaymentAction(customerId: number, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  if (!isValidId(customerId)) return { error: "অবৈধ গ্রাহক আইডি।" };
  const parsed = parseWithSchema(adminPaymentSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  await db.insert(payments).values({
    customerId,
    amount: d.amount,
    method: d.method,
    trxId: d.trxId,
    date: todayDhaka(),
    status: "verified",
    note: d.note,
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "পেমেন্ট যুক্ত হয়েছে।" };
}

export async function quickPaymentAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(quickPaymentSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  const phone = extractCustomerPhone(d.customer);
  let customerId = d.customerId ?? 0;
  if (phone) {
    const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
    if (c) customerId = c.id;
  }
  if (!isValidId(customerId)) {
    return {
      error: "গ্রাহক পাওয়া যায়নি — সঠিক মোবাইল নম্বর দিন বা তালিকা থেকে বেছে নিন।",
      fieldErrors: { customer: "গ্রাহক পাওয়া যায়নি।" },
    };
  }
  await db.insert(payments).values({
    customerId,
    amount: d.amount,
    method: d.method,
    trxId: d.trxId,
    date: d.date || todayDhaka(),
    status: "verified",
    note: d.note,
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${taka(d.amount)} পেমেন্ট যুক্ত হয়েছে।` };
}

export async function verifyPayment(id: number, ok: boolean) {
  await requireAdmin();
  if (!isValidId(id)) return;
  if (ok) await db.update(payments).set({ status: "verified", note: "যাচাই সম্পন্ন" }).where(eq(payments.id, id));
  else await db.delete(payments).where(and(eq(payments.id, id), eq(payments.status, "pending")));
  revalidatePath("/admin", "layout");
}

/** Honour a deletion request: anonymise the customer but keep financial rows for bookkeeping. */
export async function anonymizeCustomer(id: number) {
  await requireAdmin();
  if (!isValidId(id)) return;
  await db.transaction(async (tx) => {
    const [c] = await tx.select({ phone: customers.phone }).from(customers).where(eq(customers.id, id));
    if (!c) return;
    await tx.delete(otpCodes).where(eq(otpCodes.phone, c.phone));
    await tx.delete(subscriptions).where(eq(subscriptions.customerId, id));
    await tx
      .update(customers)
      .set({
        name: "মুছে ফেলা গ্রাহক",
        phone: `deleted-${id}`,
        institutionName: "",
        contactPerson: "",
        address: "",
        landmark: "",
        lat: null,
        lng: null,
        notes: "",
        promoConsent: false,
        status: "inactive",
        deletionRequestedAt: null,
      })
      .where(eq(customers.id, id));
  });
  redirect("/admin/customers");
}

/** Permanently delete a customer and all associated data from the database. */
export async function deleteCustomerAction(id: number, redirectTo?: string): Promise<FormState> {
  await requireAdmin();
  if (!isValidId(id)) return { error: "অবৈধ গ্রাহক আইডি।" };

  const deleted = await db.transaction(async (tx) => {
    const [c] = await tx
      .select({ id: customers.id, phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, id));
    if (!c) return false;

    const custOrders = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.customerId, id));
    const orderIds = custOrders.map((o) => o.id);

    if (orderIds.length > 0) {
      await tx.delete(deliveries).where(inArray(deliveries.orderId, orderIds));
    }
    await tx.delete(orders).where(eq(orders.customerId, id));
    await tx.delete(subscriptions).where(eq(subscriptions.customerId, id));
    await tx.delete(jarLedger).where(eq(jarLedger.customerId, id));
    await tx.delete(payments).where(eq(payments.customerId, id));
    if (c.phone) {
      await tx.delete(objections).where(or(eq(objections.customerId, id), eq(objections.phone, c.phone)));
      await tx.delete(otpCodes).where(eq(otpCodes.phone, c.phone));
      await tx.delete(smsLog).where(eq(smsLog.phone, c.phone));
    } else {
      await tx.delete(objections).where(eq(objections.customerId, id));
    }
    await tx.delete(customers).where(eq(customers.id, id));
    return true;
  });

  if (!deleted) return { error: "গ্রাহক পাওয়া যায়নি বা আগেই মুছে ফেলা হয়েছে।" };

  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/customers");
  revalidatePath("/admin/objections");
  if (redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")) {
    redirect(redirectTo);
  }
  return { ok: true, message: "গ্রাহক ও তার সব তথ্য স্থায়ীভাবে মুছে ফেলা হয়েছে।" };
}

// ---------- subscriptions ----------
export async function createSubscriptionStaff(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(staffSubscriptionSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, d.customer));
  if (!c) return { error: "গ্রাহক পাওয়া যায়নি।", fieldErrors: { customer: "গ্রাহক পাওয়া যায়নি।" } };

  await db.insert(subscriptions).values({
    customerId: c.id,
    jars: d.jars,
    frequency: d.frequency,
    slot: d.slot,
    nextDate: d.startDate,
  });
  revalidatePath("/admin/subscriptions");
  return { ok: true, message: "নিয়মিত অর্ডার যুক্ত হয়েছে।" };
}

export async function toggleSubscription(id: number, active: boolean) {
  await requireAdmin();
  if (!isValidId(id)) return;
  await db.update(subscriptions).set({ active }).where(eq(subscriptions.id, id));
  revalidatePath("/admin/subscriptions");
}

export async function pauseSubscriptionStaff(id: number, fd: FormData) {
  await requireAdmin();
  if (!isValidId(id)) return;
  const raw = fd.get("until");
  const until = typeof raw === "string" ? raw.trim() : "";
  await db
    .update(subscriptions)
    .set({ pausedUntil: isCalendarDate(until) ? until : null })
    .where(eq(subscriptions.id, id));
  revalidatePath("/admin/subscriptions");
}

export async function generateOrdersAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(generateOrdersSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const n = await generateSubscriptionOrders(addDays(todayDhaka(), parsed.data.days));
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${bn(n)}টি অর্ডার তৈরি হয়েছে।` };
}

// ---------- billing / SMS ----------
export async function sendReminderAction(customerId: number) {
  await requireAdmin();
  if (!isValidId(customerId)) return;
  const [c] = await db.select().from(customers).where(eq(customers.id, customerId));
  const s = await getSettings();
  const bal = (await allBalances()).get(customerId);
  if (!c || !bal) return;
  const due = bal.billed - bal.paid;
  if (due <= 0) return;
  await sendSms(
    c.phone,
    `${s.businessName}: আপনার জার পানির বকেয়া বিল ${taka(due)}।${s.bkashNumber ? ` বিকাশ: ${s.bkashNumber}।` : ""} ধন্যবাদ।`,
    "bill_reminder",
  );
  revalidatePath("/admin", "layout");
}

export async function sendAllRemindersAction(minDue: number) {
  await requireAdmin();
  if (!Number.isFinite(minDue) || minDue < 0) return;
  const s = await getSettings();
  const bal = await allBalances();
  const ids = [...bal.entries()].filter(([, b]) => b.billed - b.paid >= minDue).map(([id]) => id);
  if (ids.length === 0) return;
  const list = await db.select().from(customers).where(inArray(customers.id, ids));
  for (const c of list) {
    const b = bal.get(c.id)!;
    if (c.phone.startsWith("deleted-")) continue;
    await sendSms(c.phone, `${s.businessName}: আপনার জার পানির বকেয়া বিল ${taka(b.billed - b.paid)}। ধন্যবাদ।`, "bill_reminder");
  }
  revalidatePath("/admin", "layout");
}

export async function sendCustomSmsAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(customSmsSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const ok = await sendSms(parsed.data.phone, parsed.data.message, "manual");
  revalidatePath("/admin", "layout");
  return ok ? { ok: true, message: "বার্তা পাঠানো/লগ করা হয়েছে।" } : { error: "পাঠানো যায়নি।" };
}

// ---------- operations: production / wash / stock ----------
export async function addProductionAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(productionSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  await db.insert(productionLog).values({
    date: d.date || todayDhaka(),
    machineHours: d.machineHours,
    litresProduced: d.litres,
    jarsFilled: d.jarsFilled,
    jarsRejected: d.jarsRejected,
    note: d.note,
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "উৎপাদন লগ যুক্ত হয়েছে।" };
}

export async function addWashAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(washSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  await db.insert(washLog).values({
    date: d.date || todayDhaka(),
    batch: d.batch,
    jarsWashed: d.jarsWashed,
    jarsRejected: d.jarsRejected,
    staffName: d.staffName,
    note: d.note,
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "ধোয়া/বাতিল জারের লগ যুক্ত হয়েছে।" };
}

export async function addStockAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(stockSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  await db.insert(stockEntries).values({
    date: d.date || todayDhaka(),
    filledJars: d.filledJars,
    tankLitres: d.tankLitres,
    supplier: d.supplier,
    note: d.note,
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "স্টক হালনাগাদ হয়েছে।" };
}

// ---------- quality ----------
export async function addLabAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(labTestSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  await db.insert(labTests).values({
    date: d.date || todayDhaka(),
    sampleStage: d.sampleStage,
    labName: d.labName,
    parameters: d.parameters,
    result: d.result,
    fileUrl: d.fileUrl,
    publicVisible: d.publicVisible,
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/quality");
  revalidatePath("/");
  return { ok: true, message: "ল্যাব রেকর্ড যুক্ত হয়েছে।" };
}

export async function toggleLabPublic(id: number, value: boolean) {
  await requireAdmin();
  if (!isValidId(id)) return;
  await db.update(labTests).set({ publicVisible: Boolean(value) }).where(eq(labTests.id, id));
  revalidatePath("/admin", "layout");
  revalidatePath("/quality");
  revalidatePath("/");
}

export async function addMaintenanceAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(maintenanceSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  await db.insert(maintenance).values({
    item: d.item,
    lastChangedOn: d.lastChangedOn || null,
    nextDueOn: d.nextDueOn || null,
    criteria: d.criteria,
    note: d.note,
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "রক্ষণাবেক্ষণ আইটেম যুক্ত হয়েছে।" };
}

export async function markMaintenanceDoneAction(id: number, fd: FormData) {
  await requireAdmin();
  if (!isValidId(id)) return;
  const raw = fd.get("nextDueOn");
  const next = typeof raw === "string" ? raw.trim() : "";
  await db
    .update(maintenance)
    .set({
      lastChangedOn: todayDhaka(),
      nextDueOn: isCalendarDate(next) ? next : null,
    })
    .where(eq(maintenance.id, id));
  revalidatePath("/admin", "layout");
}

// ---------- expenses ----------
export async function addExpenseAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(expenseSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  await db.insert(expenses).values({
    date: d.date || todayDhaka(),
    category: d.category,
    amount: d.amount,
    note: d.note,
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "খরচ যুক্ত হয়েছে।" };
}

// ---------- generic delete (whitelisted) ----------
const DELETABLE = { expenses, productionLog, washLog, stockEntries, labTests, maintenance, jarLedger, objections } as const;

export async function deleteRow(table: keyof typeof DELETABLE, id: number) {
  await requireAdmin();
  if (!(table in DELETABLE) || !isValidId(id)) return;
  if (table === "labTests") {
    const [removed] = await db.delete(labTests).where(eq(labTests.id, id)).returning({ fileUrl: labTests.fileUrl });
    if (removed?.fileUrl) {
      await Promise.all([
        deleteLocalReportIfUnreferenced(removed.fileUrl),
        deleteCloudinaryReportIfUnreferenced(removed.fileUrl),
      ]);
    }
    revalidatePath("/admin", "layout");
    revalidatePath("/quality");
    revalidatePath("/");
    return;
  }
  const t = DELETABLE[table];
  await db.delete(t).where(eq(t.id, id));
  if (table === "objections") revalidateObjectionPaths();
  else revalidatePath("/admin", "layout");
}

// ---------- settings ----------
export async function saveSettingsAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  await getSettings();
  const parsed = parseWithSchema(settingsSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  await db
    .update(settings)
    .set({
      businessName: d.businessName || "নাচোল ২০ লিটার জার পানি",
      measuredLph: d.measuredLph,
      hoursPerDay: d.hoursPerDay,
      tankLitres: d.tankLitres,
      safetyMargin: d.safetyMargin,
      capOverride: d.capOverride,
      defaultPrice: d.defaultPrice,
      depositPerJar: d.depositPerJar,
      stairChargePerJar: d.stairChargePerJar,
      stairFromFloor: d.stairFromFloor,
      maxJarsOut: d.maxJarsOut,
      sameDayCutoffHour: d.sameDayCutoffHour,
      ordersOpen: !d.surveyMode,
      adminPhone: d.adminPhone,
      adminWhatsapp: d.adminWhatsapp,
      whatsappEnabled: d.whatsappEnabled,
      bkashNumber: d.bkashNumber,
      nagadNumber: d.nagadNumber,
      retentionNote: d.retentionNote,
    })
    .where(eq(settings.id, 1));
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin/settings");
  return { ok: true, message: "সেটিংস সংরক্ষিত হয়েছে।" };
}

export async function addAreaAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(areaSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  await db.insert(areas).values({ name: d.name, deliveryOrder: d.deliveryOrder, routeDay: d.routeDay });
  revalidatePath("/admin/settings");
  return { ok: true, message: "এলাকা যুক্ত হয়েছে।" };
}

export async function updateAreaAction(id: number, fd: FormData) {
  await requireAdmin();
  if (!isValidId(id)) return;
  const parsed = parseWithSchema(areaSchema, fd);
  if (!parsed.ok) return;
  const d = parsed.data;
  await db.update(areas).set({ name: d.name, deliveryOrder: d.deliveryOrder, routeDay: d.routeDay }).where(eq(areas.id, id));
  revalidatePath("/admin/settings");
}

export async function deleteAreaAction(id: number) {
  await requireAdmin();
  if (!isValidId(id)) return;
  await db.delete(areas).where(eq(areas.id, id));
  revalidatePath("/admin/settings");
}

// ---------- objections ----------
function revalidateObjectionPaths(customerId?: number | null) {
  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/objections");
  revalidatePath("/objection");
  revalidatePath("/account");
  if (customerId) revalidatePath(`/admin/customers/${customerId}`);
}

/** Update an objection letter's status and admin response note. */
export async function updateObjectionAction(id: number, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  if (!isValidId(id)) return { error: "অবৈধ অভিযোগ আইডি।" };

  const parsed = parseWithSchema(objectionUpdateSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const { status, adminNote } = parsed.data;

  const [existing] = await db
    .select({ id: objections.id, customerId: objections.customerId, resolvedAt: objections.resolvedAt })
    .from(objections)
    .where(eq(objections.id, id));
  if (!existing) return { error: "অভিযোগটি পাওয়া যায়নি।" };

  const resolvedAt = status === "resolved" ? existing.resolvedAt ?? new Date() : null;
  await db.update(objections).set({ status, adminNote, resolvedAt }).where(eq(objections.id, id));

  revalidateObjectionPaths(existing.customerId);
  return { ok: true, message: "অভিযোগের অবস্থা ও জবাব সংরক্ষিত হয়েছে।" };
}

/** Delete an objection letter from the database. */
export async function deleteObjectionAction(id: number): Promise<FormState> {
  await requireAdmin();
  if (!isValidId(id)) return { error: "অবৈধ অভিযোগ আইডি।" };

  const [removed] = await db
    .delete(objections)
    .where(eq(objections.id, id))
    .returning({ id: objections.id, customerId: objections.customerId });
  if (!removed) return { error: "অভিযোগটি পাওয়া যায়নি বা আগেই মুছে ফেলা হয়েছে।" };

  revalidateObjectionPaths(removed.customerId);
  return { ok: true, message: "অভিযোগটি মুছে ফেলা হয়েছে।" };
}

// ---------- order notifications & whatsapp ----------
function revalidateNotificationPaths() {
  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin/settings");
}

/** Mark one dashboard order notification as read. */
export async function markNotificationReadAction(notifId: number) {
  await requireAdmin();
  if (!isValidId(notifId)) return;
  await db
    .update(orderNotifications)
    .set({ status: "read", readAt: new Date() })
    .where(and(eq(orderNotifications.id, notifId), eq(orderNotifications.channel, "dashboard")));
  revalidateNotificationPaths();
}

/** Mark all unread dashboard order notifications as read. */
export async function markAllNotificationsReadAction() {
  await requireAdmin();
  await db
    .update(orderNotifications)
    .set({ status: "read", readAt: new Date() })
    .where(and(eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread")));
  revalidateNotificationPaths();
}

/** Confirm a newly arrived order from the notification feed and mark its alert as read. */
export async function confirmOrderFromNotificationAction(orderId: number, notifId?: number) {
  await requireAdmin();
  if (!isValidId(orderId)) return;
  await db.update(orders).set({ status: "confirmed" }).where(and(eq(orders.id, orderId), eq(orders.status, "new")));
  await db
    .update(orderNotifications)
    .set({ status: "read", readAt: new Date() })
    .where(
      notifId && isValidId(notifId)
        ? and(eq(orderNotifications.id, notifId), eq(orderNotifications.channel, "dashboard"))
        : and(eq(orderNotifications.orderId, orderId), eq(orderNotifications.channel, "dashboard")),
    );
  revalidateNotificationPaths();
}

/** Re-send an order notification to the configured admin WhatsApp number. */
export async function retryWhatsappAction(orderId: number) {
  await requireAdmin();
  if (!isValidId(orderId)) return;
  await dispatchWhatsappForOrder(orderId);
  revalidateNotificationPaths();
}

/** Send a test WhatsApp message to verify provider configuration from Settings or Notifications. */
export async function testWhatsappAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseWithSchema(testWhatsappSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const res = await sendTestWhatsappNotification(parsed.data.testPhone || undefined);
  if (res.status === "sent") {
    return { ok: true, message: `✔ টেস্ট মেসেজ +${res.recipient} নম্বরে পাঠানো হয়েছে (${res.provider})।` };
  }
  if (res.status === "simulated") {
    return {
      ok: true,
      message: `ℹ সিমুলেটেড টেস্ট সফল (+${res.recipient}) — বাস্তব WhatsApp পেতে .env-এ API কী যুক্ত করুন।`,
    };
  }
  return { error: res.error || "টেস্ট মেসেজ পাঠানো যায়নি।" };
}
