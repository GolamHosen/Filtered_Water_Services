import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { labTests } from "@/db/schema";
import { sanitizeReportBaseName } from "@/lib/uploads";

type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
};

function parseCloudinaryUrl(raw: string): { cloudName: string; apiKey: string; apiSecret: string } | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "cloudinary:") return null;
    const cloudName = u.hostname.trim();
    const apiKey = decodeURIComponent(u.username || "").trim();
    const apiSecret = decodeURIComponent(u.password || "").trim();
    if (!cloudName || !apiKey || !apiSecret) return null;
    return { cloudName, apiKey, apiSecret };
  } catch {
    return null;
  }
}

function readCloudinaryConfig(): CloudinaryConfig | null {
  const folder = (process.env.CLOUDINARY_FOLDER || "wholesome-water/reports").replace(/^\/+|\/+$/g, "");
  const fromUrl = parseCloudinaryUrl(process.env.CLOUDINARY_URL || "");
  if (fromUrl) {
    return { ...fromUrl, folder };
  }

  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret, folder };
}

export function cloudinaryConfigured(): boolean {
  return Boolean(readCloudinaryConfig());
}

/** Safe non-secret status summary for admin UI pages. */
export function getCloudinaryStatus() {
  const cfg = readCloudinaryConfig();
  return {
    configured: Boolean(cfg),
    cloudName: cfg?.cloudName ?? "",
    folder: cfg?.folder ?? "wholesome-water/reports",
  };
}

function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== "" && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto.createHash("sha1").update(`${toSign}${apiSecret}`).digest("hex");
}

export type CloudinaryUploadResult =
  | { ok: true; url: string; publicId: string; resourceType: string }
  | { ok: false; error: string };

/** Upload a validated lab report buffer (PDF, PNG, JPG, WebP) directly to Cloudinary. */
export async function uploadReportToCloudinary(input: {
  buffer: Buffer;
  fileName: string;
  mime: string;
  ext: string;
}): Promise<CloudinaryUploadResult> {
  const cfg = readCloudinaryConfig();
  if (!cfg) {
    return { ok: false, error: "Cloudinary কনফিগার করা নেই।" };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const safeBase = sanitizeReportBaseName(input.fileName);
  const publicId = `${Date.now()}-${safeBase}`;

  const signedParams: Record<string, string | number> = {
    folder: cfg.folder,
    public_id: publicId,
    timestamp,
  };
  const signature = signParams(signedParams, cfg.apiSecret);

  const form = new FormData();
  const blob = new Blob([new Uint8Array(input.buffer)], { type: input.mime });
  form.append("file", blob, `${safeBase}.${input.ext}`);
  form.append("api_key", cfg.apiKey);
  form.append("timestamp", String(timestamp));
  form.append("signature", signature);
  form.append("folder", cfg.folder);
  form.append("public_id", publicId);

  try {
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/auto/upload`;
    const res = await fetch(endpoint, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(25_000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      secure_url?: string;
      public_id?: string;
      resource_type?: string;
      error?: { message?: string };
    };

    if (!res.ok || !data.secure_url) {
      const msg = data.error?.message ? `Cloudinary ত্রুটি: ${data.error.message}` : `Cloudinary আপলোড ব্যর্থ (HTTP ${res.status})।`;
      return { ok: false, error: msg.slice(0, 260) };
    }

    return {
      ok: true,
      url: data.secure_url,
      publicId: data.public_id ?? `${cfg.folder}/${publicId}`,
      resourceType: data.resource_type ?? "image",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "নেটওয়ার্ক ত্রুটি";
    return { ok: false, error: `Cloudinary সংযোগ ব্যর্থ: ${msg.slice(0, 180)}` };
  }
}

export function isCloudinaryReportUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^https:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|raw|video)\/upload\//i.test(url.trim());
}

/** Build a direct attachment download URL for Cloudinary files without mutating non-Cloudinary URLs. */
export function cloudinaryDownloadHref(url: string): string {
  if (!isCloudinaryReportUrl(url)) return url;
  if (/\/upload\/[^/]*fl_attachment/i.test(url)) return url;
  return url.replace(/(\/upload\/)(?!fl_attachment)/i, "$1fl_attachment/");
}

function extractCloudinaryAsset(url: string, expectedCloud: string): { resourceType: string; publicId: string } | null {
  try {
    const u = new URL(url.trim());
    if (u.hostname !== "res.cloudinary.com") return null;
    const match = u.pathname.match(/^\/([^/]+)\/(image|raw|video)\/upload\/(.+)$/i);
    if (!match) return null;
    const [, cloud, resourceType, rest] = match;
    if (cloud !== expectedCloud) return null;

    // Strip transformation segments and optional version segment (e.g. fl_attachment/v1733390000/)
    const parts = rest.split("/");
    let idx = 0;
    while (idx < parts.length - 1) {
      if (/^v\d+$/.test(parts[idx])) {
        idx += 1;
        break;
      }
      if (parts[idx].includes(",") || parts[idx].startsWith("fl_")) {
        idx += 1;
      } else {
        break;
      }
    }
    const idWithExt = parts.slice(idx).map((p) => decodeURIComponent(p)).join("/");
    if (!idWithExt) return null;

    // For image/video, Cloudinary public_id excludes file extension; for raw, extension is part of public_id.
    const publicId = resourceType === "raw" ? idWithExt : idWithExt.replace(/\.[^/.]+$/, "");
    return { resourceType, publicId };
  } catch {
    return null;
  }
}

/** Delete a Cloudinary lab report asset when no remaining lab_tests row references the URL. */
export async function deleteCloudinaryReportIfUnreferenced(fileUrl: string): Promise<void> {
  const cfg = readCloudinaryConfig();
  if (!cfg || !isCloudinaryReportUrl(fileUrl)) return;

  const asset = extractCloudinaryAsset(fileUrl, cfg.cloudName);
  if (!asset) return;

  const [stillUsed] = await db
    .select({ id: labTests.id })
    .from(labTests)
    .where(eq(labTests.fileUrl, fileUrl))
    .limit(1);
  if (stillUsed) return;

  const timestamp = Math.floor(Date.now() / 1000);
  const signedParams: Record<string, string | number> = {
    invalidate: "true",
    public_id: asset.publicId,
    timestamp,
  };
  const signature = signParams(signedParams, cfg.apiSecret);

  const body = new URLSearchParams({
    public_id: asset.publicId,
    timestamp: String(timestamp),
    invalidate: "true",
    api_key: cfg.apiKey,
    signature,
  });

  try {
    await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${asset.resourceType}/destroy`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch {
    // Do not block row deletion if remote cleanup fails transiently.
  }
}
