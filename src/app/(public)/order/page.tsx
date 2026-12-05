import Link from "next/link";
import { redirect } from "next/navigation";
import { allowDirectOrder, getCustomer } from "@/lib/auth";
import { upcomingDays } from "@/lib/orders";
import { getAreas, getSettings } from "@/lib/settings";
import { DirectOrderForm } from "./form";

export const dynamic = "force-dynamic";

export default async function DirectOrderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (await getCustomer()) redirect("/account");
  if (!allowDirectOrder()) redirect("/login");

  const sp = await searchParams;
  const initialMode = sp.mode === "existing" ? "existing" : "new";

  const [s, areaList, days] = await Promise.all([getSettings(), getAreas(), upcomingDays(8)]);

  if (!s.ordersOpen) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="card space-y-3 text-center">
          <h1 className="text-2xl font-bold">এখনও অর্ডার শুরু হয়নি</h1>
          <p className="text-slate-600">এটি একটি পরিকল্পিত সেবা — আপাতত শুধু চাহিদা সার্ভে চলছে। নিবন্ধন করলে চালু হওয়ার সাথে সাথে জানানো হবে।</p>
          <div className="pt-2">
            <Link href="/register" className="btn btn-primary">
              সার্ভে ফর্ম পূরণ করুন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">সরাসরি জার অর্ডার করুন</h1>
          <p className="mt-1 text-slate-600">কোনো ওটিপি কোড ছাড়াই ১ মিনিটে অর্ডার দিন।</p>
        </div>
        <Link href="/login" className="text-sm font-semibold text-sky-700 underline">
          পুরোনো হিসাব ও বিল দেখুন (লগইন)
        </Link>
      </div>
      <DirectOrderForm
        days={days}
        areas={areaList.map((a) => ({ id: a.id, name: a.name }))}
        defaultPrice={s.defaultPrice}
        depositPerJar={s.depositPerJar}
        stairChargePerJar={s.stairChargePerJar}
        stairFromFloor={s.stairFromFloor}
        maxJarsOut={s.maxJarsOut}
        adminPhone={s.adminPhone}
        initialMode={initialMode}
      />
    </div>
  );
}

