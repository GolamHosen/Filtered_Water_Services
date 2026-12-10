"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { allowDirectOrder, rateLimit } from "@/lib/auth";
import { fmtDate, labelOf, SLOTS } from "@/lib/constants";
import { placeDirectOrder } from "@/lib/orders";
import { directOrderSchema, parseWithSchema } from "@/lib/validation";

export type DirectOrderState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  switchToExisting?: boolean;
  switchToNew?: boolean;
  order?: {
    id: number;
    dateLabel: string;
    slotLabel: string;
    jars: number;
    total: number;
    depositDue: number;
    createdCustomer: boolean;
  };
};

export async function directOrderAction(_prev: DirectOrderState, fd: FormData): Promise<DirectOrderState> {
  if (!allowDirectOrder()) {
    return { error: "সরাসরি অর্ডার বর্তমানে বন্ধ আছে। অনুগ্রহ করে মোবাইল ওটিপি দিয়ে লগইন করে অর্ডার করুন।" };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`direct-order:${ip}`, 30, 60 * 60 * 1000)) {
    return { error: "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" };
  }

  const parsed = parseWithSchema(directOrderSchema, fd);
  if (!parsed.ok) {
    return { error: parsed.error, fieldErrors: parsed.fieldErrors };
  }
  const d = parsed.data;

  const res = await placeDirectOrder({
    mode: d.mode,
    phone: d.phone,
    date: d.date,
    slot: d.slot,
    jars: d.jars,
    empties: d.empties,
    notes: d.notes,
    newCustomer:
      d.mode === "new"
        ? {
            name: d.name,
            type: d.type,
            institutionName: d.institutionName,
            contactPerson: d.contactPerson,
            areaId: d.areaId ?? 0,
            address: d.address,
            floor: d.floor,
            hasLift: d.hasLift === "yes",
            paymentMethod: d.paymentMethod,
            consent: d.consent,
          }
        : undefined,
  });

  if (!res.ok) {
    return {
      error: res.error,
      switchToExisting: res.existingPhone,
      switchToNew: res.missingPhone,
    };
  }

  revalidatePath("/");
  revalidatePath("/order");
  revalidatePath("/account");
  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/notifications");

  return {
    ok: true,
    order: {
      id: res.orderId,
      dateLabel: fmtDate(d.date),
      slotLabel: labelOf(SLOTS, d.slot),
      jars: d.jars,
      total: res.total,
      depositDue: res.depositDue,
      createdCustomer: res.createdCustomer,
    },
  };
}

