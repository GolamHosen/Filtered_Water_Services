import { ActionForm } from "@/components/action-form";
import { CustomerFields } from "@/components/customer-fields";
import { Card, Field, PageTitle, Select } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { SURVEY_PRICES } from "@/lib/constants";
import { getAreas } from "@/lib/settings";
import { createCustomerAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function NewCustomerPage() {
  await requireAdmin();
  const areas = await getAreas();
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="নতুন গ্রাহক (স্টাফ এন্ট্রি)" sub="ফোনে বা সরাসরি পাওয়া গ্রাহক বা প্রতিষ্ঠানের তথ্য এখানে যুক্ত করুন।" />
      <Card>
        <ActionForm action={createCustomerAction} schemaKey="adminCreateCustomer" submit="গ্রাহক সংরক্ষণ করুন" resetOnOk={false}>
          <Field label="মোবাইল নম্বর">
            <input name="phone" type="tel" className="input" placeholder="01XXXXXXXXX" required />
          </Field>
          <CustomerFields areas={areas} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="সার্ভে: কোন দামে কিনবেন">
              <Select name="surveyPrice" options={SURVEY_PRICES} allLabel="— জানা নেই —" />
            </Field>
            <Field label="অবস্থা">
              <Select name="status" options={[{ value: "active", label: "সক্রিয় গ্রাহক" }, { value: "lead", label: "লিড (সার্ভে)" }]} defaultValue="active" />
            </Field>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="consent" className="mt-1 h-4 w-4" />
            গ্রাহক মৌখিকভাবে/লিখিতভাবে তথ্য ব্যবহারে সম্মতি দিয়েছেন (ডেলিভারি ও বিলের জন্য)
          </label>
        </ActionForm>
      </Card>
    </div>
  );
}
