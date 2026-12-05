"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { areas, customers } from "@/db/schema";
import { CUSTOMER_TYPES, INSTITUTION_TYPES, normalizePhone, PAYMENT_METHODS, SLOTS, SURVEY_PRICES, WATER_SOURCES } from "@/lib/constants";
import { bool, int, str, type FormState } from "@/lib/form";
import { rateLimit } from "@/lib/auth";
import { headers } from "next/headers";

const has = (list: readonly { value: string }[], v: string) => list.some((x) => x.value === v);

export async function registerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`reg:${ip}`, 20, 60 * 60 * 1000)) return { error: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" };

  const name = str(fd, "name", 100);
  const phone = normalizePhone(str(fd, "phone", 30));
  const type = str(fd, "type");
  const areaId = int(fd, "areaId", 0);
  const address = str(fd, "address", 300);

  if (name.length < 2) return { error: "আপনার নাম লিখুন।" };
  if (!phone) return { error: "সঠিক মোবাইল নম্বর দিন (যেমন ০১৭XXXXXXXX)।" };
  if (!has(CUSTOMER_TYPES, type)) return { error: "গ্রাহকের ধরন বেছে নিন।" };
  const isInst = INSTITUTION_TYPES.includes(type);
  const institutionName = str(fd, "institutionName", 150);
  const contactPerson = str(fd, "contactPerson", 100);
  if (isInst && (!institutionName || !contactPerson)) return { error: "প্রতিষ্ঠানের নাম ও দায়িত্বপ্রাপ্ত ব্যক্তির নাম দিন।" };
  if (!areaId) return { error: "এলাকা/মহল্লা বেছে নিন।" };
  const [area] = await db.select({ id: areas.id }).from(areas).where(eq(areas.id, areaId));
  if (!area) return { error: "এলাকা সঠিক নয়।" };
  if (address.length < 3) return { error: "বিস্তারিত ঠিকানা ও কাছের পরিচিত স্থান লিখুন।" };
  if (!bool(fd, "consent")) return { error: "চালিয়ে যেতে তথ্য ব্যবহারের সম্মতি দিতে হবে।" };

  const weeklyJars = Math.max(0, Math.min(int(fd, "weeklyJars", 0), 500));
  const surveyPrice = str(fd, "surveyPrice");
  const payment = str(fd, "paymentMethod");
  const slot = str(fd, "deliveryPref");
  const source = str(fd, "currentSource");
  const latRaw = parseFloat(str(fd, "lat"));
  const lngRaw = parseFloat(str(fd, "lng"));

  const [existing] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
  if (existing) return { error: "এই নম্বরটি আগেই নিবন্ধিত। অনুগ্রহ করে লগইন করুন।" };

  await db.insert(customers).values({
    name,
    phone,
    type,
    institutionName: isInst ? institutionName : "",
    contactPerson: isInst ? contactPerson : "",
    areaId,
    address,
    landmark: str(fd, "landmark", 200),
    lat: Number.isFinite(latRaw) && Math.abs(latRaw) <= 90 ? latRaw : null,
    lng: Number.isFinite(lngRaw) && Math.abs(lngRaw) <= 180 ? lngRaw : null,
    floor: Math.max(0, Math.min(int(fd, "floor", 1), 60)),
    hasLift: str(fd, "hasLift") === "yes",
    weeklyJars,
    surveyPrice: has(SURVEY_PRICES, surveyPrice) ? surveyPrice : null,
    currentSource: has(WATER_SOURCES, source) ? source : null,
    deliveryPref: has(SLOTS, slot) ? slot : null,
    paymentMethod: has(PAYMENT_METHODS, payment) ? payment : "cash",
    consentAt: new Date(),
    promoConsent: bool(fd, "promo"),
    source: "web",
    status: "lead",
  });

  return { ok: true, message: "ধন্যবাদ! আপনার তথ্য জমা হয়েছে।" };
}
