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
import {
  addDays, bn, CUSTOMER_TYPES, INSTITUTION_TYPES, normalizePhone, OBJECTION_STATUS, ORDER_STATUS, taka, todayDhaka,
} from "@/lib/constants";
import { bool, int, isDate, num, optInt, str, type FormState } from "@/lib/form";
import { dispatchWhatsappForOrder, sendTestWhatsappNotification } from "@/lib/order-notifications";
import { allBalances, generateSubscriptionOrders, placeOrder } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { sendSms } from "@/lib/sms";
import { deleteCloudinaryReportIfUnreferenced } from "@/lib/cloudinary";
import { deleteLocalReportIfUnreferenced, isSafeReportUrl } from "@/lib/uploads";
import { normalizeWhatsappNumber } from "@/lib/whatsapp";

// ---------- auth ----------
export async function staffLoginAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!rateLimit("staff-login", 10, 10 * 60 * 1000)) return { error: "অনেকবার চেষ্টা হয়েছে। ১০ মিনিট পরে আবার চেষ্টা করুন।" };
  const pw = str(fd, "password", 100);
  const name = str(fd, "name", 60);
  if (safeEqual(pw, adminPassword())) {
    await setStaffSession("admin", name || "Admin");
    redirect("/admin");
  }
  if (safeEqual(pw, deliveryPassword())) {
    await setStaffSession("delivery", name || "ডেলিভারি স্টাফ");
    redirect("/admin/delivery");
  }
  return { error: "পাসওয়ার্ড ভুল।" };
}

export async function logoutStaffAction() {
  await clearStaffSession();
  redirect("/admin/login");
}

// ---------- orders ----------
export async function setOrderStatus(id: number, status: string) {
  await requireAdmin();
  if (!ORDER_STATUS.some((s) => s.value === status) || status === "delivered") return;
  await db.update(orders).set({ status }).where(eq(orders.id, id));
  if (status !== "new") {
    await db
      .update(orderNotifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(orderNotifications.orderId, id), eq(orderNotifications.channel, "dashboard"), eq(orderNotifications.status, "unread")));
  }
  revalidateNotificationPaths();
}

export async function staffOrderAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const phone = normalizePhone((str(fd, "customer").match(/0?1[3-9][\d০-৯]{8}/) ?? [str(fd, "customer")])[0]);
  let customerId = int(fd, "customerId", 0);
  if (phone) {
    const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
    if (c) customerId = c.id;
  }
  if (!customerId) return { error: "গ্রাহক পাওয়া যায়নি — সঠিক মোবাইল নম্বর দিন বা তালিকা থেকে বেছে নিন।" };
  const src = str(fd, "source");
  const r = await placeOrder({
    customerId,
    date: str(fd, "date"),
    slot: str(fd, "slot"),
    jars: int(fd, "jars", 0),
    empties: int(fd, "empties", 0),
    notes: str(fd, "notes", 300),
    source: src === "phone" ? "phone" : "staff",
    staff: true,
    force: bool(fd, "force"),
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin", "layout");
  redirect(`/admin/orders?date=${str(fd, "date")}`);
}

// ---------- customers ----------
function customerFields(fd: FormData) {
  const type = str(fd, "type") || "family";
  const isInst = INSTITUTION_TYPES.includes(type);
  return {
    name: str(fd, "name", 100),
    type: CUSTOMER_TYPES.some((t) => t.value === type) ? type : "family",
    institutionName: isInst ? str(fd, "institutionName", 150) : "",
    contactPerson: isInst ? str(fd, "contactPerson", 100) : "",
    areaId: optInt(fd, "areaId"),
    address: str(fd, "address", 300),
    landmark: str(fd, "landmark", 200),
    floor: Math.max(0, Math.min(int(fd, "floor", 1), 60)),
    hasLift: bool(fd, "hasLift"),
    weeklyJars: Math.max(0, Math.min(int(fd, "weeklyJars", 0), 500)),
    pricePerJar: optInt(fd, "pricePerJar"),
    paymentMethod: str(fd, "paymentMethod") || "cash",
    notes: str(fd, "notes", 1000),
  };
}

export async function createCustomerAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const phone = normalizePhone(str(fd, "phone", 30));
  const f = customerFields(fd);
  if (f.name.length < 2) return { error: "নাম লিখুন।" };
  if (!phone) return { error: "সঠিক মোবাইল নম্বর দিন।" };
  const [dup] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
  if (dup) return { error: "এই নম্বরে গ্রাহক আগেই আছে।" };
  const status = str(fd, "status") === "lead" ? "lead" : "active";
  const [c] = await db
    .insert(customers)
    .values({
      ...f,
      phone,
      status,
      source: "staff",
      surveyPrice: str(fd, "surveyPrice") || null,
      consentAt: bool(fd, "consent") ? new Date() : null,
    })
    .returning({ id: customers.id });
  revalidatePath("/admin", "layout");
  redirect(`/admin/customers/${c.id}`);
}

