import { z } from "zod";
import {
  CUSTOMER_TYPES,
  EXPENSE_CATEGORIES,
  FREQUENCIES,
  INSTITUTION_TYPES,
  LAB_RESULTS,
  LEDGER_REASONS,
  OBJECTION_CATEGORIES,
  OBJECTION_STATUS,
  ORDER_STATUS,
  PAYMENT_METHODS,
  SAMPLE_STAGES,
  SLOTS,
  SURVEY_PRICES,
  WATER_SOURCES,
  normalizePhone,
} from "@/lib/constants";

/** Check whether a report URL is an http(s) URL or a clean relative app path. */
export function isSafeReportUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^(https?:\/\/|\/(?!\/))/.test(url.trim());
}

/** Normalize a local BD mobile or international number into digits-only E.164 without "+". */
export function normalizeWhatsappInput(input: string | null | undefined): string | null {
  if (!input) return null;
  const cleaned = toAsciiDigits(input)
    .replace(/^whatsapp:/i, "")
    .replace(/[\s\-()+]/g, "");
  if (/^01[3-9]\d{8}$/.test(cleaned)) return `88${cleaned}`;
  if (/^8801[3-9]\d{8}$/.test(cleaned)) return cleaned;
  if (/^[1-9]\d{9,14}$/.test(cleaned)) return cleaned;
  return null;
}

/** Convert Bengali numerals (০-৯) to ASCII digits (0-9). */
export function toAsciiDigits(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
}

/** Check YYYY-MM-DD and ensure the calendar date actually exists (e.g. blocks 2026-02-31). */
export function isCalendarDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Extract BD mobile phone from either direct phone input or datalist label like "Name — 017XXXXXXXX". */
export function extractCustomerPhone(raw: unknown): string | null {
  const s = toAsciiDigits(raw);
  if (!s) return null;
  const match = s.match(/(?:\+?88)?(01[3-9]\d{8})/);
  return normalizePhone(match ? match[1] : s);
}

const strVal = (max = 500) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim().slice(0, max) : ""), z.string());

const reqText = (min: number, max: number, minMsg: string, maxMsg?: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z
      .string()
      .min(min, minMsg)
      .max(max, maxMsg ?? `সর্বোচ্চ ${max} অক্ষরের মধ্যে লিখুন।`),
  );

const optText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().max(max, `সর্বোচ্চ ${max} অক্ষরের মধ্যে লিখুন।`),
  );

const bdPhone = (msg = "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)।") =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().transform((s, ctx) => {
      const p = normalizePhone(s);
      if (!p) {
        ctx.addIssue({ code: "custom", message: msg });
        return z.NEVER;
      }
      return p;
    }),
  );

const optBdPhone = (msg = "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)।") =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().transform((s, ctx) => {
      if (!s) return "";
      const p = normalizePhone(s);
      if (!p) {
        ctx.addIssue({ code: "custom", message: msg });
        return z.NEVER;
      }
      return p;
    }),
  );

const optWhatsapp = () =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().transform((s, ctx) => {
      if (!s) return "";
      const wa = normalizeWhatsappInput(s);
      if (!wa) {
        ctx.addIssue({
          code: "custom",
          message: "সঠিক হোয়াটসঅ্যাপ নম্বর দিন (যেমন 01XXXXXXXXX বা +8801XXXXXXXXX)।",
        });
        return z.NEVER;
      }
      return wa;
    }),
  );

const intField = (min: number, max: number, msg: string, fallback?: number) =>
  z.preprocess(
    (v) => {
      const s = toAsciiDigits(v);
      if (s === "" && fallback !== undefined) return fallback;
      return s === "" ? NaN : Number(s);
    },
    z.number({ message: msg }).int(msg).min(min, msg).max(max, msg),
  );

const optIntField = (min: number, max: number, msg: string) =>
  z.preprocess(
    (v) => {
      const s = toAsciiDigits(v);
      return s === "" ? null : Number(s);
    },
    z.number({ message: msg }).int(msg).min(min, msg).max(max, msg).nullable(),
  );

