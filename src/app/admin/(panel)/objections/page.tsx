import Link from "next/link";
import { and, count, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { customers, objections } from "@/db/schema";
import { AdminObjectionsList } from "@/components/admin-objections-list";
import { Card, PageTitle, Select, Stat } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { bn, OBJECTION_CATEGORIES, OBJECTION_STATUS } from "@/lib/constants";
import { fetchObjections } from "@/lib/objections";

export const dynamic = "force-dynamic";

export default async function ObjectionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;

  const status = OBJECTION_STATUS.some((s) => s.value === sp.status) ? sp.status : undefined;
  const category = OBJECTION_CATEGORIES.some((c) => c.value === sp.category) ? sp.category : undefined;
  const q = sp.q?.trim();

  const conds: SQL[] = [];
  if (status) conds.push(eq(objections.status, status));
  if (category) conds.push(eq(objections.category, category));
  if (q) {
    conds.push(
      or(
        ilike(objections.name, `%${q}%`),
        ilike(objections.phone, `%${q}%`),
        ilike(objections.subject, `%${q}%`),
        ilike(objections.message, `%${q}%`),
        ilike(customers.name, `%${q}%`),
        ilike(customers.institutionName, `%${q}%`),
      )!,
    );
  }

  const [rows, statusCounts] = await Promise.all([
    fetchObjections(conds.length ? and(...conds) : undefined, 100),
    db.select({ status: objections.status, n: count() }).from(objections).groupBy(objections.status),
  ]);

  const countMap = new Map(statusCounts.map((r) => [r.status, r.n]));
  const newCount = countMap.get("new") ?? 0;
  const reviewingCount = countMap.get("reviewing") ?? 0;
  const resolvedCount = countMap.get("resolved") ?? 0;
  const totalCount = newCount + reviewingCount + resolvedCount;

  const tabHref = (st?: string) => {
    const p = new URLSearchParams();
    if (st) p.set("status", st);
    if (category) p.set("category", category);
    if (q) p.set("q", q);
    const qs = p.toString();
    return `/admin/objections${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageTitle
        title="গ্রাহক অভিযোগ বাক্স"
        sub="গ্রাহকদের পাঠানো অভিযোগপত্র দেখুন, অবস্থা আপডেট করুন এবং জবাব দিন।"
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/objection" target="_blank" className="btn btn-ghost btn-sm">
              🌐 পাবলিক ফর্ম দেখুন ↗
            </Link>
            <Link href="/admin" className="btn btn-ghost btn-sm">
              ← ড্যাশবোর্ড
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="মোট অভিযোগ" value={bn(totalCount)} />
        <Stat label="নতুন (অপেক্ষমাণ)" value={bn(newCount)} tone={newCount > 0 ? "red" : undefined} />
        <Stat label="পর্যালোচনাধীন" value={bn(reviewingCount)} tone={reviewingCount > 0 ? "amber" : undefined} />
        <Stat label="সমাধান হয়েছে" value={bn(resolvedCount)} tone="green" />
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <Link
            href={tabHref()}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              !status ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            সব ({bn(totalCount)})
          </Link>
          {OBJECTION_STATUS.map((st) => {
            const c = countMap.get(st.value) ?? 0;
            const active = status === st.value;
            return (
              <Link
                key={st.value}
                href={tabHref(st.value)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {st.label} ({bn(c)})
              </Link>
            );
          })}
        </div>

        <form className="grid gap-3 sm:grid-cols-4">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="নাম, মোবাইল, বিষয় বা বিবরণ দিয়ে খুঁজুন…"
            className="input sm:col-span-2"
          />
          <Select name="category" options={OBJECTION_CATEGORIES} allLabel="সব ধরন" defaultValue={category} />
          <div className="flex gap-2">
            <button className="btn btn-primary btn-sm flex-1">খুঁজুন</button>
            {(q || category || status) && (
              <Link href="/admin/objections" className="btn btn-ghost btn-sm">
                রিসেট
              </Link>
            )}
          </div>
        </form>
      </Card>

      <AdminObjectionsList
        items={rows}
        expandOpen
        empty={
          status || category || q
            ? "এই ফিল্টারে কোনো অভিযোগপত্র পাওয়া যায়নি।"
            : "এখনও কোনো গ্রাহক অভিযোগপত্র পাঠাননি।"
        }
      />
    </div>
  );
}

