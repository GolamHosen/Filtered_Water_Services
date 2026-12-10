import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Field, PageTitle } from "@/components/ui";
import { allowDirectOrder, requireAdmin } from "@/lib/auth";
import { getCloudinaryStatus } from "@/lib/cloudinary";
import { bn } from "@/lib/constants";
import { dailyCap, getAreas, getSettings, rawJarCapacity } from "@/lib/settings";
import { getWhatsappPublicStatus } from "@/lib/whatsapp";
import { addAreaAction, deleteAreaAction, saveSettingsAction, testWhatsappAction, updateAreaAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdmin();
  const [s, areaList] = await Promise.all([getSettings(), getAreas()]);
  const waStatus = getWhatsappPublicStatus();
  const cldStatus = getCloudinaryStatus();
  const n = (name: string, label: string, value: number | null, hint?: string, min = 0) => (
    <Field label={label} hint={hint}>
      <input name={name} type="number" min={min} defaultValue={value ?? ""} className="input" />
    </Field>
  );

  return (
    <div className="space-y-5">
      <PageTitle
        title="সেটিংস"
        sub="এখানে পরিবর্তিত দাম, জামানত, সিঁড়ি চার্জ ও এলাকা স্বয়ংক্রিয়ভাবে পাবলিক ব্যবসায়িক নীতিমালা পেজে আপডেট হয়।"
        action={
          <Link href="/policy" target="_blank" className="btn btn-ghost btn-sm">
            📄 ব্যবসায়িক নীতিমালা দেখুন ↗
          </Link>
        }
      />

      <Card title="দৈনিক জার সীমা (ক্যাপাসিটি)">
        <p className="mb-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
          সূত্র: (মাপা লিটার/ঘণ্টা × ঘণ্টা + ট্যাংক স্টক) ÷ ২০ − নিরাপত্তা মার্জিন।
          <br />
          এখন: ({bn(s.measuredLph)} × {bn(s.hoursPerDay)} + {bn(s.tankLitres)}) ÷ ২০ = <b>{bn(rawJarCapacity(s))}</b> জার → মার্জিন বাদে <b>{bn(dailyCap(s))}</b> জার/দিন
          {s.capOverride ? " (ম্যানুয়াল ওভাররাইড চালু)" : ""}
        </p>
        <ActionForm action={saveSettingsAction} schemaKey="settings" submit="সেটিংস সংরক্ষণ করুন" resetOnOk={false}>
          <div className="grid gap-4 sm:grid-cols-3">
            {n("measuredLph", "মেশিনের মাপা আউটপুট (লিটার/ঘণ্টা)", s.measuredLph, "লেবেল নয়, নিজে মেপে দিন", 1)}
            {n("hoursPerDay", "দৈনিক চালানোর ঘণ্টা", s.hoursPerDay, "১–২৪", 1)}
            {n("tankLitres", "ট্যাংকে প্রস্তুত পানি (লিটার)", s.tankLitres, "শুধু আজকের সীমায় যোগ হয়")}
            {n("safetyMargin", "নিরাপত্তা মার্জিন (জার)", s.safetyMargin, "১২ ঘণ্টায় ৭২ হলে ৪–৭ রাখুন")}
            {n("capOverride", "ম্যানুয়াল সীমা (ঐচ্ছিক)", s.capOverride, "খালি রাখলে সূত্র অনুযায়ী")}
            {n("sameDayCutoffHour", "একই দিনের অর্ডার বন্ধ (ঘণ্টা, ২৪ঘ)", s.sameDayCutoffHour, "যেমন ১৪ = দুপুর ২টা")}
          </div>
          <hr className="border-slate-200" />
          <h3 className="font-semibold">দাম ও জার নীতি</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            {n("defaultPrice", "ডিফল্ট দাম/জার (৳)", s.defaultPrice, "সার্ভে অনুযায়ী ৩০–৪০", 1)}
            {n("depositPerJar", "জারের জামানত (৳/জার)", s.depositPerJar, "০ = জামানত নেই")}
            {n("maxJarsOut", "একজনের কাছে সর্বোচ্চ জার", s.maxJarsOut, "ছাড়ালে নতুন অর্ডার আটকাবে", 1)}
            {n("stairChargePerJar", "সিঁড়ি চার্জ (৳/জার)", s.stairChargePerJar, "লিফট নেই এমন উঁচু তলায়")}
            {n("stairFromFloor", "সিঁড়ি চার্জ শুরু (তলা)", s.stairFromFloor, "", 1)}
          </div>
          <hr className="border-slate-200" />
          <h3 className="font-semibold">ব্যবসা, যোগাযোগ ও WhatsApp নোটিফিকেশন</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ব্যবসার নাম"><input name="businessName" defaultValue={s.businessName} className="input" /></Field>
            <Field label="আপনার মোবাইল (নতুন অর্ডারের এসএমএস পেতে)"><input name="adminPhone" defaultValue={s.adminPhone} className="input" placeholder="01XXXXXXXXX" /></Field>
            <Field
              label="আপনার WhatsApp নম্বর (নতুন অর্ডারের অ্যালার্ট পেতে)"
              hint="উদাহরণ: 017XXXXXXXX বা +88017XXXXXXXX (খালি রাখলে ADMIN_WHATSAPP_NUMBER env ব্যবহার হবে)"
            >
              <input
                name="adminWhatsapp"
                defaultValue={s.adminWhatsapp}
                className="input"
                placeholder="01XXXXXXXXX"
              />
            </Field>
            <div className="flex items-center">
              <label className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm w-full">
                <input type="checkbox" name="whatsappEnabled" defaultChecked={s.whatsappEnabled} className="mt-0.5 h-5 w-5 accent-emerald-600" />
                <span>
                  <b>নতুন অর্ডারে অটো WhatsApp নোটিফিকেশন</b> — চালু থাকলে প্রতিটি নতুন অর্ডারের সম্পূর্ণ বিবরণ সাথে সাথে আপনার WhatsApp-এ পাঠানো হবে।
                </span>
              </label>
            </div>
            <Field label="বিকাশ নম্বর"><input name="bkashNumber" defaultValue={s.bkashNumber} className="input" /></Field>
            <Field label="নগদ নম্বর"><input name="nagadNumber" defaultValue={s.nagadNumber} className="input" /></Field>
            <Field label="তথ্য সংরক্ষণ নীতি (গোপনীয়তা পেজে দেখাবে)" className="sm:col-span-2">
              <input name="retentionNote" defaultValue={s.retentionNote} className="input" placeholder="সার্ভের লিড ১২ মাস নিষ্ক্রিয় থাকলে মুছে ফেলা হবে" />
            </Field>
          </div>
          <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3">
            <input type="checkbox" name="surveyMode" defaultChecked={!s.ordersOpen} className="mt-1 h-5 w-5" />
            <span>
              <b>সার্ভে মোড (স্টেজ ০)</b> — চালু থাকলে গ্রাহকরা অর্ডার করতে পারবেন না; শুধু সার্ভে/নিবন্ধন ফর্ম খোলা থাকবে এবং সাইটে &quot;পরিকল্পিত সেবা&quot; দেখাবে। কোনো পেমেন্ট নেওয়া হবে না।
            </span>
          </label>
        </ActionForm>
      </Card>

      <Card title="ডেলিভারি এলাকা / মহল্লা">
        <p className="mb-3 text-xs text-slate-500">নিবন্ধন ফর্মের ড্রপডাউন ও ডেলিভারি রুটের ক্রম এখান থেকে ঠিক হয়। ছোট ক্রম নম্বর আগে যাবে।</p>
        <ul className="mb-4 space-y-2">
          {areaList.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2">
              <form action={updateAreaAction.bind(null, a.id)} className="flex flex-1 flex-wrap items-center gap-2">
                <input name="name" defaultValue={a.name} className="input !w-auto min-w-48 flex-1" />
                <input name="deliveryOrder" type="number" defaultValue={a.deliveryOrder} className="input !w-20" aria-label="ক্রম" />
                <input name="routeDay" defaultValue={a.routeDay} placeholder="রুটের দিন" className="input !w-32" />
                <button className="btn btn-ghost btn-sm">সংরক্ষণ</button>
              </form>
              <form action={deleteAreaAction.bind(null, a.id)}>
                <button className="btn btn-ghost btn-sm text-red-700">মুছুন</button>
              </form>
            </li>
          ))}
        </ul>
        <ActionForm action={addAreaAction} schemaKey="area" submit="এলাকা যুক্ত করুন">
          <div className="grid gap-3 sm:grid-cols-3">
            <input name="name" placeholder="এলাকার নাম" className="input sm:col-span-2" required />
            <input name="deliveryOrder" type="number" placeholder="ক্রম" className="input" />
          </div>
        </ActionForm>
      </Card>

      <Card title="নিরাপত্তা ও সিস্টেম অবস্থা">
        <div className="mb-3 flex flex-wrap gap-2 text-xs">
          <span className={`rounded-full px-3 py-1 font-semibold ${process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD !== "admin123" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD !== "admin123" ? "✔ ADMIN_PASSWORD পরিবর্তিত" : "⚠️ ADMIN_PASSWORD এখনও ডিফল্ট (admin123)"}
          </span>
          <span className={`rounded-full px-3 py-1 font-semibold ${process.env.DELIVERY_PASSWORD && process.env.DELIVERY_PASSWORD !== "delivery123" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {process.env.DELIVERY_PASSWORD && process.env.DELIVERY_PASSWORD !== "delivery123" ? "✔ DELIVERY_PASSWORD পরিবর্তিত" : "⚠️ DELIVERY_PASSWORD এখনও ডিফল্ট (delivery123)"}
          </span>
          <span className={`rounded-full px-3 py-1 font-semibold ${process.env.SESSION_SECRET && process.env.SESSION_SECRET !== "nachole-water-dev-secret-change-me" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {process.env.SESSION_SECRET && process.env.SESSION_SECRET !== "nachole-water-dev-secret-change-me" ? "✔ SESSION_SECRET সেট করা" : "⚠️ SESSION_SECRET এখনও ডিফল্ট"}
          </span>
          <span className={`rounded-full px-3 py-1 font-semibold ${process.env.SMS_API_URL ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
            {process.env.SMS_API_URL ? "✔ এসএমএস গেটওয়ে সংযুক্ত" : "ℹ এসএমএস সিমুলেটেড মোড"}
          </span>
          <span className={`rounded-full px-3 py-1 font-semibold ${waStatus.configured ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {waStatus.configured ? `✔ ${waStatus.label}` : "ℹ WhatsApp সিমুলেটেড মোড (API কী যুক্ত করুন)"}
          </span>
          <span className={`rounded-full px-3 py-1 font-semibold ${cldStatus.configured ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
            {cldStatus.configured ? `✔ Cloudinary সংযুক্ত (${cldStatus.cloudName})` : "ℹ Cloudinary সেট করা নেই (লোকাল স্টোরেজ)"}
          </span>
          <span className={`rounded-full px-3 py-1 font-semibold ${allowDirectOrder() ? "bg-sky-100 text-sky-800" : "bg-emerald-100 text-emerald-800"}`}>
            {allowDirectOrder() ? "ℹ সরাসরি অর্ডার চালু (ওটিপি ছাড়া)" : "✔ ওটিপি লগইন বাধ্যতামূলক"}
          </span>
        </div>
        <div className="mb-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
          <p className="font-bold text-slate-900">Cloudinary পানির রিপোর্ট আপলোড সেটআপ (.env / Vercel):</p>
          <p>
            <code className="rounded bg-white px-1">CLOUDINARY_URL</code> অথবা আলাদাভাবে{" "}
            <code className="rounded bg-white px-1">CLOUDINARY_CLOUD_NAME</code>,{" "}
            <code className="rounded bg-white px-1">CLOUDINARY_API_KEY</code> ও{" "}
            <code className="rounded bg-white px-1">CLOUDINARY_API_SECRET</code> যুক্ত করুন (ঐচ্ছিক ফোল্ডার:{" "}
            <code className="rounded bg-white px-1">CLOUDINARY_FOLDER</code>)। PDF রিপোর্টের জন্য Cloudinary Console → Settings → Security-তে{" "}
            <b>Allow delivery of PDF and ZIP files</b> চালু রাখুন।
          </p>
        </div>
        <div className="mb-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
          <p className="font-bold text-slate-900">WhatsApp API সেটআপ (পরিবেশ ভেরিয়েবল / .env):</p>
          <p>
            ১) <b>Meta WhatsApp Cloud API (অফিশিয়াল):</b>{" "}
            <code className="rounded bg-white px-1">WHATSAPP_CLOUD_TOKEN</code> এবং{" "}
            <code className="rounded bg-white px-1">WHATSAPP_PHONE_NUMBER_ID</code> দিন (২৪ ঘণ্টার বাইরের মেসেজের জন্য ঐচ্ছিক{" "}
            <code className="rounded bg-white px-1">WHATSAPP_TEMPLATE_NAME</code>)।
          </p>
          <p>
            ২) <b>CallMeBot (ফ্রি ব্যক্তিগত অ্যালার্ট):</b>{" "}
            <code className="rounded bg-white px-1">CALLMEBOT_API_KEY</code> যুক্ত করুন।
          </p>
          <p>
            ৩) <b>Twilio / Webhook / UltraMsg / Green-API:</b>{" "}
            <code className="rounded bg-white px-1">WHATSAPP_WEBHOOK_URL</code> (+ <code className="rounded bg-white px-1">WHATSAPP_WEBHOOK_TOKEN</code>) অথবা{" "}
            <code className="rounded bg-white px-1">TWILIO_ACCOUNT_SID</code>, <code className="rounded bg-white px-1">TWILIO_AUTH_TOKEN</code>,{" "}
            <code className="rounded bg-white px-1">TWILIO_WHATSAPP_FROM</code>।
          </p>
          <ActionForm
            action={testWhatsappAction}
            schemaKey="testWhatsapp"
            submit="🔔 টেস্ট WhatsApp পাঠান"
            resetOnOk={false}
            className="flex flex-wrap items-end gap-2 pt-2"
            btnClass="btn btn-primary btn-sm"
          >
            <input
              name="testPhone"
              defaultValue={s.adminWhatsapp ? `+${s.adminWhatsapp}` : waStatus.fallbackAdminNumber ? `+${waStatus.fallbackAdminNumber}` : ""}
              placeholder="টেস্ট WhatsApp নম্বর (01XXXXXXXXX)"
              className="input !w-auto min-w-56 !py-1.5 text-sm"
            />
          </ActionForm>
        </div>
        <p className="text-sm text-slate-600">
          অ্যাডমিন ও ডেলিভারি পাসওয়ার্ড পরিবেশ ভেরিয়েবল <code className="rounded bg-slate-100 px-1">ADMIN_PASSWORD</code> এবং <code className="rounded bg-slate-100 px-1">DELIVERY_PASSWORD</code> দিয়ে ঠিক হয়; সেশন সিক্রেট <code className="rounded bg-slate-100 px-1">SESSION_SECRET</code>। ওটিপি চালু করতে চাইলে <code className="rounded bg-slate-100 px-1">ALLOW_DIRECT_ORDER=&quot;false&quot;</code> সেট করুন। প্রোডাকশনে অবশ্যই পাসওয়ার্ড ও সিক্রেট বদলান।
        </p>
      </Card>
    </div>
  );
}
