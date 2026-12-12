export const CUSTOMER_TYPES = [
  { value: "family", label: "পরিবার" },
  { value: "mess", label: "মেস" },
  { value: "shop", label: "দোকান" },
  { value: "office", label: "অফিস" },
  { value: "ngo", label: "এনজিও" },
  { value: "school", label: "স্কুল-কলেজ" },
  { value: "hospital", label: "হাসপাতাল" },
  { value: "hotel", label: "হোটেল" },
] as const;

export const INSTITUTION_TYPES = ["mess", "shop", "office", "ngo", "school", "hospital", "hotel"];

export const SLOTS = [
  { value: "morning", label: "সকাল (৮টা–১১টা)", short: "সকাল" },
  { value: "noon", label: "দুপুর (১১টা–২টা)", short: "দুপুর" },
  { value: "evening", label: "বিকাল (২টা–৫টা)", short: "বিকাল" },
] as const;

export const WATER_SOURCES = [
  { value: "tubewell", label: "টিউবওয়েল" },
  { value: "filter", label: "নিজস্ব ফিল্টার" },
  { value: "jar", label: "অন্য জার কোম্পানি" },
] as const;

export const SURVEY_PRICES = [
  { value: "30", label: "৩০ টাকা" },
  { value: "35", label: "৩৫ টাকা" },
  { value: "40", label: "৪০ টাকা" },
  { value: "no", label: "কিনব না" },
] as const;

export const PAYMENT_METHODS = [
  { value: "cash", label: "ক্যাশ" },
  { value: "bkash", label: "বিকাশ" },
  { value: "nagad", label: "নগদ" },
  { value: "monthly", label: "মাসিক বিল" },
] as const;

export const ORDER_STATUS = [
  { value: "new", label: "নতুন", tone: "amber" },
  { value: "confirmed", label: "নিশ্চিত", tone: "sky" },
  { value: "delivered", label: "ডেলিভারি হয়েছে", tone: "green" },
  { value: "cancelled", label: "বাতিল", tone: "red" },
] as const;

export const CUSTOMER_STATUS = [
  { value: "lead", label: "লিড (সার্ভে)", tone: "slate" },
  { value: "active", label: "সক্রিয়", tone: "green" },
  { value: "inactive", label: "নিষ্ক্রিয়", tone: "amber" },
] as const;

export const FREQUENCIES = [
  { value: "daily", label: "প্রতিদিন", days: 1 },
  { value: "every2", label: "প্রতি ২ দিনে", days: 2 },
  { value: "weekly", label: "প্রতি সপ্তাহে", days: 7 },
] as const;

export const LEDGER_REASONS = [
  { value: "issue", label: "জার দেওয়া হয়েছে" },
  { value: "return", label: "খালি জার ফেরত" },
  { value: "damage", label: "জার নষ্ট" },
  { value: "lost", label: "জার হারানো" },
  { value: "adjust", label: "সমন্বয়" },
] as const;

export const EXPENSE_CATEGORIES = [
  { value: "power", label: "বিদ্যুৎ" },
  { value: "filters", label: "ফিল্টার/মেমব্রেন" },
  { value: "caps", label: "ক্যাপ/সিল" },
  { value: "fuel", label: "জ্বালানি/ডেলিভারি" },
  { value: "salary", label: "বেতন" },
  { value: "rent", label: "ভাড়া" },
  { value: "jars", label: "জার ক্রয়" },
  { value: "water", label: "পানি/কাঁচামাল" },
  { value: "other", label: "অন্যান্য" },
] as const;

export const SAMPLE_STAGES = [
  { value: "raw", label: "কাঁচা পানি" },
  { value: "treated", label: "RO/UV-র পর" },
  { value: "filled", label: "ভরা জার" },
] as const;

export const LAB_RESULTS = [
  { value: "pending", label: "অপেক্ষমাণ" },
  { value: "pass", label: "মানসম্মত" },
  { value: "fail", label: "মান পূরণ করেনি" },
] as const;

export const OBJECTION_CATEGORIES = [
  { value: "delivery", label: "ডেলিভারি দেরি / সমস্যা" },
  { value: "water", label: "পানির স্বাদ / মান" },
  { value: "jar", label: "জারের পরিচ্ছন্নতা / ফাটল" },
  { value: "behavior", label: "স্টাফ ব্যবহার / সেবা" },
  { value: "billing", label: "বিল / পেমেন্ট সংক্রান্ত" },
  { value: "other", label: "অন্যান্য" },
] as const;

export const OBJECTION_STATUS = [
  { value: "new", label: "নতুন", tone: "red" },
  { value: "reviewing", label: "পর্যালোচনাধীন", tone: "amber" },
  { value: "resolved", label: "সমাধান হয়েছে", tone: "green" },
] as const;

export const NOTIFICATION_STATUS = [
  { value: "unread", label: "নতুন (অপঠিত)", tone: "red" },
  { value: "read", label: "পড়া হয়েছে", tone: "slate" },
  { value: "pending", label: "পাঠানো হচ্ছে", tone: "amber" },
  { value: "sent", label: "পাঠানো হয়েছে", tone: "green" },
  { value: "failed", label: "ব্যর্থ হয়েছে", tone: "red" },
  { value: "simulated", label: "সিমুলেটেড (লগ)", tone: "sky" },
  { value: "skipped", label: "বাদ পড়েছে", tone: "slate" },
] as const;

export const ORDER_SOURCE_LABELS: Record<string, string> = {
  web: "ওয়েব অর্ডার",
  phone: "ফোন কল",
  staff: "স্টাফ এন্ট্রি",
  subscription: "নিয়মিত অর্ডার",
};

export function labelOf(list: readonly { value: string; label: string }[], value: string | null | undefined) {
  return list.find((i) => i.value === value)?.label ?? value ?? "—";
}

export function toneOf(list: readonly { value: string; tone: string }[], value: string | null | undefined) {
  return list.find((i) => i.value === value)?.tone ?? "slate";
}

// ---------- formatting helpers ----------
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

export function bn(value: number | string | null | undefined) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export function taka(value: number | null | undefined) {
  const n = Math.round(value ?? 0);
  return `৳${bn(n.toLocaleString("en-US"))}`;
}

export function todayDhaka(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
}

export function dhakaHour(): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", hourCycle: "h23" }).format(new Date()),
  );
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function fmtDate(dateStr: string | null | undefined) {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr}T00:00:00Z`);
  return new Intl.DateTimeFormat("bn-BD", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(d);
}

export function fmtDay(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return new Intl.DateTimeFormat("bn-BD", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(d);
}

export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(d));
}

export function normalizePhone(input: string): string | null {
  let p = input
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[\s\-()]/g, "");
  if (p.startsWith("+880")) p = "0" + p.slice(4);
  else if (p.startsWith("880")) p = "0" + p.slice(3);
  return /^01[3-9]\d{8}$/.test(p) ? p : null;
}
