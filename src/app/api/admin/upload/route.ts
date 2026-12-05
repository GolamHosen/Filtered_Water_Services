import { mkdir, writeFile } from "node:fs/promises";
import { getStaff } from "@/lib/auth";
import {
  detectReportFileType,
  MAX_REPORT_UPLOAD_BYTES,
  REPORTS_STORAGE_DIR,
  safeContainedPath,
  sanitizeReportBaseName,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff || staff.role !== "admin") {
    return Response.json({ error: "অনুমতি নেই। অ্যাডমিন হিসেবে লগইন করুন।" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return Response.json({ error: "ফাইল পড়া যায়নি। আবার চেষ্টা করুন।" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File) || file.size === 0) {
    return Response.json({ error: "কোনো ফাইল পাওয়া যায়নি।" }, { status: 400 });
  }

  if (file.size > MAX_REPORT_UPLOAD_BYTES) {
    return Response.json({ error: "ফাইলের আকার ১০ MB-র বেশি হতে পারবে না।" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const detected = detectReportFileType(buf);
  if (!detected) {
    return Response.json(
      { error: "শুধু আসল PDF, PNG, JPG বা WebP ফাইল আপলোড করা যাবে।" },
      { status: 400 },
    );
  }

  const safeBase = sanitizeReportBaseName(file.name);
  const safeName = `${Date.now()}-${safeBase}.${detected.ext}`;
  const targetPath = safeContainedPath(REPORTS_STORAGE_DIR, safeName);
  if (!targetPath) {
    return Response.json({ error: "অবৈধ ফাইলের নাম।" }, { status: 400 });
  }

  await mkdir(REPORTS_STORAGE_DIR, { recursive: true });
  await writeFile(targetPath, buf);

  return Response.json({ url: `/api/reports/${encodeURIComponent(safeName)}`, name: safeName });
}