const numField = (min: number, max: number, msg: string, fallback?: number) =>
  z.preprocess(
    (v) => {
      const s = toAsciiDigits(v);
      if (s === "" && fallback !== undefined) return fallback;
      return s === "" ? NaN : Number(s);
    },
    z.number({ message: msg }).finite(msg).min(min, msg).max(max, msg),
  );

const optCoord = (maxAbs: number) =>
  z.preprocess(
    (v) => {
      const s = toAsciiDigits(v);
      return s === "" ? null : Number(s);
    },
    z.number().finite().min(-maxAbs).max(maxAbs).nullable().catch(null),
  );

const dateField = (msg = "সঠিক তারিখ (YYYY-MM-DD) দিন।") =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().refine(isCalendarDate, { message: msg }),
  );

const optDateField = (msg = "সঠিক তারিখ (YYYY-MM-DD) দিন।") =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().refine((s) => s === "" || isCalendarDate(s), { message: msg }),
  );

const checkboxField = z.preprocess(
  (v) => v === true || v === "on" || v === "true" || v === "1",
  z.boolean(),
);

const enumValues = <T extends readonly { value: string }[]>(list: T) =>
  list.map((x) => x.value) as [T[number]["value"], ...T[number]["value"][]];

const enumField = <T extends readonly { value: string }[]>(list: T, msg: string) =>
  z.enum(enumValues(list), { message: msg });

const safeReportUrl = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().slice(0, 500) : ""),
  z.string().refine((u) => !u || isSafeReportUrl(u), {
    message: "রিপোর্ট লিংক http:// বা https:// দিয়ে শুরু হতে হবে অথবা আপলোডেড ফাইলের পাথ হতে হবে।",
  }),
);

// ---------- Shared Isomorphic Validation Schemas ----------

export const sendOtpSchema = z.object({
  phone: bdPhone(),
});

export const verifyOtpSchema = z.object({
  phone: bdPhone("মোবাইল নম্বর সঠিক নয়।"),
  code: z.preprocess(
    (v) => toAsciiDigits(v).replace(/\D/g, ""),
    z.string().regex(/^\d{6}$/, "৬ সংখ্যার ওটিপি কোড দিন।"),
  ),
});

export const registerSchema = z
  .object({
    name: reqText(2, 100, "আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।"),
    phone: bdPhone(),
    type: enumField(CUSTOMER_TYPES, "গ্রাহকের ধরন বেছে নিন।"),
    institutionName: optText(150),
    contactPerson: optText(100),
    areaId: intField(1, 1_000_000, "এলাকা/মহল্লা বেছে নিন।"),
    address: reqText(3, 300, "বিস্তারিত ঠিকানা ও কাছের পরিচিত স্থান লিখুন।"),
    landmark: optText(200),
    lat: optCoord(90),
    lng: optCoord(180),
    floor: intField(0, 60, "তলা ০ থেকে ৬০-এর মধ্যে দিন।", 1),
    hasLift: z.preprocess((v) => (v === "yes" ? "yes" : "no"), z.enum(["yes", "no"])),
    weeklyJars: intField(0, 500, "সাপ্তাহিক জার সংখ্যা ০ থেকে ৫০০-এর মধ্যে দিন।", 0),
    surveyPrice: z.preprocess(
      (v) => (typeof v === "string" ? v.trim() : ""),
      z.string().refine((v) => v === "" || SURVEY_PRICES.some((p) => p.value === v), "পছন্দের দাম সঠিক নয়।"),
    ),
    currentSource: z.preprocess(
      (v) => (typeof v === "string" ? v.trim() : ""),
      z.string().refine((v) => v === "" || WATER_SOURCES.some((w) => w.value === v), "বর্তমান পানির উৎস সঠিক নয়।"),
    ),
    deliveryPref: z.preprocess(
      (v) => (typeof v === "string" ? v.trim() : ""),
      z.string().refine((v) => v === "" || SLOTS.some((s) => s.value === v), "ডেলিভারির সময় সঠিক নয়।"),
    ),
    paymentMethod: z.preprocess(
      (v) => (typeof v === "string" && v.trim() ? v.trim() : "cash"),
      enumField(PAYMENT_METHODS, "পেমেন্ট পদ্ধতি বেছে নিন।"),
    ),
    consent: checkboxField.refine((v) => v, { message: "চালিয়ে যেতে তথ্য ব্যবহারের সম্মতি দিতে হবে।" }),
    promo: checkboxField,
  })
  .superRefine((data, ctx) => {
    if (INSTITUTION_TYPES.includes(data.type)) {
      if (data.institutionName.length < 2) {
        ctx.addIssue({
          code: "custom",
          path: ["institutionName"],
          message: "প্রতিষ্ঠানের নাম লিখুন (কমপক্ষে ২ অক্ষর)।",
        });
      }
      if (data.contactPerson.length < 2) {
        ctx.addIssue({
          code: "custom",
          path: ["contactPerson"],
          message: "দায়িত্বপ্রাপ্ত ব্যক্তির নাম লিখুন (কমপক্ষে ২ অক্ষর)।",
        });
      }
    }
  });

