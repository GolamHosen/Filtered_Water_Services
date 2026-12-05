"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { customers, objections } from "@/db/schema";
import { getCustomer, rateLimit } from "@/lib/auth";
import { normalizePhone, OBJECTION_CATEGORIES } from "@/lib/constants";
import { str, type FormState } from "@/lib/form";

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

  if (loggedCust) {
    name = str(fd, "name", 100) || loggedCust.institutionName || loggedCust.name;
    phone = loggedCust.phone;
  } else {
    name = str(fd, "name", 100);
    if (name.length < 2) return { error: "অনুগ্রহ করে আপনার নাম লিখুন।" };
    phone = normalizePhone(str(fd, "phone", 30));
    if (!phone) return { error: "সঠিক মোবাইল নম্বর দিন (যেমন ০১৭XXXXXXXX)।" };

    const [matched] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, phone));
    if (matched) customerId = matched.id;
  }

  const category = str(fd, "category", 40);
  if (!OBJECTION_CATEGORIES.some((c) => c.value === category)) {
    return { error: "অভিযোগের ধরন নির্বাচন করুন।" };
  }

  const subject = str(fd, "subject", 150);
  if (subject.length < 3) return { error: "অভিযোগের সংক্ষিপ্ত বিষয় লিখুন (কমপক্ষে ৩ অক্ষর)।" };

  const message = str(fd, "message", 2000);
  if (message.length < 10) return { error: "বিস্তারিত অভিযোগপত্র লিখুন (কমপক্ষে ১০ অক্ষর)।" };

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