export async function updateCustomerAction(id: number, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const f = customerFields(fd);
  if (f.name.length < 2) return { error: "নাম লিখুন।" };
  const status = str(fd, "status");
  await db
    .update(customers)
    .set({ ...f, status: ["lead", "active", "inactive"].includes(status) ? status : "active" })
    .where(eq(customers.id, id));
  revalidatePath("/admin", "layout");
  return { ok: true, message: "সংরক্ষিত হয়েছে।" };
}

export async function addLedgerAction(customerId: number, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const reason = str(fd, "reason");
  const qty = int(fd, "qty", 0);
  const deposit = int(fd, "deposit", 0);
  if (qty < 0 || qty > 100) return { error: "সংখ্যা সঠিক নয়।" };
  if (qty === 0 && deposit === 0) return { error: "জার সংখ্যা বা জামানত দিন।" };
  const sign = reason === "issue" ? 1 : reason === "adjust" ? (str(fd, "dir") === "minus" ? -1 : 1) : -1;
  await db.insert(jarLedger).values({
    customerId,
    change: sign * qty,
    reason,
    depositAmount: deposit,
    date: todayDhaka(),
    note: str(fd, "note", 200),
  });
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, message: "জার খাতায় যুক্ত হয়েছে।" };
}

export async function addPaymentAction(customerId: number, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const amount = int(fd, "amount", 0);
  if (amount < 1) return { error: "টাকার পরিমাণ দিন।" };
  await db.insert(payments).values({
    customerId,
    amount,
    method: str(fd, "method") || "cash",
    trxId: str(fd, "trxId", 40),
    date: todayDhaka(),
    status: "verified",
    note: str(fd, "note", 200),
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "পেমেন্ট যুক্ত হয়েছে।" };
}

export async function quickPaymentAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const raw = str(fd, "customer");
  const phone = normalizePhone((raw.match(/0?1[3-9][\d০-৯]{8}/) ?? [raw])[0]);
  let customerId = int(fd, "customerId", 0);
  if (phone) {
    const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
    if (c) customerId = c.id;
  }
  if (!customerId) return { error: "গ্রাহক পাওয়া যায়নি — সঠিক মোবাইল নম্বর দিন বা তালিকা থেকে বেছে নিন।" };
  const amount = int(fd, "amount", 0);
  if (amount < 1) return { error: "টাকার পরিমাণ দিন।" };
  const dateStr = str(fd, "date");
  await db.insert(payments).values({
    customerId,
    amount,
    method: str(fd, "method") || "cash",
    trxId: str(fd, "trxId", 40),
    date: isDate(dateStr) ? dateStr : todayDhaka(),
    status: "verified",
    note: str(fd, "note", 200),
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${taka(amount)} পেমেন্ট যুক্ত হয়েছে।` };
}

export async function verifyPayment(id: number, ok: boolean) {
  await requireAdmin();
  if (ok) await db.update(payments).set({ status: "verified", note: "যাচাই সম্পন্ন" }).where(eq(payments.id, id));
  else await db.delete(payments).where(and(eq(payments.id, id), eq(payments.status, "pending")));
  revalidatePath("/admin", "layout");
}

/** Honour a deletion request: anonymise the customer but keep financial rows for bookkeeping. */
export async function anonymizeCustomer(id: number) {
  await requireAdmin();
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
  if (!Number.isInteger(id) || id <= 0) return { error: "অবৈধ গ্রাহক আইডি।" };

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
  const phone = normalizePhone(str(fd, "customer"));
  if (!phone) return { error: "গ্রাহকের সঠিক মোবাইল নম্বর দিন।" };
  const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
  if (!c) return { error: "গ্রাহক পাওয়া যায়নি।" };
  const start = str(fd, "startDate");
  const jars = int(fd, "jars", 0);
  if (!isDate(start)) return { error: "শুরুর তারিখ দিন।" };
  if (jars < 1 || jars > 50) return { error: "জারের সংখ্যা ১–৫০।" };
  await db.insert(subscriptions).values({ customerId: c.id, jars, frequency: str(fd, "frequency") || "weekly", slot: str(fd, "slot") || "morning", nextDate: start });
  revalidatePath("/admin/subscriptions");
  return { ok: true, message: "নিয়মিত অর্ডার যুক্ত হয়েছে।" };
}

export async function toggleSubscription(id: number, active: boolean) {
  await requireAdmin();
  await db.update(subscriptions).set({ active }).where(eq(subscriptions.id, id));
  revalidatePath("/admin/subscriptions");
}

export async function pauseSubscriptionStaff(id: number, fd: FormData) {
  await requireAdmin();
  const until = str(fd, "until");
  await db.update(subscriptions).set({ pausedUntil: isDate(until) ? until : null }).where(eq(subscriptions.id, id));
  revalidatePath("/admin/subscriptions");
}

export async function generateOrdersAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const days = Math.max(0, Math.min(int(fd, "days", 1), 14));
  const n = await generateSubscriptionOrders(addDays(todayDhaka(), days));
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${bn(n)}টি অর্ডার তৈরি হয়েছে।` };
}

// ---------- billing / SMS ----------
export async function sendReminderAction(customerId: number) {
  await requireAdmin();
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
  const phone = normalizePhone(str(fd, "phone", 30));
  const msg = str(fd, "message", 300);
  if (!phone || !msg) return { error: "নম্বর ও বার্তা দিন।" };
  const ok = await sendSms(phone, msg, "manual");
  revalidatePath("/admin", "layout");
  return ok ? { ok: true, message: "বার্তা পাঠানো/লগ করা হয়েছে।" } : { error: "পাঠানো যায়নি।" };
}

// ---------- operations: production / wash / stock ----------
function dateOr(fd: FormData, key = "date") {
  const d = str(fd, key);
  return isDate(d) ? d : todayDhaka();
}

export async function addProductionAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  await db.insert(productionLog).values({
    date: dateOr(fd),
    machineHours: num(fd, "machineHours"),
    litresProduced: int(fd, "litres"),
    jarsFilled: int(fd, "jarsFilled"),
    jarsRejected: int(fd, "jarsRejected"),
    note: str(fd, "note", 200),
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "উৎপাদন লগ যুক্ত হয়েছে।" };
}

export async function addWashAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const washed = int(fd, "jarsWashed");
  if (washed < 1) return { error: "ধোয়া জারের সংখ্যা দিন।" };
  await db.insert(washLog).values({
    date: dateOr(fd),
    batch: str(fd, "batch", 50),
    jarsWashed: washed,
    jarsRejected: int(fd, "jarsRejected"),
    staffName: str(fd, "staffName", 60),
    note: str(fd, "note", 200),
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "ধোয়া/বাতিল জারের লগ যুক্ত হয়েছে।" };
}

export async function addStockAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  await db.insert(stockEntries).values({
    date: dateOr(fd),
    filledJars: int(fd, "filledJars"),
    tankLitres: int(fd, "tankLitres"),
    supplier: str(fd, "supplier", 100),
    note: str(fd, "note", 200),
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "স্টক হালনাগাদ হয়েছে।" };
}

// ---------- quality ----------
export async function addLabAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const url = str(fd, "fileUrl", 500);
  if (url && !isSafeReportUrl(url)) return { error: "রিপোর্ট লিংক http:// বা https:// দিয়ে শুরু হতে হবে অথবা আপলোডেড ফাইলের পাথ হতে হবে।" };
  await db.insert(labTests).values({
    date: dateOr(fd),
    sampleStage: str(fd, "sampleStage") || "raw",
    labName: str(fd, "labName", 150),
    parameters: str(fd, "parameters", 500),
    result: str(fd, "result") || "pending",
    fileUrl: url,
    publicVisible: bool(fd, "publicVisible"),
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/quality");
  revalidatePath("/");
  return { ok: true, message: "ল্যাব রেকর্ড যুক্ত হয়েছে।" };
}

export async function toggleLabPublic(id: number, value: boolean) {
  await requireAdmin();
  await db.update(labTests).set({ publicVisible: value }).where(eq(labTests.id, id));
  revalidatePath("/admin", "layout");
  revalidatePath("/quality");
  revalidatePath("/");
}

export async function addMaintenanceAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const item = str(fd, "item", 100);
  if (!item) return { error: "আইটেমের নাম দিন।" };
  const last = str(fd, "lastChangedOn");
  const next = str(fd, "nextDueOn");
  await db.insert(maintenance).values({
    item,
    lastChangedOn: isDate(last) ? last : null,
    nextDueOn: isDate(next) ? next : null,
    criteria: str(fd, "criteria", 300),
    note: str(fd, "note", 200),
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "রক্ষণাবেক্ষণ আইটেম যুক্ত হয়েছে।" };
}

export async function markMaintenanceDoneAction(id: number, fd: FormData) {
  await requireAdmin();
  const next = str(fd, "nextDueOn");
  await db
    .update(maintenance)
    .set({
      lastChangedOn: todayDhaka(),
      nextDueOn: isDate(next) ? next : null,
    })
    .where(eq(maintenance.id, id));
  revalidatePath("/admin", "layout");
}

// ---------- expenses ----------
export async function addExpenseAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const amount = int(fd, "amount", 0);
  if (amount < 1) return { error: "টাকার পরিমাণ দিন।" };
  await db.insert(expenses).values({ date: dateOr(fd), category: str(fd, "category") || "other", amount, note: str(fd, "note", 200) });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "খরচ যুক্ত হয়েছে।" };
}