export const directOrderSchema = z
  .object({
    mode: z.enum(["new", "existing"], { message: "গ্রাহকের ধরন নির্বাচন করুন।" }),
    phone: bdPhone(),
    name: optText(100),
    type: z.preprocess(
      (v) => (typeof v === "string" && v.trim() ? v.trim() : "family"),
      enumField(CUSTOMER_TYPES, "গ্রাহকের ধরন বেছে নিন।"),
    ),
    institutionName: optText(150),
    contactPerson: optText(100),
    areaId: optIntField(1, 1_000_000, "এলাকা/মহল্লা বেছে নিন।"),
    address: optText(300),
    floor: intField(0, 60, "তলা ০ থেকে ৬০-এর মধ্যে দিন।", 1),
    hasLift: z.preprocess((v) => (v === "yes" ? "yes" : "no"), z.enum(["yes", "no"])),
    paymentMethod: z.preprocess(
      (v) => (typeof v === "string" && v.trim() ? v.trim() : "cash"),
      enumField(PAYMENT_METHODS, "পেমেন্ট পদ্ধতি বেছে নিন।"),
    ),
    consent: checkboxField,
    date: dateField("ডেলিভারির তারিখ নির্বাচন করুন।"),
    slot: enumField(SLOTS, "ডেলিভারির সময় নির্বাচন করুন।"),
    jars: intField(1, 50, "জারের সংখ্যা ১ থেকে ৫০-এর মধ্যে দিন।"),
    empties: intField(0, 100, "খালি জারের সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন।", 0),
    notes: optText(300),
  })
  .superRefine((data, ctx) => {
    if (data.mode !== "new") return;
    if (data.name.length < 2) {
      ctx.addIssue({ code: "custom", path: ["name"], message: "আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)।" });
    }
    if (INSTITUTION_TYPES.includes(data.type)) {
      if (data.institutionName.length < 2) {
        ctx.addIssue({
          code: "custom",
          path: ["institutionName"],
          message: "প্রতিষ্ঠানের নাম লিখুন।",
        });
      }
      if (data.contactPerson.length < 2) {
        ctx.addIssue({
          code: "custom",
          path: ["contactPerson"],
          message: "দায়িত্বপ্রাপ্ত ব্যক্তির নাম লিখুন।",
        });
      }
    }
    if (!data.areaId) {
      ctx.addIssue({ code: "custom", path: ["areaId"], message: "এলাকা/মহল্লা বেছে নিন।" });
    }
    if (data.address.length < 3) {
      ctx.addIssue({ code: "custom", path: ["address"], message: "বিস্তারিত ঠিকানা ও কাছের পরিচিত স্থান লিখুন।" });
    }
    if (!data.consent) {
      ctx.addIssue({ code: "custom", path: ["consent"], message: "চালিয়ে যেতে সম্মতি দিন।" });
    }
  });

