import { unlink } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { labTests } from "@/db/schema";

export const REPORTS_STORAGE_DIR = path.join(process.cwd(), "storage", "reports");
export const LEGACY_REPORTS_PUBLIC_DIR = path.join(process.cwd(), "public", "uploads", "reports");

export const MAX_REPORT_UPLOAD_BYTES = 10 * 1024 * 1024;

const EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_.\u0980-\u09FF-]+$/;

/** Validates actual file header magic bytes so extension/MIME spoofing is blocked. */
export function detectReportFileType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { ext: "pdf", mime: "application/pdf" };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export function sanitizeReportBaseName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .replace(/[^a-zA-Z0-9_.\u0980-\u09FF-]/g, "_")
    .replace(/\.+/g, "_")
    .replace(/_{2,}/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "")
    .slice(0, 80);
  return cleaned || "report";
}

export function validateReportFilename(fileName: string): { ext: string; mime: string } | null {
  if (!fileName || fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    return null;
  }
  if (!SAFE_FILENAME_RE.test(fileName)) return null;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const mime = EXT_TO_MIME[ext];
  if (!mime) return null;
  return { ext, mime };
}

export function safeContainedPath(baseDir: string, fileName: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const resolved = path.resolve(resolvedBase, fileName);
  if (!resolved.startsWith(resolvedBase + path.sep)) return null;
  return resolved;
}

export function isSafeReportUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^(https?:\/\/|\/(?!\/))/.test(url.trim());
}

export function isLocalReportUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return url.startsWith("/api/reports/") || url.startsWith("/uploads/reports/");
}

export function isReportImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const clean = url.split(/[?#]/)[0] ?? "";
  return /\.(png|jpe?g|webp)$/i.test(clean);
}

export function localReportDownloadHref(url: string): string {
  if (!url.startsWith("/api/reports/")) return url;
  return url.includes("?") ? `${url}&download=1` : `${url}?download=1`;
}

export function extractLocalReportFilename(url: string): string | null {
  if (!isLocalReportUrl(url)) return null;
  const clean = url.split(/[?#]/)[0] ?? "";
  const prefix = clean.startsWith("/api/reports/") ? "/api/reports/" : "/uploads/reports/";
  let name = clean.slice(prefix.length);
  try {
    name = decodeURIComponent(name);
  } catch {
    return null;
  }
  return validateReportFilename(name) ? name : null;
}

export async function deleteLocalReportIfUnreferenced(fileUrl: string): Promise<void> {
  const fileName = extractLocalReportFilename(fileUrl);
  if (!fileName) return;

  const [stillUsed] = await db
    .select({ id: labTests.id })
    .from(labTests)
    .where(eq(labTests.fileUrl, fileUrl))
    .limit(1);
  if (stillUsed) return;

  for (const dir of [REPORTS_STORAGE_DIR, LEGACY_REPORTS_PUBLIC_DIR]) {
    const p = safeContainedPath(dir, fileName);
    if (!p) continue;
    try {
      await unlink(p);
    } catch {
      // ignore missing file
    }
  }
}
