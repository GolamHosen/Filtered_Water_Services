"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { areas, customers } from "@/db/schema";
import { rateLimit } from "@/lib/auth";
import { INSTITUTION_TYPES } from "@/lib/constants";
import type { FormState } from "@/lib/form";
import { parseWithSchema, registerSchema } from "@/lib/validation";

export async function registerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`reg:${ip}`, 20, 60 * 60 * 1000)) {
    return { error: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" };
  }

  const parsed = parseWithSchema(registerSchema, fd);
  if (!parsed.ok) {
    return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  }
  const d = parsed.data;

  const [area] = await db.select({ id: areas.id }).from(areas).where(eq(areas.id, d.areaId));
  if (!area) {
    return { error: "এলাকা সঠিক নয়।", fieldErrors: { areaId: "এলাকা সঠিক নয়।" } };
  }

  const [existing] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, d.phone));
  if (existing) {
    return {
      error: "এই নম্বরটি আগেই নিবন্ধিত। অনুগ্রহ করে লগইন করুন।",
      fieldErrors: { phone: "এই নম্বরটি আগেই নিবন্ধিত।" },
    };
  }

  const isInst = INSTITUTION_TYPES.includes(d.type);

  await db.insert(customers).values({
    name: d.name,
    phone: d.phone,
    type: d.type,
    institutionName: isInst ? d.institutionName : "",
    contactPerson: isInst ? d.contactPerson : "",
    areaId: d.areaId,
    address: d.address,
    landmark: d.landmark,
    lat: d.lat,
    lng: d.lng,
    floor: d.floor,
    hasLift: d.hasLift === "yes",
    weeklyJars: d.weeklyJars,
    surveyPrice: d.surveyPrice || null,
    currentSource: d.currentSource || null,
    deliveryPref: d.deliveryPref || null,
    paymentMethod: d.paymentMethod,
    consentAt: new Date(),
    promoConsent: d.promo,
    source: "web",
    status: "lead",
  });

  return { ok: true, message: "ধন্যবাদ! আপনার তথ্য জমা হয়েছে।" };
}