export const accountOrderSchema = z.object({
  date: dateField("ডেলিভারির তারিখ নির্বাচন করুন।"),
  slot: enumField(SLOTS, "ডেলিভারির সময় নির্বাচন করুন।"),
  jars: intField(1, 50, "জারের সংখ্যা ১ থেকে ৫০-এর মধ্যে দিন।"),
  empties: intField(0, 100, "খালি জারের সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন।", 0),
  notes: optText(300),
});

export const paymentNotifySchema = z.object({
  method: z.enum(["bkash", "nagad"], { message: "বিকাশ বা নগদ বেছে নিন।" }),
  amount: intField(1, 100_000, "টাকার পরিমাণ ১ থেকে ১,০০,০০০-এর মধ্যে দিন।"),
  trxId: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toUpperCase() : ""),
    z
      .string()
      .min(6, "কমপক্ষে ৬ অক্ষরের ট্রানজ্যাকশন আইডি (TrxID) দিন।")
      .max(40, "TrxID সর্বোচ্চ ৪০ অক্ষরের মধ্যে দিন।")
      .regex(/^[A-Z0-9_-]+$/, "TrxID-তে শুধু ইংরেজি অক্ষর ও সংখ্যা দিন।"),
  ),
});

export const subscriptionCreateSchema = z.object({
  jars: intField(1, 30, "জারের সংখ্যা ১ থেকে ৩০-এর মধ্যে দিন।"),
  frequency: enumField(FREQUENCIES, "কত দিন পর পর লাগবে বেছে নিন।"),
  slot: enumField(SLOTS, "ডেলিভারির সময় বেছে নিন।"),
  startDate: dateField("সঠিক শুরুর তারিখ দিন।"),
});

export const publicObjectionSchema = z.object({
  name: reqText(2, 100, "অনুগ্রহ করে আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)।"),
  phone: bdPhone(),
  category: enumField(OBJECTION_CATEGORIES, "অভিযোগের ধরন নির্বাচন করুন।"),
  subject: reqText(3, 150, "অভিযোগের সংক্ষিপ্ত বিষয় লিখুন (কমপক্ষে ৩ অক্ষর)।"),
  message: reqText(10, 2000, "বিস্তারিত অভিযোগপত্র লিখুন (কমপক্ষে ১০ অক্ষর)।"),
});

export const loggedCustomerObjectionSchema = z.object({
  name: optText(100),
  category: enumField(OBJECTION_CATEGORIES, "অভিযোগের ধরন নির্বাচন করুন।"),
  subject: reqText(3, 150, "অভিযোগের সংক্ষিপ্ত বিষয় লিখুন (কমপক্ষে ৩ অক্ষর)।"),
  message: reqText(10, 2000, "বিস্তারিত অভিযোগপত্র লিখুন (কমপক্ষে ১০ অক্ষর)।"),
});

export const privacyDeletionSchema = z.object({
  phone: bdPhone(),
});

export const staffLoginSchema = z.object({
  name: optText(60),
  password: reqText(1, 100, "পাসওয়ার্ড লিখুন।"),
});

export const staffOrderSchema = z
  .object({
    customer: optText(150),
    customerId: optIntField(1, 1_000_000, "গ্রাহক আইডি সঠিক নয়।"),
    date: dateField("ডেলিভারির তারিখ দিন।"),
    slot: enumField(SLOTS, "ডেলিভারির সময় বেছে নিন।"),
    jars: intField(1, 50, "জার সংখ্যা ১ থেকে ৫০-এর মধ্যে দিন।"),
    empties: intField(0, 100, "খালি জার সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন।", 0),
    source: z.enum(["phone", "staff"]).catch("staff"),
    notes: optText(300),
    force: checkboxField,
  })
  .superRefine((data, ctx) => {
    const phone = extractCustomerPhone(data.customer);
    if (!phone && !data.customerId) {
      ctx.addIssue({
        code: "custom",
        path: ["customer"],
        message: "গ্রাহকের সঠিক মোবাইল নম্বর দিন বা তালিকা থেকে বেছে নিন।",
      });
    }
  });

