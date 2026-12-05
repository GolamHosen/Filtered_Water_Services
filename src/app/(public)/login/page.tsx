import Link from "next/link";
import { redirect } from "next/navigation";
import { allowDirectOrder, getCustomer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCustomer()) redirect("/account");
  const s = await getSettings();
  const directOrder = allowDirectOrder() && s.ordersOpen;

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold">লগইন</h1>
      <p className="mb-4 mt-1 text-slate-600">আপনার মোবাইল নম্বরে এসএমএসে আসা কোড দিয়ে প্রবেশ করুন — পাসওয়ার্ড লাগবে না।</p>
      {directOrder && (
        <div className="mb-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm">
          <p className="font-semibold text-sky-900">ওটিপি ছাড়াই সরাসরি অর্ডার চালু আছে</p>
          <p className="mt-1 text-slate-600">হিসাব লগইন না করেই শুধু মোবাইল নম্বর ও ঠিকানা দিয়ে ১ মিনিটে জার অর্ডার করতে পারেন।</p>
          <Link href="/order" className="btn btn-primary btn-sm mt-3">
            সরাসরি অর্ডার দিন →
          </Link>
        </div>
      )}
      <LoginForm />
    </div>
  );
}
