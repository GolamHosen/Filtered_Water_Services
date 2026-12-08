import Link from "next/link";
import { Badge, Card, Stat } from "@/components/ui";
import { bn, SLOTS, taka } from "@/lib/constants";
import { dailyCap, getAreas, getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

function fmtCutoffHour(h: number) {
  if (h === 0) return "রাত ১২:০০";
  if (h < 12) return `সকাল ${bn(h)}:০০`;
  if (h === 12) return "দুপুর ১২:০০";
  if (h < 16) return `দুপুর ${bn(h - 12)}:০০`;
  if (h < 19) return `বিকাল ${bn(h - 12)}:০০`;
  return `রাত ${bn(h - 12)}:০০`;
}

export default async function BusinessPolicyPage() {
  const [s, areaList] = await Promise.all([getSettings(), getAreas()]);
  const cap = dailyCap(s);
  const waDigits = s.adminWhatsapp.trim() || (process.env.ADMIN_WHATSAPP_NUMBER || "").trim();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone={s.ordersOpen ? "green" : "amber"}>
            {s.ordersOpen ? "অর্ডার ও ডেলিভারি চালু" : "পরিকল্পিত সেবা — সার্ভে চলছে"}
          </Badge>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">ব্যবসায়িক নীতিমালা ও শর্তাবলী</h1>
          <p className="mt-1 text-sm text-slate-600">
            {s.businessName} — ২০ লিটার জার খাবার পানি সরবরাহ, জামানত, ডেলিভারি, বাতিল ও মান নিয়ন্ত্রণের পূর্ণ নীতি।
          </p>
        </div>
        <Link href={s.ordersOpen ? "/order" : "/register"} className="btn btn-primary btn-sm">
          {s.ordersOpen ? "এখনই অর্ডার দিন" : "নিবন্ধন করুন"}
        </Link>
      </div>

      {/* Live policy figures synced directly from Admin Settings */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="প্রতি ২০ লিটার জার" value={taka(s.defaultPrice)} sub="স্ট্যান্ডার্ড মূল্য" />
        <Stat
          label="ফেরতযোগ্য জামানত"
          value={s.depositPerJar > 0 ? taka(s.depositPerJar) : "নেই"}
          sub={s.depositPerJar > 0 ? "প্রতি জার (নতুন ইস্যু)" : "বর্তমানে প্রযোজ্য নয়"}
        />
        <Stat label="গ্রাহক প্রতি সর্বোচ্চ" value={`${bn(s.maxJarsOut)}টি জার`} sub="একসাথে রাখা যাবে" />
        <Stat
          label="একই দিনের অর্ডার"
          value={fmtCutoffHour(s.sameDayCutoffHour)}
          sub={`দৈনিক সীমা ${bn(cap)}টি জার`}
        />
      </div>

      <Card title="১. অর্ডার, ডেলিভারি সময়সূচি ও এলাকা">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            <b>ডেলিভারির সময়:</b> প্রতিদিন ৩টি নির্ধারিত স্লটে ডেলিভারি করা হয় —{" "}
            {SLOTS.map((sl) => sl.label).join(", ")}।
          </li>
          <li>
            <b>একই দিনের অর্ডার সীমা:</b> প্রতিদিন <b>{fmtCutoffHour(s.sameDayCutoffHour)}</b>-এর আগে অর্ডার করলে সেদিনই ডেলিভারি পাওয়া যাবে (দৈনিক ক্যাপাসিটি খালি থাকা সাপেক্ষে)। এরপরের অর্ডার আগামীকাল বা পরবর্তী দিনের জন্য বুক হবে।
          </li>
          <li>
            <b>অগ্রিম অর্ডার ও পরিমাণ:</b> একবারে ১ থেকে ৫০টি জার এবং সর্বোচ্চ আগামী <b>৪৫ দিন</b> পর্যন্ত আগাম অর্ডার দেওয়া যাবে। প্রতিদিন সর্বোচ্চ <b>{bn(cap)}টি জার</b> সরবরাহের সীমা অনুযায়ী আগে অর্ডার করলে অগ্রাধিকার থাকবে।
          </li>
          <li>
            <b>সার্ভিস এলাকা ({bn(areaList.length)}টি এলাকা):</b>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {areaList.map((a) => (
                <span key={a.id} className="rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-900">
                  {a.name}
                  {a.routeDay ? ` (${a.routeDay})` : ""}
                </span>
              ))}
            </div>
          </li>
        </ul>
      </Card>

      <Card title="২. মূল্য নির্ধারণ, সিঁড়ি চার্জ ও বিল পরিশোধ">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            <b>জারের মূল্য:</b> প্রতিটি ২০ লিটার জারের সাধারণ মূল্য <b>{taka(s.defaultPrice)}</b>। নিয়মিত প্রতিষ্ঠান (অফিস, মেস, স্কুল, হাসপাতাল, হোটেল) বা বাল্ক অর্ডারের ক্ষেত্রে পূর্ব-চুক্তি অনুযায়ী বিশেষ মূল্য নির্ধারিত হতে পারে।
          </li>
          <li>
            <b>সিঁড়ি চার্জ (লিফটবিহীন উঁচু তলা):</b>{" "}
            {s.stairChargePerJar > 0 ? (
              <>
                ভবনে লিফট না থাকলে এবং <b>{bn(s.stairFromFloor)} তলা বা তার উপরে</b> ডেলিভারি করতে হলে পরিবহন শ্রম বাবদ প্রতি জারে{" "}
                <b>{taka(s.stairChargePerJar)}</b> অতিরিক্ত সিঁড়ি চার্জ প্রযোজ্য হবে। লিফট থাকলে বা নিচতলায় কোনো অতিরিক্ত চার্জ নেই।
              </>
            ) : (
              "বর্তমানে কোনো অতিরিক্ত সিঁড়ি চার্জ প্রযোজ্য নয়।"
            )}
          </li>
          <li>
            <b>বিল পরিশোধ:</b> ডেলিভারির সময় নগদ (Cash), বিকাশ{s.bkashNumber ? ` (${bn(s.bkashNumber)})` : ""}, নগদ মোবাইল ব্যাংকিং
            {s.nagadNumber ? ` (${bn(s.nagadNumber)})` : ""} অথবা অনুমোদিত প্রতিষ্ঠানের জন্য মাসিক বিলে পরিশোধ করা যাবে। বিকাশ/নগদে পরিশোধের পর গ্রাহক অ্যাকাউন্টে TrxID জমা দিলে যাচাই শেষে হিসাবে যুক্ত হবে।
          </li>
        </ul>
      </Card>

      <Card title="৩. জার জামানত, খালি জার ফেরত ও ক্ষতিপূরণ">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            <b>ফেরতযোগ্য জামানত:</b>{" "}
            {s.depositPerJar > 0 ? (
              <>
                প্রথমবার বা অতিরিক্ত জার নেওয়ার সময় প্রতিটি জারের জন্য <b>{taka(s.depositPerJar)}</b> ফেরতযোগ্য জামানত ডেলিভারির সময় জমা দিতে হবে। সেবা বন্ধ করে খালি জার অক্ষত অবস্থায় ফেরত দিলে পুরো জামানত ফেরত দেওয়া হবে বা বকেয়া বিলের সাথে সমন্বয় করা হবে।
              </>
            ) : (
              "বর্তমানে নতুন জারে কোনো জামানত নেওয়া হচ্ছে না, তবে সব জার প্রতিষ্ঠানের সম্পদ হিসেবে সংরক্ষিত থাকবে।"
            )}
          </li>
          <li>
            <b>একজনের কাছে সর্বোচ্চ জার:</b> একজন গ্রাহকের কাছে একসাথে সর্বোচ্চ <b>{bn(s.maxJarsOut)}টি জার</b> থাকতে পারবে। পরবর্তী অর্ডারে খালি জার ফেরত না দিলে সীমা পূর্ণ হওয়ার পর নতুন অর্ডার সাময়িকভাবে আটকে যাবে।
          </li>
          <li>
            <b>জারের সঠিক ব্যবহার ও যত্ন:</b> প্রতিটি ২০ লিটার ফুড-গ্রেড জার শুধু প্রতিষ্ঠানের সরবরাহকৃত খাবার পানি সংরক্ষণের জন্য। জারে অন্য কোনো তরল/রাসায়নিক রাখলে, সিল নষ্ট করলে বা ইচ্ছাকৃত ভাঙচুর/হারিয়ে গেলে নির্ধারিত জরিমানা বা জামানত থেকে ক্ষতিপূরণ সমন্বয় করা হবে।
          </li>
        </ul>
      </Card>

      <Card title="৪. অর্ডার বাতিল, সাবস্ক্রিপশন ও রিপ্লেসমেন্ট/রিফান্ড">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            <b>অর্ডার বাতিল:</b> <i>নতুন</i> বা <i>নিশ্চিতকৃত</i> অবস্থার অর্ডার ডেলিভারির আগে গ্রাহক নিজ{" "}
            <Link href="/account" className="font-semibold text-sky-700 underline">
              অ্যাকাউন্ট
            </Link>{" "}
            থেকে অথবা ফোনে জানিয়ে বিনামূল্যে বাতিল করতে পারবেন। ডেলিভারি সম্পন্ন হয়ে গেলে অর্ডার বাতিলযোগ্য নয়।
          </li>
          <li>
            <b>নিয়মিত অর্ডার (সাবস্ক্রিপশন):</b> সাপ্তাহিক বা নিয়মিত সাবস্ক্রিপশন গ্রাহক নিজ অ্যাকাউন্ট থেকে যেকোনো সময় সাময়িক বিরতি (Pause), পুনরায় চালু (Resume) বা বন্ধ (Stop) করতে পারবেন।
          </li>
          <li>
            <b>রিপ্লেসমেন্ট ও রিফান্ড:</b> ডেলিভারির সময় জারের সিল খোলা বা ভাঙা দেখলে, জার ছিদ্র থাকলে, কিংবা পানির স্বাদ বা মান নিয়ে সন্দেহ হলে সাথে সাথে ডেলিভারি গ্রহণ না করে বিনামূল্যে নতুন সিলযুক্ত জার বদলে নিতে পারবেন। অগ্রিম পরিশোধিত বিলের কোনো ত্রুটি যাচাই সাপেক্ষে পরবর্তী বিলে সমন্বয় বা রিফান্ড করা হবে।
          </li>
        </ul>
      </Card>

      <Card title="৫. পানির মান, স্বাস্থ্যবিধি ও স্বচ্ছতা অঙ্গীকার">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            <b>৯-ধাপের পরিশোধন ও জার স্যানিটাইজেশন:</b> পিপি সেডিমেন্ট, অ্যাক্টিভেটেড কার্বন, ০.০০০১ মাইক্রন কমার্শিয়াল RO মেমব্রেন, মিনারেল-pH সমন্বয়, UV জীবাণুনাশক ও UF ফাইনাল ফিল্টারের মাধ্যমে পরিশোধন করে স্বাস্থ্যসম্মতভাবে ধোয়া ও সিল করা জারে পানি সরবরাহ করা হয় (বর্জ্য পানির লাইন সম্পূর্ণ আলাদা)।
          </li>
          <li>
            প্রযোজ্য জাতীয় মানদণ্ড (BSTI BDS 1240 / নিরাপদ খাদ্য বিধিমালা) অনুসারে পরিশোধন ও প্রতিটি খালি জার পুনরায় ভরার আগে স্বাস্থ্যসম্মতভাবে ধোয়া এবং সিল নিশ্চিত করা হয়।
          </li>
          <li>
            <b>প্রকৃত তথ্যের নিশ্চয়তা:</b> প্রকৃত ল্যাব পরীক্ষার রিপোর্ট ও বৈধ লাইসেন্স ছাড়া কোনো সনদ বা মানচিহ্নের মিথ্যা দাবি করা হয় না। সব প্রকাশিত ল্যাব রিপোর্ট ও ৯-ধাপের বিস্তারিত দেখা যাবে{" "}
            <Link href="/quality#filtration-stages" className="font-semibold text-sky-700 underline">
              পানির মান, ৯-ধাপ ও ল্যাব রিপোর্ট
            </Link>{" "}
            পেজে।
          </li>
        </ul>
      </Card>

      <Card title="৬. অভিযোগ নিষ্পত্তি, গোপনীয়তা ও যোগাযোগ">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            <b>অভিযোগ বাক্স:</b> ডেলিভারি দেরি, জারের অবস্থা, পানির মান, স্টাফের ব্যবহার বা বিল সংক্রান্ত যেকোনো সমস্যা সরাসরি{" "}
            <Link href="/objection" className="font-semibold text-sky-700 underline">
              অভিযোগ বাক্সে
            </Link>{" "}
            লিখে পাঠাতে পারবেন। কর্তৃপক্ষ অভিযোগটি পর্যালোচনা করে আপনার অ্যাকাউন্টে জবাব ও সমাধান জানাবে।
          </li>
          <li>
            <b>তথ্য গোপনীয়তা:</b> আপনার নাম, মোবাইল ও ঠিকানা শুধু পানি সরবরাহ ও বিলিংয়ের প্রয়োজনে ব্যবহার করা হয়। বিস্তারিত জানতে এবং তথ্য মুছে ফেলার অনুরোধ করতে{" "}
            <Link href="/privacy" className="font-semibold text-sky-700 underline">
              গোপনীয়তা নীতি
            </Link>{" "}
            দেখুন।
          </li>
          {(s.adminPhone || waDigits) && (
            <li>
              <b>সরাসরি যোগাযোগ:</b>{" "}
              {s.adminPhone && (
                <a href={`tel:${s.adminPhone}`} className="font-semibold text-sky-700 underline">
                  📞 {bn(s.adminPhone)}
                </a>
              )}
              {s.adminPhone && waDigits && " • "}
              {waDigits && (
                <a
                  href={`https://wa.me/${waDigits.replace(/^\+/, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-700 underline"
                >
                  WhatsApp সাপোর্ট ↗
                </a>
              )}
            </li>
          )}
        </ul>
      </Card>
    </div>
  );
}
