"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { customers, objections } from "@/db/schema";
import { getCustomer, rateLimit } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { loggedCustomerObjectionSchema, parseWithSchema, publicObjectionSchema } from "@/lib/validation";

/** Submit a customer objection / complaint letter from either /account or public /objection. */
export async function submitObjectionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`objection:${ip}`, 15, 60 * 60 * 1000)) {
    return { error: "অনেকবার চেষ্টা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন।" };
  }

  const loggedCust = await getCustomer();
  let customerId: number | null = loggedCust?.id ?? null;
  let name: string;
  let phone: string | null;
  let category: string;
  let subject: string;
  let message: string;

  if (loggedCust) {
    const parsed = parseWithSchema(loggedCustomerObjectionSchema, fd);
    if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
    name = parsed.data.name || loggedCust.institutionName || loggedCust.name;
    phone = loggedCust.phone;
    category = parsed.data.category;
    subject = parsed.data.subject;
    message = parsed.data.message;
  } else {
    const parsed = parseWithSchema(publicObjectionSchema, fd);
    if (!parsed.ok) return { error: parsed.error, fieldErrors: parsed.fieldErrors };
    name = parsed.data.name;
    phone = parsed.data.phone;
    category = parsed.data.category;
    subject = parsed.data.subject;
    message = parsed.data.message;

    const [matched] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, phone));
    if (matched) customerId = matched.id;
  }

  await db.insert(objections).values({
    customerId,
    name,
    phone,
    category,
    subject,
    message,
    status: "new",
  });

  revalidatePath("/objection");
  revalidatePath("/account");
  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/objections");

  return {
    ok: true,
    message: "আপনার অভিযোগপত্র জমা হয়েছে। অ্যাডমিন দ্রুত এটি দেখে প্রয়োজনীয় ব্যবস্থা নেবেন।",
  };
}
