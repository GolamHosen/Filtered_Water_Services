"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { rateLimit } from "@/lib/auth";
import { normalizePhone } from "@/lib/constants";
import { str, type FormState } from "@/lib/form";

export async function deletionRequestAction(_p: FormState, fd: FormData): Promise<FormState> {
  const phone = normalizePhone(str(fd, "phone", 30));
  if (!phone) return { error: "সঠিক মোবাইল নম্বর দিন।" };
  if (!rateLimit(`del:${phone}`, 3, 60 * 60 * 1000)) return { error: "অনেকবার চেষ্টা করা হয়েছে।" };
  await db.update(customers).set({ deletionRequestedAt: new Date() }).where(eq(customers.phone, phone));
  // Same response whether or not the number exists, so numbers can't be probed.
  return { ok: true, message: "অনুরোধ গ্রহণ করা হয়েছে। আমরা শীঘ্রই যোগাযোগ করব।" };
}
