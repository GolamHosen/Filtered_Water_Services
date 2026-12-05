import { cache } from "react";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { areas, settings } from "@/db/schema";

export type Settings = typeof settings.$inferSelect;

const DEFAULT_AREAS = [
  "নাচোল পৌর এলাকা (বাজার ও থানা রোড)",
  "নাচোল রেলস্টেশন এলাকা",
  "কলেজ ও হাসপাতাল এলাকা",
  "নাচোল ইউনিয়ন (গ্রামাঞ্চল)",
  "কসবা ইউনিয়ন",
  "ফতেপুর ইউনিয়ন",
  "নেজামপুর ইউনিয়ন",
];

export const getSettings = cache(async (): Promise<Settings> => {
  let [s] = await db.select().from(settings).where(eq(settings.id, 1));
  if (!s) {
    await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
    [s] = await db.select().from(settings).where(eq(settings.id, 1));
  }
  const [{ n }] = await db.select({ n: count() }).from(areas);
  if (n === 0) {
    await db
      .insert(areas)
      .values(DEFAULT_AREAS.map((name, i) => ({ name, deliveryOrder: i + 1 })));
  }
  return s;
});

/** Theoretical jars from measured output: (lph x hours + tank) / 20 */
export function rawJarCapacity(s: Settings) {
  return Math.floor((s.measuredLph * s.hoursPerDay + s.tankLitres) / 20);
}

/** Daily jar cap = raw capacity minus safety margin, unless admin overrides. */
export function dailyCap(s: Settings) {
  if (s.capOverride && s.capOverride > 0) return s.capOverride;
  return Math.max(0, rawJarCapacity(s) - s.safetyMargin);
}

export async function getAreas() {
  await getSettings();
  return db.select().from(areas).orderBy(areas.deliveryOrder, areas.id);
}
