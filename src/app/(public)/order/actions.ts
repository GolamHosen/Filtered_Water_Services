"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { allowDirectOrder, rateLimit } from "@/lib/auth";
import { fmtDate, labelOf, normalizePhone, SLOTS } from "@/lib/constants";
import { bool, int, str } from "@/lib/form";
import { placeDirectOrder } from "@/lib/orders";

export type DirectOrderState = {
  ok?: boolean;
  error?: string;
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

  const phone = normalizePhone(str(fd, "phone", 30));
  if (!phone) return { error: "সঠিক মোবাইল নম্বর দিন (যেমন ০১৭XXXXXXXX)।" };

  const mode = str(fd, "mode") === "existing" ? "existing" : "new";
  const date = str(fd, "date");
  const slot = str(fd, "slot");
  const jars = int(fd, "jars", 0);
  const empties = int(fd, "empties", 0);
  const notes = str(fd, "notes", 300);

  const res = await placeDirectOrder({
    mode,
    phone,
    date,
    slot,
    jars,
    empties,
    notes,
    newCustomer:
      mode === "new"
        ? {
            name: str(fd, "name", 100),
            type: str(fd, "type") || "family",
            institutionName: str(fd, "institutionName", 150),
            contactPerson: str(fd, "contactPerson", 100),
            areaId: int(fd, "areaId", 0),
            address: str(fd, "address", 300),
            floor: int(fd, "floor", 1),
            hasLift: str(fd, "hasLift") === "yes",
            paymentMethod: str(fd, "paymentMethod") || "cash",
            consent: bool(fd, "consent"),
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
      dateLabel: fmtDate(date),
      slotLabel: labelOf(SLOTS, slot),
      jars,
      total: res.total,
      depositDue: res.depositDue,
      createdCustomer: res.createdCustomer,
    },
  };
}