const customerFieldsCore = z.object({
  name: reqText(2, 100, "গ্রাহকের নাম লিখুন (কমপক্ষে ২ অক্ষর)।"),
  type: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "family"),
    enumField(CUSTOMER_TYPES, "গ্রাহকের ধরন বেছে নিন।"),
  ),
  institutionName: optText(150),
  contactPerson: optText(100),
  areaId: optIntField(1, 1_000_000, "এলাকা সঠিক নয়।"),
  address: optText(300),
  landmark: optText(200),
  floor: intField(0, 60, "তলা ০ থেকে ৬০-এর মধ্যে দিন।", 1),
  hasLift: checkboxField,
  weeklyJars: intField(0, 500, "সাপ্তাহিক জার ০ থেকে ৫০০-এর মধ্যে দিন।", 0),
  pricePerJar: optIntField(1, 5000, "চুক্তি দাম ১ থেকে ৫,০০০ টাকার মধ্যে দিন।"),
  paymentMethod: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "cash"),
    enumField(PAYMENT_METHODS, "পেমেন্ট পদ্ধতি বেছে নিন।"),
  ),
  notes: optText(1000),
  status: z.enum(["lead", "active", "inactive"]).catch("active"),
});

export const adminCreateCustomerSchema = customerFieldsCore
  .extend({
    phone: bdPhone(),
    surveyPrice: optText(20),
    consent: checkboxField,
  })
  .superRefine((data, ctx) => {
    if (INSTITUTION_TYPES.includes(data.type) && data.institutionName.length < 2) {
      ctx.addIssue({ code: "custom", path: ["institutionName"], message: "প্রতিষ্ঠানের নাম দিন।" });
    }
  });

export const adminUpdateCustomerSchema = customerFieldsCore.superRefine((data, ctx) => {
  if (INSTITUTION_TYPES.includes(data.type) && data.institutionName.length < 2) {
    ctx.addIssue({ code: "custom", path: ["institutionName"], message: "প্রতিষ্ঠানের নাম দিন।" });
  }
});

export const ledgerSchema = z
  .object({
    reason: enumField(LEDGER_REASONS, "কারণ নির্বাচন করুন।"),
    qty: intField(0, 100, "জার সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন।", 0),
    deposit: intField(0, 100_000, "জামানত ০ থেকে ১,০০,০০০ টাকার মধ্যে দিন।", 0),
    dir: z.enum(["plus", "minus"]).catch("plus"),
    note: optText(200),
  })
  .superRefine((data, ctx) => {
    if (data.qty === 0 && data.deposit === 0) {
      ctx.addIssue({ code: "custom", path: ["qty"], message: "জার সংখ্যা অথবা জামানতের টাকা দিন।" });
    }
  });

export const adminPaymentSchema = z.object({
  amount: intField(1, 100_000, "টাকার পরিমাণ ১ থেকে ১,০০,০০০-এর মধ্যে দিন।"),
  method: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "cash"),
    enumField(PAYMENT_METHODS, "পেমেন্ট পদ্ধতি বেছে নিন।"),
  ),
  trxId: optText(40),
  note: optText(200),
});

export const quickPaymentSchema = z
  .object({
    customer: optText(150),
    customerId: optIntField(1, 1_000_000, "গ্রাহক আইডি সঠিক নয়।"),
    amount: intField(1, 100_000, "টাকার পরিমাণ ১ থেকে ১,০০,০০০-এর মধ্যে দিন।"),
    method: z.preprocess(
      (v) => (typeof v === "string" && v.trim() ? v.trim() : "cash"),
      enumField(PAYMENT_METHODS, "পেমেন্ট পদ্ধতি বেছে নিন।"),
    ),
    trxId: optText(40),
    date: optDateField("পেমেন্টের তারিখ সঠিক নয়।"),
    note: optText(200),
  })
  .superRefine((data, ctx) => {
    if (!extractCustomerPhone(data.customer) && !data.customerId) {
      ctx.addIssue({
        code: "custom",
        path: ["customer"],
        message: "গ্রাহকের সঠিক মোবাইল নম্বর দিন বা তালিকা থেকে বেছে নিন।",
      });
    }
  });

