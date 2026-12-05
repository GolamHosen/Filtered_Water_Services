import { and, desc, eq, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { customers, objections } from "@/db/schema";

/** Fetch objection letters joined with customer info (newest first). */
export async function fetchObjections(where?: SQL, limit = 50) {
  return db
    .select({
      id: objections.id,
      customerId: objections.customerId,
      name: objections.name,
      phone: objections.phone,
      category: objections.category,
      subject: objections.subject,
      message: objections.message,
      status: objections.status,
      adminNote: objections.adminNote,
      resolvedAt: objections.resolvedAt,
      createdAt: objections.createdAt,
      customerName: customers.name,
      institutionName: customers.institutionName,
    })
    .from(objections)
    .leftJoin(customers, eq(objections.customerId, customers.id))
    .where(where ? and(where) : undefined)
    .orderBy(desc(objections.createdAt), desc(objections.id))
    .limit(limit);
}

export type ObjectionItem = Awaited<ReturnType<typeof fetchObjections>>[number];

/** Fetch recent objection letters belonging to a customer by ID or matching phone. */
export async function fetchCustomerObjections(customerId: number, phone?: string, limit = 10) {
  const cond = phone
    ? or(eq(objections.customerId, customerId), eq(objections.phone, phone))
    : eq(objections.customerId, customerId);
  return db
    .select()
    .from(objections)
    .where(cond)
    .orderBy(desc(objections.createdAt), desc(objections.id))
    .limit(limit);
}

