import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { getStaff } from "@/lib/auth";
import { staffLoginAction } from "../(panel)/actions";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const s = await getStaff();
  if (s) redirect(s.role === "admin" ? "/admin" : "/admin/delivery");
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="card w-full max-w-sm space-y-4">
        <div className="text-center">
          <Image
            src="/logo.png"
            alt="Wasser"
            width={72}
            height={72}
            priority
            className="mx-auto h-16 w-16 rounded-2xl border border-sky-100 bg-white object-cover shadow-sm"
          />
          <h1 className="mt-2 text-xl font-bold">স্টাফ লগইন</h1>
          <p className="text-sm text-slate-600">অ্যাডমিন বা ডেলিভারি স্টাফ</p>
        </div>
        <ActionForm action={staffLoginAction} schemaKey="staffLogin" submit="প্রবেশ করুন" btnClass="btn btn-primary w-full">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">আপনার নাম (ডেলিভারি স্টাফের জন্য)</span>
            <input name="name" className="input" autoComplete="name" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">পাসওয়ার্ড</span>
            <input name="password" type="password" className="input" required autoComplete="current-password" />
          </label>
        </ActionForm>
        <Link href="/" className="block text-center text-sm text-sky-700 underline">
          ← গ্রাহক পেজে ফিরুন
        </Link>
      </div>
    </div>
  );
}