export const staffSubscriptionSchema = z.object({
  customer: z.preprocess(
    (v) => extractCustomerPhone(v) ?? "",
    z.string().min(1, "গ্রাহকের সঠিক মোবাইল নম্বর দিন।"),
  ),
  startDate: dateField("সঠিক শুরুর তারিখ দিন।"),
  jars: intField(1, 50, "জারের সংখ্যা ১ থেকে ৫০-এর মধ্যে দিন।"),
  frequency: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "weekly"),
    enumField(FREQUENCIES, "ফ্রিকোয়েন্সি নির্বাচন করুন।"),
  ),
  slot: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "morning"),
    enumField(SLOTS, "সময় নির্বাচন করুন।"),
  ),
});

export const generateOrdersSchema = z.object({
  days: intField(0, 14, "দিনের সংখ্যা ০ থেকে ১৪-এর মধ্যে দিন।", 1),
});

export const customSmsSchema = z.object({
  phone: bdPhone(),
  message: reqText(1, 300, "বার্তা লিখুন (সর্বোচ্চ ৩০০ অক্ষর)।"),
});

export const productionSchema = z
  .object({
    date: optDateField("সঠিক তারিখ দিন।"),
    machineHours: numField(0, 24, "মেশিন ঘণ্টা ০ থেকে ২৪-এর মধ্যে দিন।", 0),
    litres: intField(0, 100_000, "লিটার ০ থেকে ১,০০,০০০-এর মধ্যে দিন।", 0),
    jarsFilled: intField(0, 10_000, "ভরা জার ০ থেকে ১০,০০০-এর মধ্যে দিন।", 0),
    jarsRejected: intField(0, 10_000, "বাতিল জার ০ থেকে ১০,০০০-এর মধ্যে দিন।", 0),
    note: optText(200),
  })
  .superRefine((data, ctx) => {
    if (data.machineHours === 0 && data.litres === 0 && data.jarsFilled === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["litres"],
        message: "কমপক্ষে মেশিন ঘণ্টা, লিটার অথবা ভরা জারের সংখ্যা দিন।",
      });
    }
  });

export const washSchema = z.object({
  date: optDateField("সঠিক তারিখ দিন।"),
  batch: optText(50),
  jarsWashed: intField(1, 10_000, "ধোয়া জারের সংখ্যা কমপক্ষে ১ দিন।"),
  jarsRejected: intField(0, 10_000, "বাতিল জার ০ থেকে ১০,০০০-এর মধ্যে দিন।", 0),
  staffName: optText(60),
  note: optText(200),
});

export const stockSchema = z.object({
  date: optDateField("সঠিক তারিখ দিন।"),
  filledJars: intField(0, 50_000, "ভরা জারের সংখ্যা ০ বা তার বেশি দিন।", 0),
  tankLitres: intField(0, 500_000, "ট্যাংকের পানি ০ বা তার বেশি দিন।", 0),
  supplier: optText(100),
  note: optText(200),
});

export const labTestSchema = z.object({
  date: optDateField("সঠিক তারিখ দিন।"),
  sampleStage: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "raw"),
    enumField(SAMPLE_STAGES, "নমুনার ধাপ নির্বাচন করুন।"),
  ),
  labName: optText(150),
  parameters: optText(500),
  result: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "pending"),
    enumField(LAB_RESULTS, "পরীক্ষার ফলাফল নির্বাচন করুন।"),
  ),
  fileUrl: safeReportUrl,
  publicVisible: checkboxField,
});

