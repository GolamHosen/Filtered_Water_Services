import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { deletionRequestAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">গোপনীয়তা নীতি</h1>
      <Card>
        <ul className="list-disc space-y-2 pl-5 text-slate-700">
          <li>আমরা আপনার নাম, মোবাইল নম্বর, ঠিকানা ও অর্ডারের তথ্য সংগ্রহ করি — শুধু পানি সরবরাহ, ডেলিভারি, বিল ও সেবা-সংক্রান্ত বার্তার জন্য।</li>
          <li>প্রচারমূলক এসএমএস শুধু আপনার আলাদা সম্মতি থাকলেই পাঠানো হবে।</li>
          <li>অ্যাডমিন ছাড়া অন্য কেউ সব গ্রাহকের তথ্য দেখতে পায় না; ডেলিভারি স্টাফ শুধু সেদিনের রুটের তথ্য দেখেন।</li>
          <li>
            সংরক্ষণ: {s.retentionNote || "সক্রিয় গ্রাহকের তথ্য সেবা চলাকালীন; সার্ভের লিড ১২ মাস নিষ্ক্রিয় থাকলে মুছে ফেলা হয়।"}
          </li>
          <li>যেকোনো সময় আপনি সম্মতি প্রত্যাহার করে তথ্য মুছে ফেলার অনুরোধ করতে পারেন। হিসাবের প্রয়োজনে অর্ডারের আর্থিক রেকর্ড নাম-পরিচয় ছাড়া সংরক্ষিত থাকতে পারে।</li>
        </ul>
        <p className="mt-3 text-sm text-slate-600">
          ডেলিভারি, জামানত, সিঁড়ি চার্জ ও অর্ডার বাতিল শর্তাবলী জানতে{" "}
          <Link href="/policy" className="font-semibold text-sky-700 underline">
            ব্যবসায়িক নীতিমালা ও শর্তাবলী দেখুন →
          </Link>
        </p>
      </Card>
      <Card title="তথ্য মুছে ফেলার অনুরোধ">
        <ActionForm action={deletionRequestAction} schemaKey="privacyDeletion" submit="অনুরোধ পাঠান">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">নিবন্ধিত মোবাইল নম্বর</span>
            <input name="phone" className="input" type="tel" inputMode="numeric" placeholder="01XXXXXXXXX" required />
          </label>
          <p className="text-xs text-slate-500">আমরা ফোনে আপনার পরিচয় নিশ্চিত করে অনুরোধটি সম্পন্ন করব।</p>
        </ActionForm>
      </Card>
    </div>
  );
}
