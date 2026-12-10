"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { customers, orders, payments, subscriptions } from "@/db/schema";
import { clearCustomerSession, requireCustomer } from "@/lib/auth";
import { addDays, todayDhaka } from "@/lib/constants";
import { str, type FormState } from "@/lib/form";
import { placeOrder } from "@/lib/orders";
import {
  accountOrderSchema,
  isCalendarDate,
  parseWithSchema,
  paymentNotifySchema,
  subscriptionCreateSchema,
} from "@/lib/validation";

export async function placeOrderAction(_p: FormState, fd: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const parsed = parseWithSchema(accountOrderSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  const r = await placeOrder({
    customerId: c.id,
    date: d.date,
    slot: d.slot,
    jars: d.jars,
    empties: d.empties,
    notes: d.notes,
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
    message: "অর্ডার গৃহীত হয়েছে!",
  };
}

export async function cancelOrderAction(orderId: number) {
  const c = await requireCustomer();
  if (!Number.isInteger(orderId) || orderId <= 0) return;
  await db
    .update(orders)
    .set({ status: "cancelled" })
    .where(and(eq(orders.id, orderId), eq(orders.customerId, c.id), inArray(orders.status, ["new", "confirmed"])));
  revalidatePath("/account");
}

export async function notifyPaymentAction(_p: FormState, fd: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const parsed = parseWithSchema(paymentNotifySchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  await db.insert(payments).values({
    customerId: c.id,
    amount: d.amount,
    method: d.method,
    trxId: d.trxId,
    date: todayDhaka(),
    status: "pending",
    note: "গ্রাহকের জানানো পেমেন্ট — যাচাই বাকি",
  });
  revalidatePath("/account");
  return { ok: true, message: "পেমেন্টের তথ্য জমা হয়েছে। যাচাইয়ের পর হিসাবে যুক্ত হবে।" };
}

export async function createSubscriptionAction(_p: FormState, fd: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const parsed = parseWithSchema(subscriptionCreateSchema, fd);
  if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  const d = parsed.data;

  if (d.startDate < addDays(todayDhaka(), 1)) {
    return {
      error: "শুরুর তারিখ আগামীকাল বা তার পরের হতে হবে।",
      fieldErrors: { startDate: "শুরুর তারিখ আগামীকাল বা তার পরের হতে হবে।" },
    };
  }
  await db.insert(subscriptions).values({
    customerId: c.id,
    jars: d.jars,
    frequency: d.frequency,
    slot: d.slot,
    nextDate: d.startDate,
  });
  revalidatePath("/account");
  return { ok: true, message: "নিয়মিত অর্ডার চালু হয়েছে।" };
}

export async function pauseSubscriptionAction(id: number, fd: FormData) {
  const c = await requireCustomer();
  if (!Number.isInteger(id) || id <= 0) return;
  const until = str(fd, "until");
  if (!isCalendarDate(until) || until < todayDhaka()) return;
  await db.update(subscriptions).set({ pausedUntil: until }).where(and(eq(subscriptions.id, id), eq(subscriptions.customerId, c.id)));
  revalidatePath("/account");
}

export async function resumeSubscriptionAction(id: number) {
  const c = await requireCustomer();
  if (!Number.isInteger(id) || id <= 0) return;
  await db.update(subscriptions).set({ pausedUntil: null }).where(and(eq(subscriptions.id, id), eq(subscriptions.customerId, c.id)));
  revalidatePath("/account");
}

export async function stopSubscriptionAction(id: number) {
  const c = await requireCustomer();
  if (!Number.isInteger(id) || id <= 0) return;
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
