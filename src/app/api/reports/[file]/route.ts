import { readFile } from "node:fs/promises";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { labTests } from "@/db/schema";
import { getStaff } from "@/lib/auth";
import {
  LEGACY_REPORTS_PUBLIC_DIR,
  REPORTS_STORAGE_DIR,
  safeContainedPath,
  validateReportFilename,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file: rawFile } = await ctx.params;
  let fileName: string;
  try {
    fileName = decodeURIComponent(rawFile);
  } catch {
    return new Response("Not Found", { status: 404 });
  }

  const meta = validateReportFilename(fileName);
  if (!meta) return new Response("Not Found", { status: 404 });

  const staff = await getStaff();
  if (!staff) {
    const encoded = encodeURIComponent(fileName);
    const [visible] = await db
      .select({ id: labTests.id })
      .from(labTests)
      .where(
        and(
          eq(labTests.publicVisible, true),
          or(
            eq(labTests.fileUrl, `/api/reports/${fileName}`),
            eq(labTests.fileUrl, `/api/reports/${encoded}`),
            eq(labTests.fileUrl, `/uploads/reports/${fileName}`),
            eq(labTests.fileUrl, `/uploads/reports/${encoded}`),
          ),
        ),
      )
      .limit(1);
    if (!visible) return new Response("Not Found", { status: 404 });
  }

  let buf: Buffer | null = null;
  for (const dir of [REPORTS_STORAGE_DIR, LEGACY_REPORTS_PUBLIC_DIR]) {
    const resolved = safeContainedPath(dir, fileName);
    if (!resolved) continue;
    try {
      buf = await readFile(resolved);
      break;
    } catch {
      // try fallback dir
    }
  }
  if (!buf) return new Response("Not Found", { status: 404 });

  const url = new URL(req.url);
  const download = url.searchParams.get("download") === "1";
  const asciiName = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_") || `report.${meta.ext}`;
  const disposition = `${download ? "attachment" : "inline"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": meta.mime,
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": staff ? "private, no-store" : "public, max-age=3600",
    },
  });
}

