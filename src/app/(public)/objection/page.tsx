import Link from "next/link";
import { CustomerObjectionHistory } from "@/components/customer-objection-history";
import { ObjectionForm } from "@/components/objection-form";
import { Card } from "@/components/ui";
import { getCustomer } from "@/lib/auth";
import { bn } from "@/lib/constants";
import { fetchCustomerObjections } from "@/lib/objections";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ObjectionPage() {
  const [s, customer] = await Promise.all([getSettings(), getCustomer()]);
  const myObjections = customer
    ? await fetchCustomerObjections(customer.id, customer.phone, 20)
    : [];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">অভিযোগ বাক্স (অভিযোগপত্র)</h1>
          <p className="mt-1 text-sm text-slate-600">
            ডেলিভারি দেরি, জারের মান, স্টাফের ব্যবহার বা বিল সংক্রান্ত কোনো সমস্যা হলে সরাসরি আমাদের কাছে লিখুন।
          </p>
        </div>
        {!customer && (
          <Link href="/login" className="text-sm font-semibold text-sky-700 underline">
            আগের অভিযোগ দেখতে লগইন করুন
          </Link>
        )}
      </div>

      <Card title="অভিযোগপত্র লিখুন">
        <ObjectionForm
          customer={
            customer
              ? { name: customer.institutionName || customer.name, phone: customer.phone }
              : null
          }
        />
      </Card>

      {customer && (
        <Card title={`আমার পাঠানো অভিযোগসমূহ (${bn(myObjections.length)})`}>
          <CustomerObjectionHistory items={myObjections} />
        </Card>
      )}

      {s.adminPhone && (
        <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          জরুরি প্রয়োজনে সরাসরি কল করতে পারেন:{" "}
          <a href={`tel:${s.adminPhone}`} className="font-bold underline">
            📞 {bn(s.adminPhone)}
          </a>
        </div>
      )}
    </div>
  );
}