export const maintenanceSchema = z.object({
  item: reqText(2, 100, "রক্ষণাবেক্ষণ আইটেমের নাম লিখুন (কমপক্ষে ২ অক্ষর)।"),
  lastChangedOn: optDateField("সর্বশেষ বদলের তারিখ সঠিক নয়।"),
  nextDueOn: optDateField("পরবর্তী বদলের তারিখ সঠিক নয়।"),
  criteria: optText(300),
  note: optText(200),
});

export const expenseSchema = z.object({
  date: optDateField("সঠিক তারিখ দিন।"),
  category: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "other"),
    enumField(EXPENSE_CATEGORIES, "খরচের খাত বেছে নিন।"),
  ),
  amount: intField(1, 10_000_000, "খরচের পরিমাণ কমপক্ষে ১ টাকা দিন।"),
  note: optText(200),
});

export const settingsSchema = z.object({
  businessName: optText(80),
  measuredLph: intField(1, 50_000, "মেশিনের আউটপুট কমপক্ষে ১ লি./ঘণ্টা দিন।", 120),
  hoursPerDay: intField(1, 24, "দৈনিক কাজের ঘণ্টা ১ থেকে ২৪-এর মধ্যে দিন।", 12),
  tankLitres: intField(0, 500_000, "ট্যাংকের ধারণক্ষমতা সঠিক দিন।", 0),
  safetyMargin: intField(0, 10_000, "নিরাপত্তা মার্জিন সঠিক দিন।", 0),
  capOverride: optIntField(1, 50_000, "দৈনিক সীমা ১ থেকে ৫০,০০০-এর মধ্যে দিন।"),
  defaultPrice: intField(1, 5_000, "প্রতি জারের দাম কমপক্ষে ১ টাকা দিন।", 35),
  depositPerJar: intField(0, 5_000, "জারের জামানত ০ থেকে ৫,০০০ টাকার মধ্যে দিন।", 0),
  stairChargePerJar: intField(0, 1_000, "সিঁড়ি চার্জ ০ থেকে ১,০০০ টাকার মধ্যে দিন।", 0),
  stairFromFloor: intField(1, 60, "সিঁড়ি চার্জ তলা ১ থেকে ৬০-এর মধ্যে দিন।", 3),
  maxJarsOut: intField(1, 500, "সর্বোচ্চ জার সংখ্যা ১ থেকে ৫০০-এর মধ্যে দিন।", 10),
  sameDayCutoffHour: intField(0, 23, "একই দিনের শেষ সময় ০ থেকে ২৩-এর মধ্যে দিন।", 14),
  surveyMode: checkboxField,
  adminPhone: optBdPhone("অ্যাডমিন মোবাইল নম্বর সঠিক নয় (01XXXXXXXXX)।"),
  adminWhatsapp: optWhatsapp(),
  whatsappEnabled: checkboxField,
  bkashNumber: optBdPhone("সঠিক বিকাশ নম্বর দিন (01XXXXXXXXX)।"),
  nagadNumber: optBdPhone("সঠিক নগদ নম্বর দিন (01XXXXXXXXX)।"),
  retentionNote: optText(300),
});

export const areaSchema = z.object({
  name: reqText(2, 100, "এলাকার নাম লিখুন (কমপক্ষে ২ অক্ষর)।"),
  deliveryOrder: intField(0, 9999, "ডেলিভারি ক্রম ০ থেকে ৯৯৯৯-এর মধ্যে দিন।", 99),
  routeDay: optText(50),
});

export const objectionUpdateSchema = z.object({
  status: enumField(OBJECTION_STATUS, "সঠিক অবস্থা নির্বাচন করুন।"),
  adminNote: optText(1000),
});

export const testWhatsappSchema = z.object({
  testPhone: optWhatsapp(),
});

export const orderStatusSchema = enumField(ORDER_STATUS, "অবস্থা সঠিক নয়।");