// ---------- generic delete (whitelisted) ----------
const DELETABLE = { expenses, productionLog, washLog, stockEntries, labTests, maintenance, jarLedger, objections } as const;

export async function deleteRow(table: keyof typeof DELETABLE, id: number) {
  await requireAdmin();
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
  const lph = int(fd, "measuredLph", 120);
  const hours = int(fd, "hoursPerDay", 12);
  if (lph < 1 || hours < 1 || hours > 24) return { error: "মেশিনের আউটপুট ও ঘণ্টা সঠিকভাবে দিন।" };
  const adminPhone = str(fd, "adminPhone", 30);
  const rawWhatsapp = str(fd, "adminWhatsapp", 30);
  const normWhatsapp = rawWhatsapp ? normalizeWhatsappNumber(rawWhatsapp) : "";
  if (rawWhatsapp && !normWhatsapp) {
    return { error: "সঠিক হোয়াটসঅ্যাপ নম্বর দিন (যেমন 01XXXXXXXXX বা +8801XXXXXXXXX)।" };
  }
  await db
    .update(settings)
    .set({
      businessName: str(fd, "businessName", 80) || "নাচোল ২০ লিটার জার পানি",
      measuredLph: lph,
      hoursPerDay: hours,
      tankLitres: Math.max(0, int(fd, "tankLitres", 0)),
      safetyMargin: Math.max(0, int(fd, "safetyMargin", 0)),
      capOverride: optInt(fd, "capOverride"),
      defaultPrice: Math.max(1, int(fd, "defaultPrice", 35)),
      depositPerJar: Math.max(0, int(fd, "depositPerJar", 0)),
      stairChargePerJar: Math.max(0, int(fd, "stairChargePerJar", 0)),
      stairFromFloor: Math.max(1, int(fd, "stairFromFloor", 3)),
      maxJarsOut: Math.max(1, int(fd, "maxJarsOut", 10)),
      sameDayCutoffHour: Math.max(0, Math.min(int(fd, "sameDayCutoffHour", 14), 23)),
      ordersOpen: !bool(fd, "surveyMode"),
      adminPhone: normalizePhone(adminPhone) ?? "",
      adminWhatsapp: normWhatsapp ?? "",
      whatsappEnabled: bool(fd, "whatsappEnabled"),
      bkashNumber: str(fd, "bkashNumber", 30),
      nagadNumber: str(fd, "nagadNumber", 30),
      retentionNote: str(fd, "retentionNote", 300),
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
  const name = str(fd, "name", 100);
  if (!name) return { error: "এলাকার নাম দিন।" };
  await db.insert(areas).values({ name, deliveryOrder: int(fd, "deliveryOrder", 99), routeDay: str(fd, "routeDay", 50) });
  revalidatePath("/admin/settings");
  return { ok: true, message: "এলাকা যুক্ত হয়েছে।" };
}

export async function updateAreaAction(id: number, fd: FormData) {
  await requireAdmin();
  const name = str(fd, "name", 100);
  if (!name) return;
  await db.update(areas).set({ name, deliveryOrder: int(fd, "deliveryOrder", 99), routeDay: str(fd, "routeDay", 50) }).where(eq(areas.id, id));
  revalidatePath("/admin/settings");
}

export async function deleteAreaAction(id: number) {
  await requireAdmin();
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
  if (!Number.isInteger(id) || id <= 0) return { error: "অবৈধ অভিযোগ আইডি।" };

  const status = str(fd, "status", 30);
  if (!OBJECTION_STATUS.some((s) => s.value === status)) {
    return { error: "সঠিক অবস্থা নির্বাচন করুন।" };
  }
  const adminNote = str(fd, "adminNote", 1000);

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
  if (!Number.isInteger(id) || id <= 0) return { error: "অবৈধ অভিযোগ আইডি।" };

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
  if (!Number.isInteger(notifId) || notifId <= 0) return;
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
  if (!Number.isInteger(orderId) || orderId <= 0) return;
  await db.update(orders).set({ status: "confirmed" }).where(and(eq(orders.id, orderId), eq(orders.status, "new")));
  await db
    .update(orderNotifications)
    .set({ status: "read", readAt: new Date() })
    .where(
      notifId && notifId > 0
        ? and(eq(orderNotifications.id, notifId), eq(orderNotifications.channel, "dashboard"))
        : and(eq(orderNotifications.orderId, orderId), eq(orderNotifications.channel, "dashboard")),
    );
  revalidateNotificationPaths();
}

/** Re-send an order notification to the configured admin WhatsApp number. */
export async function retryWhatsappAction(orderId: number) {
  await requireAdmin();
  if (!Number.isInteger(orderId) || orderId <= 0) return;
  await dispatchWhatsappForOrder(orderId);
  revalidateNotificationPaths();
}

/** Send a test WhatsApp message to verify provider configuration from Settings or Notifications. */
export async function testWhatsappAction(_p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const custom = str(fd, "testPhone", 30);
  const res = await sendTestWhatsappNotification(custom || undefined);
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
