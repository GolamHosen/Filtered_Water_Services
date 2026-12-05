import { allowDirectOrder } from "@/lib/auth";
import { getAreas, getSettings } from "@/lib/settings";
import { RegisterForm } from "./form";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const [areas, s] = await Promise.all([getAreas(), getSettings()]);
  const directOrder = allowDirectOrder();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">{s.ordersOpen ? "নতুন গ্রাহক নিবন্ধন" : "সার্ভে ফর্ম — ২০ লিটার জার পানি"}</h1>
      <p className="mb-5 mt-1 text-slate-600">
        {s.ordersOpen
          ? directOrder
            ? "২ মিনিটের মধ্যে পূরণ করুন। নিবন্ধনের পর ওটিপি ছাড়াই সরাসরি অর্ডার দিতে পারবেন।"
            : "২ মিনিটের মধ্যে পূরণ করুন। নিবন্ধনের পর লগইন করে অর্ডার দিতে পারবেন।"
          : "এটি একটি পরিকল্পিত সেবা। আপনার প্রয়োজন জানালে আমরা সেবা শুরুর পরিকল্পনা করতে পারব। এখন কোনো পেমেন্ট নেওয়া হচ্ছে না।"}
      </p>
      <RegisterForm areas={areas.map((a) => ({ id: a.id, name: a.name }))} open={s.ordersOpen} directOrder={directOrder} />
    </div>
  );
}
