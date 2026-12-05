import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { areas, orders, payments, subscriptions } from "@/db/schema";
import { Badge, Card, Stat } from "@/components/ui";
import { CustomerObjectionHistory } from "@/components/customer-objection-history";
import { ObjectionForm } from "@/components/objection-form";
import { requireCustomer } from "@/lib/auth";
import {
  addDays, bn, CUSTOMER_TYPES, fmtDate, FREQUENCIES, labelOf, ORDER_STATUS, SLOTS, taka, todayDhaka, toneOf,
} from "@/lib/constants";
import { fetchCustomerObjections } from "@/lib/objections";
import { customerMoney, jarBalance, upcomingDays } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import {
  cancelOrderAction, logoutAction, pauseSubscriptionAction, requestDeletionAction, resumeSubscriptionAction, stopSubscriptionAction,
} from "./actions";
import { OrderForm, PaymentForm, SubscriptionForm } from "./forms";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const c = await requireCustomer();
  const s = await getSettings();
  const today = todayDhaka();

  const [bal, money, history, subs, pendingPays, area, days, myObjections] = await Promise.all([
    jarBalance(c.id),
    customerMoney(c.id),
    db.select().from(orders).where(eq(orders.customerId, c.id)).orderBy(desc(orders.deliveryDate), desc(orders.id)).limit(15),
    db.select().from(subscriptions).where(and(eq(subscriptions.customerId, c.id), eq(subscriptions.active, true))),
    db.select().from(payments).where(and(eq(payments.customerId, c.id), eq(payments.status, "pending"))),
    c.areaId ? db.select().from(areas).where(eq(areas.id, c.areaId)) : Promise.resolve([]),
    upcomingDays(8),
    fetchCustomerObjections(c.id, c.phone),
  ]);

  const unitPrice = c.pricePerJar ?? s.defaultPrice;
  const stairCharge = !c.hasLift && c.floor >= s.stairFromFloor ? s.stairChargePerJar : 0;
  const lastJars = history.find((o) => o.status !== "cancelled")?.jars ?? Math.max(1, Math.ceil(c.weeklyJars / 2));
  const lastSlot = history[0]?.slot ?? c.deliveryPref ?? "morning";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">স্বাগতম, {c.name}</h1>
          <p className="text-sm text-slate-600">
            {bn(c.phone)} • {labelOf(CUSTOMER_TYPES, c.type)} • {area[0]?.name ?? "—"}
          </p>
        </div>
        <form action={logoutAction}>
          <button className="btn btn-ghost btn-sm">লগআউট</button>
        </form>
      </div>

      {c.deletionRequestedAt && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">আপনার তথ্য মুছে ফেলার অনুরোধ গ্রহণ করা হয়েছে। আমরা শীঘ্রই প্রক্রিয়া করব।</p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="প্রতি জারের দাম" value={taka(unitPrice)} />
        <Stat label="আপনার কাছে জার" value={`${bn(bal.out)}টি`} sub={`সর্বোচ্চ ${bn(s.maxJarsOut)}টি`} />
        <Stat label="জমা জামানত" value={taka(bal.deposit)} />
        <Stat label="বকেয়া বিল" value={taka(Math.max(0, money.due))} tone={money.due > 0 ? "red" : "green"} />
      </div>

      <Card title="নতুন অর্ডার">
        {s.ordersOpen ? (
          <OrderForm
            days={days}
            unitPrice={unitPrice}
            stairCharge={stairCharge}
            depositPerJar={s.depositPerJar}
            jarsOut={bal.out}
            depositHeld={bal.deposit}
            defaultJars={lastJars}
            defaultSlot={lastSlot}
          />
        ) : (
          <p className="text-slate-600">এখনও অর্ডার নেওয়া শুরু হয়নি — এটি একটি পরিকল্পিত সেবা। চালু হলে আপনাকে জানানো হবে।</p>
        )}
      </Card>

      <Card title="আমার অর্ডার">
        {history.length === 0 ? (
          <p className="text-slate-500">এখনও কোনো অর্ডার নেই।</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {history.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold">
                    {fmtDate(o.deliveryDate)} • {labelOf(SLOTS, o.slot)}
                  </p>
                  <p className="text-sm text-slate-600">
                    {bn(o.jars)}টি জার • {taka(o.jars * o.unitPrice + o.deliveryCharge)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={toneOf(ORDER_STATUS, o.status)}>{labelOf(ORDER_STATUS, o.status)}</Badge>
                  {(o.status === "new" || o.status === "confirmed") && o.deliveryDate >= today && (
                    <form action={cancelOrderAction.bind(null, o.id)}>
                      <button className="btn btn-ghost btn-sm text-red-700">বাতিল</button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="নিয়মিত অর্ডার (সাবস্ক্রিপশন)">
        {subs.length > 0 && (
          <ul className="mb-4 divide-y divide-slate-100">
            {subs.map((sub) => (
              <li key={sub.id} className="space-y-2 py-3">
                <p className="font-semibold">
                  {bn(sub.jars)}টি জার • {labelOf(FREQUENCIES, sub.frequency)} • {labelOf(SLOTS, sub.slot)}
                </p>
                <p className="text-sm text-slate-600">
                  পরবর্তী: {fmtDate(sub.nextDate)}
                  {sub.pausedUntil && sub.pausedUntil >= today && <Badge tone="amber"> {fmtDate(sub.pausedUntil)} পর্যন্ত বিরতি</Badge>}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <form action={pauseSubscriptionAction.bind(null, sub.id)} className="flex items-center gap-2">
                    <input type="date" name="until" min={today} className="input !w-auto !py-1.5 text-sm" required />
                    <button className="btn btn-ghost btn-sm">বিরতি দিন</button>
                  </form>
                  {sub.pausedUntil && (
                    <form action={resumeSubscriptionAction.bind(null, sub.id)}>
                      <button className="btn btn-ghost btn-sm">আবার চালু</button>
                    </form>
                  )}
                  <form action={stopSubscriptionAction.bind(null, sub.id)}>
                    <button className="btn btn-ghost btn-sm text-red-700">বন্ধ করুন</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
        {s.ordersOpen && <SubscriptionForm tomorrow={addDays(today, 1)} defaultSlot={lastSlot} />}
      </Card>

      <Card title="বিল পরিশোধ">
        <p className="mb-3 text-sm text-slate-600">
          মোট বিল {taka(money.billed)} • পরিশোধিত {taka(money.paid)} • বকেয়া <b>{taka(Math.max(0, money.due))}</b>
          {pendingPays.length > 0 && ` • যাচাই বাকি: ${bn(pendingPays.length)}টি পেমেন্ট`}
        </p>
        <PaymentForm bkash={s.bkashNumber} nagad={s.nagadNumber} />
      </Card>

      <Card title={`অভিযোগ বাক্স (${bn(myObjections.length)})`}>
        <ObjectionForm customer={{ name: c.institutionName || c.name, phone: c.phone }} />
        {myObjections.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <CustomerObjectionHistory items={myObjections} />
          </div>
        )}
      </Card>

      <Card title="আমার তথ্য ও গোপনীয়তা">
        <p className="text-sm text-slate-600">
          ঠিকানা: {c.address}
          {c.floor ? ` • ${bn(c.floor)} তলা` : ""} • লিফট: {c.hasLift ? "আছে" : "নেই"}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          ডেলিভারি, জামানত, বাতিল ও রিফান্ড শর্তাবলী জানতে{" "}
          <Link href="/policy" className="font-semibold text-sky-700 underline">
            ব্যবসায়িক নীতিমালা
          </Link>{" "}
          এবং তথ্য সংরক্ষণ জানতে{" "}
          <Link href="/privacy" className="font-semibold text-sky-700 underline">
            গোপনীয়তা নীতি
          </Link>{" "}
          দেখুন।
        </p>
        {!c.deletionRequestedAt && (
          <form action={requestDeletionAction} className="mt-3">
            <button className="btn btn-ghost btn-sm text-red-700">আমার তথ্য মুছে ফেলার অনুরোধ করুন</button>
          </form>
        )}
      </Card>
    </div>
  );
}
