"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { customers, orders, payments, subscriptions } from "@/db/schema";
import { clearCustomerSession, requireCustomer } from "@/lib/auth";
import { addDays, FREQUENCIES, todayDhaka } from "@/lib/constants";
import { int, isDate, str, type FormState } from "@/lib/form";
import { placeOrder } from "@/lib/orders";

export async function placeOrderAction(_p: FormState, fd: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const r = await placeOrder({
    customerId: c.id,
    date: str(fd, "date"),
    slot: str(fd, "slot"),
    jars: int(fd, "jars", 0),
    empties: int(fd, "empties", 0),
    notes: str(fd, "notes", 300),
    source: "web",
    staff: false,
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/account");
  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/notifications");
  return {
    ok: true,
    message: `অর্ডার গৃহীত হয়েছে! মোট ৳${r.total}${r.depositDue ? ` + জারের জামানত ৳${r.depositDue} (ডেলিভারির সময় দিতে হবে)` : ""}।`,
  };
}

export async function cancelOrderAction(orderId: number) {
  const c = await requireCustomer();
  await db
    .update(orders)
    .set({ status: "cancelled" })
    .where(and(eq(orders.id, orderId), eq(orders.customerId, c.id), inArray(orders.status, ["new", "confirmed"])));
  revalidatePath("/account");
}

export async function notifyPaymentAction(_p: FormState, fd: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const amount = int(fd, "amount", 0);
  const method = str(fd, "method");
  const trxId = str(fd, "trxId", 40);
  if (amount < 1 || amount > 100000) return { error: "টাকার পরিমাণ সঠিক দিন।" };
  if (!["bkash", "nagad"].includes(method)) return { error: "বিকাশ বা নগদ বেছে নিন।" };
  if (trxId.length < 6) return { error: "ট্রানজ্যাকশন আইডি (TrxID) দিন।" };
  await db.insert(payments).values({ customerId: c.id, amount, method, trxId, date: todayDhaka(), status: "pending", note: "গ্রাহকের জানানো পেমেন্ট — যাচাই বাকি" });
  revalidatePath("/account");
  return { ok: true, message: "পেমেন্টের তথ্য জমা হয়েছে। যাচাইয়ের পর হিসাবে যুক্ত হবে।" };
}

export async function createSubscriptionAction(_p: FormState, fd: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const freq = str(fd, "frequency");
  const start = str(fd, "startDate");
  const jars = int(fd, "jars", 0);
  if (!FREQUENCIES.some((f) => f.value === freq)) return { error: "কত দিন পর পর লাগবে বেছে নিন।" };
  if (jars < 1 || jars > 30) return { error: "জারের সংখ্যা ১–৩০ এর মধ্যে দিন।" };
  if (!isDate(start) || start < addDays(todayDhaka(), 1)) return { error: "শুরুর তারিখ আগামীকাল বা তার পরের হতে হবে।" };
  await db.insert(subscriptions).values({ customerId: c.id, jars, frequency: freq, slot: str(fd, "slot") || "morning", nextDate: start });
  revalidatePath("/account");
  return { ok: true, message: "নিয়মিত অর্ডার চালু হয়েছে।" };
}

export async function pauseSubscriptionAction(id: number, fd: FormData) {
  const c = await requireCustomer();
  const until = str(fd, "until");
  if (!isDate(until)) return;
  await db.update(subscriptions).set({ pausedUntil: until }).where(and(eq(subscriptions.id, id), eq(subscriptions.customerId, c.id)));
  revalidatePath("/account");
}

export async function resumeSubscriptionAction(id: number) {
  const c = await requireCustomer();
  await db.update(subscriptions).set({ pausedUntil: null }).where(and(eq(subscriptions.id, id), eq(subscriptions.customerId, c.id)));
  revalidatePath("/account");
}

export async function stopSubscriptionAction(id: number) {
  const c = await requireCustomer();
  await db.update(subscriptions).set({ active: false }).where(and(eq(subscriptions.id, id), eq(subscriptions.customerId, c.id)));
  revalidatePath("/account");
}

export async function requestDeletionAction() {
  const c = await requireCustomer();
  await db.update(customers).set({ deletionRequestedAt: new Date() }).where(eq(customers.id, c.id));
  revalidatePath("/account");
}

export async function logoutAction() {
  await clearCustomerSession();
  redirect("/");
}
