"use server";

import crypto from "node:crypto";
import { and, count, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { customers, otpCodes } from "@/db/schema";
import { hashCode, rateLimit, setCustomerSession, clearCustomerSession, safeEqual } from "@/lib/auth";
import { normalizePhone } from "@/lib/constants";
import { sendSms, smsConfigured } from "@/lib/sms";

export type OtpResult = { ok: boolean; error?: string; phone?: string; demoCode?: string };

export async function sendOtp(rawPhone: string): Promise<OtpResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, error: "সঠিক মোবাইল নম্বর দিন (যেমন ০১৭XXXXXXXX)।" };
  if (!rateLimit(`otp:${phone}`, 5, 60 * 60 * 1000)) return { ok: false, error: "অনেকবার কোড চাওয়া হয়েছে। এক ঘণ্টা পরে চেষ্টা করুন।" };

  const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
  if (!c) return { ok: false, error: "এই নম্বরে কোনো নিবন্ধন নেই। প্রথমে নিবন্ধন করুন।" };

  const [{ n }] = await db
    .select({ n: count() })
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), gt(otpCodes.createdAt, new Date(Date.now() - 60 * 60 * 1000))));
  if (n >= 6) return { ok: false, error: "অনেকবার কোড চাওয়া হয়েছে। এক ঘণ্টা পরে চেষ্টা করুন।" };

  const code = String(crypto.randomInt(100000, 1000000));
  await db.delete(otpCodes).where(eq(otpCodes.phone, phone));
  await db.insert(otpCodes).values({ phone, codeHash: hashCode(phone, code), expiresAt: new Date(Date.now() + 5 * 60 * 1000) });

  const sent = await sendSms(phone, `আপনার লগইন কোড: ${code}। ৫ মিনিট পর্যন্ত কার্যকর। কাউকে জানাবেন না।`, "otp");
  if (!sent) return { ok: false, error: "এসএমএস পাঠানো যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।" };
  // Demo mode: no SMS gateway is configured, so show the code on screen (never do this in production).
  return { ok: true, phone, demoCode: smsConfigured() ? undefined : code };
}

export async function verifyOtp(rawPhone: string, code: string): Promise<OtpResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, error: "মোবাইল নম্বর সঠিক নয়।" };
  const clean = code.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/\D/g, "");

  const [otp] = await db.select().from(otpCodes).where(eq(otpCodes.phone, phone));
  if (!otp || otp.expiresAt < new Date()) return { ok: false, error: "কোডের মেয়াদ শেষ। নতুন কোড নিন।" };
  if (otp.attempts >= 5) return { ok: false, error: "অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড নিন।" };

  if (!safeEqual(otp.codeHash, hashCode(phone, clean))) {
    await db.update(otpCodes).set({ attempts: otp.attempts + 1 }).where(eq(otpCodes.id, otp.id));
    return { ok: false, error: "কোড ভুল হয়েছে।" };
  }
  const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
  if (!c) return { ok: false, error: "গ্রাহক পাওয়া যায়নি।" };
  await db.delete(otpCodes).where(eq(otpCodes.phone, phone));
  await setCustomerSession(c.id);
  return { ok: true };
}

export async function logoutCustomer() {
  await clearCustomerSession();
}
