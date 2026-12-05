import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";

const SECRET = process.env.SESSION_SECRET || "nachole-water-dev-secret-change-me";

function sign(value: string) {
  return crypto.createHmac("sha256", SECRET).update(value).digest("base64url");
}

export function hashCode(phone: string, code: string) {
  return crypto.createHmac("sha256", SECRET).update(`${phone}:${code}`).digest("hex");
}

export function safeEqual(a: string, b: string) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function makeToken(payload: Record<string, unknown>, ttlSeconds: number) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlSeconds * 1000 })).toString("base64url");
  return `${body}.${sign(body)}`;
}

function readToken<T>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp: number };
    if (data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function allowDirectOrder() {
  return process.env.ALLOW_DIRECT_ORDER !== "false";
}

// ---------- staff (admin / delivery) ----------
export type StaffSession = { role: "admin" | "delivery"; name: string };

export function adminPassword() {
  return process.env.ADMIN_PASSWORD || "admin123";
}
export function deliveryPassword() {
  return process.env.DELIVERY_PASSWORD || "delivery123";
}

export async function setStaffSession(role: StaffSession["role"], name: string) {
  const jar = await cookies();
  jar.set("staff_session", makeToken({ role, name }, 60 * 60 * 12), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearStaffSession() {
  (await cookies()).delete("staff_session");
}

export async function getStaff(): Promise<StaffSession | null> {
  const jar = await cookies();
  return readToken<StaffSession>(jar.get("staff_session")?.value);
}

export async function requireAdmin(): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  if (s.role !== "admin") redirect("/admin/delivery");
  return s;
}

export async function requireStaff(): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  return s;
}

// ---------- customers ----------
export async function setCustomerSession(customerId: number) {
  const jar = await cookies();
  jar.set("cust_session", makeToken({ id: customerId }, 60 * 60 * 24 * 30), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearCustomerSession() {
  (await cookies()).delete("cust_session");
}

export async function getCustomer() {
  const jar = await cookies();
  const data = readToken<{ id: number }>(jar.get("cust_session")?.value);
  if (!data) return null;
  const [c] = await db.select().from(customers).where(eq(customers.id, data.id));
  return c ?? null;
}

export async function requireCustomer() {
  const c = await getCustomer();
  if (!c) redirect("/login");
  return c;
}

// ---------- tiny in-memory rate limiter ----------
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  h.n += 1;
  return h.n <= max;
}