export const deliveryMarkApiSchema = z.object({
  orderId: z.coerce.number().int("অবৈধ অর্ডার আইডি।").min(1, "অবৈধ অর্ডার আইডি।"),
  jarsDelivered: numField(0, 100, "ডেলিভারি জারের সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন।", 0),
  emptiesCollected: numField(0, 100, "খালি জারের সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন।", 0),
  cashCollected: numField(0, 1_000_000, "নগদ টাকার পরিমাণ সঠিক নয়।", 0),
  depositCollected: numField(0, 1_000_000, "জামানতের পরিমাণ সঠিক নয়।", 0),
});

export const notificationActionApiSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("mark_read"),
    id: z.coerce.number().int("অবৈধ বিজ্ঞপ্তি আইডি।").min(1, "অবৈধ বিজ্ঞপ্তি আইডি।"),
  }),
  z.object({
    action: z.literal("mark_all_read"),
  }),
  z.object({
    action: z.literal("confirm_order"),
    orderId: z.coerce.number().int("অবৈধ অর্ডার আইডি।").min(1, "অবৈধ অর্ডার আইডি।"),
  }),
  z.object({
    action: z.literal("retry_whatsapp"),
    orderId: z.coerce.number().int("অবৈধ অর্ডার আইডি।").min(1, "অবৈধ অর্ডার আইডি।"),
  }),
]);

/** Registry used by Client Components via RSC-safe string key (SchemaKey). */
export const VALIDATION_SCHEMAS = {
  accountOrder: accountOrderSchema,
  paymentNotify: paymentNotifySchema,
  subscriptionCreate: subscriptionCreateSchema,
  publicObjection: publicObjectionSchema,
  loggedObjection: loggedCustomerObjectionSchema,
  privacyDeletion: privacyDeletionSchema,
  staffLogin: staffLoginSchema,
  staffOrder: staffOrderSchema,
  adminCreateCustomer: adminCreateCustomerSchema,
  adminUpdateCustomer: adminUpdateCustomerSchema,
  ledger: ledgerSchema,
  adminPayment: adminPaymentSchema,
  quickPayment: quickPaymentSchema,
  staffSubscription: staffSubscriptionSchema,
  generateOrders: generateOrdersSchema,
  customSms: customSmsSchema,
  production: productionSchema,
  wash: washSchema,
  stock: stockSchema,
  maintenance: maintenanceSchema,
  expense: expenseSchema,
  settings: settingsSchema,
  area: areaSchema,
  objectionUpdate: objectionUpdateSchema,
  testWhatsapp: testWhatsappSchema,
} as const;

export type SchemaKey = keyof typeof VALIDATION_SCHEMAS;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

/** Convert browser/server FormData into a plain object (preserves string/boolean semantics). */
export function formDataToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string") {
      out[k] = v;
    }
  }
  return out;
}

/** Format Zod issues into a field-error map and primary user-facing error message. */
export function formatZodErrors(err: z.ZodError): { error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  const firstError = err.issues[0]?.message || "দয়া করে সব তথ্য সঠিকভাবে পূরণ করুন।";
  return { error: firstError, fieldErrors };
}

/** Validate any plain object or FormData using a Zod schema (isomorphic frontend + backend). */
export function parseWithSchema<S extends z.ZodTypeAny>(
  schema: S,
  input: FormData | Record<string, unknown>,
): ValidationResult<z.infer<S>> {
  const raw = input instanceof FormData ? formDataToObject(input) : input;
  const res = schema.safeParse(raw);
  if (res.success) {
    return { ok: true, data: res.data };
  }
  const { error, fieldErrors } = formatZodErrors(res.error);
  return { ok: false, error, fieldErrors };
}

/** Client-side helper taking an RSC-safe schemaKey + FormData. */
export function validateByKey(key: SchemaKey, fd: FormData): ValidationResult<unknown> {
  return parseWithSchema(VALIDATION_SCHEMAS[key], fd);
}

// Keep unused `strVal` exported in case future forms need bounded generic string fields
export { strVal };
