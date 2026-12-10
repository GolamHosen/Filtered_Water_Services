"use client";

import Link from "next/link";
import { startTransition, useActionState, useCallback, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { addLabAction } from "@/app/admin/(panel)/actions";
import { LAB_RESULTS, SAMPLE_STAGES } from "@/lib/constants";
import type { FormState } from "@/lib/form";
import { labTestSchema, parseWithSchema } from "@/lib/validation";

const MAX_MB_BYTES = 10 * 1024 * 1024;

type Props = {
  today: string;
  compact?: boolean;
  cloudinaryActive?: boolean;
};

/** Inner form — remounted cleanly on submission success while keeping outer feedback visible. */
function InnerLabForm({
  today,
  compact,
  cloudinaryActive = false,
  onSuccess,
  onDirty,
}: Props & { onSuccess: (message: string) => void; onDirty: () => void }) {
  const wrappedAction = useCallback(
    async (prev: FormState, fd: FormData) => {
      const result = await addLabAction(prev, fd);
      if (result.ok) onSuccess(result.message || "ল্যাব রেকর্ড যুক্ত হয়েছে।");
      return result;
    },
    [onSuccess],
  );

  const [state, run, pending] = useActionState(wrappedAction, {} as FormState);
  const [clientError, setClientError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState("");
  const [uploadStorage, setUploadStorage] = useState<"cloudinary" | "local" | "">("");
  const [uploadError, setUploadError] = useState("");
  const [mode, setMode] = useState<"upload" | "link">("upload");

  const clearUpload = useCallback(() => {
    setFileName(null);
    setUploadedUrl("");
    setUploadStorage("");
    setUploadError("");
    if (fileRef.current) fileRef.current.value = "";
  }, []);

  const handleFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      onDirty();
      setUploadError("");
      const file = e.target.files?.[0];
      if (!file) {
        clearUpload();
        return;
      }

      if (file.size > MAX_MB_BYTES) {
        setFileName(file.name);
        setUploadedUrl("");
        setUploadError("ফাইলের আকার ১০ MB-র বেশি হতে পারবে না।");
        return;
      }

      setFileName(file.name);
      setUploading(true);

      try {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch("/api/admin/upload", { method: "POST", body });
        const data = (await res.json()) as { url?: string; error?: string; storage?: "cloudinary" | "local" };
        if (!res.ok || data.error || !data.url) {
          setUploadError(data.error || "আপলোড ব্যর্থ হয়েছে।");
          setUploadedUrl("");
          setUploadStorage("");
        } else {
          setUploadedUrl(data.url);
          setUploadStorage(data.storage ?? "");
        }
      } catch {
        setUploadError("আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।");
        setUploadedUrl("");
      } finally {
        setUploading(false);
      }
    },
    [clearUpload, onDirty],
  );

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (uploading) return;
    setClientError("");
    const fd = new FormData(e.currentTarget);
    if (mode === "upload") {
      if (uploadedUrl) fd.set("fileUrl", uploadedUrl);
      else fd.delete("fileUrl");
    }
    const check = parseWithSchema(labTestSchema, fd);
    if (!check.ok) {
      setClientError(check.error);
      return;
    }
    startTransition(() => {
      run(fd);
    });
  };

  const busy = pending || uploading;
  const inputPad = compact ? "!py-2 text-sm" : "";

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onChange={() => {
        setClientError("");
        onDirty();
      }}
      className={compact ? "space-y-2.5" : "mb-4 space-y-3"}
    >
      <div className={compact ? "grid grid-cols-2 gap-2.5" : "grid gap-3 sm:grid-cols-3"}>
        <input type="date" name="date" defaultValue={today} className={`input ${inputPad}`} />
        <select name="sampleStage" defaultValue="raw" className={`input ${inputPad}`}>
          {SAMPLE_STAGES.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select name="result" defaultValue="pending" className={`input ${inputPad}`}>
          {LAB_RESULTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <input name="labName" placeholder="ল্যাবের নাম" className={`input ${inputPad}`} />
        <input
          name="parameters"
          placeholder="প্যারামিটার (যেমন: কলিফর্ম, আর্সেনিক, TDS)"
          className={`input ${inputPad} ${compact ? "col-span-2" : "sm:col-span-2"}`}
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:text-sm">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`rounded-lg px-2.5 py-1 transition ${
              mode === "upload" ? "bg-sky-100 text-sky-800" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            📤 ফাইল আপলোড
          </button>
          <button
            type="button"
            onClick={() => setMode("link")}
            className={`rounded-lg px-2.5 py-1 transition ${
              mode === "link" ? "bg-sky-100 text-sky-800" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🔗 বাহ্যিক লিংক
          </button>
          <span
            className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium ${
              cloudinaryActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"
            }`}
          >
            {cloudinaryActive ? "☁️ Cloudinary সংযুক্ত" : "💾 লোকাল স্টোরেজ"}
          </span>
        </div>

        {mode === "upload" ? (
          <div className="space-y-1.5">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-sky-200 bg-sky-50/50 px-3 py-2.5 text-xs transition hover:border-sky-300 hover:bg-sky-50 sm:text-sm">
              <span className="text-base">📎</span>
              <span className="min-w-0 flex-1 truncate text-slate-700">
                {uploading
                  ? "আপলোড হচ্ছে…"
                  : fileName || "PDF, PNG, JPG বা WebP ফাইল বাছাই করুন (সর্বোচ্চ ১০ MB)"}
              </span>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {uploadedUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700">
                <span>
                  {uploadStorage === "cloudinary" ? "✓ Cloudinary-তে আপলোড সম্পন্ন" : "✓ আপলোড সম্পন্ন"}
                </span>
                <span className="flex items-center gap-3">
                  <a href={uploadedUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-700 underline">
                    প্রিভিউ ↗
                  </a>
                  <button type="button" onClick={clearUpload} className="text-red-600 underline">
                    মুছুন
                  </button>
                </span>
              </div>
            )}
            {uploadError && <p className="text-xs font-medium text-red-600">{uploadError}</p>}
          </div>
        ) : (
          <input
            name="fileUrl"
            placeholder="রিপোর্টের লিংক (PDF, https://…)"
            className={`input w-full ${inputPad}`}
          />
        )}
      </div>

      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm">
        <input type="checkbox" name="publicVisible" defaultChecked className="h-4 w-4" />
        গ্রাহকদের পেজে সবার জন্য প্রকাশ করুন
      </label>

      {!compact && (
        <p className="text-xs text-amber-700">
          শুধু প্রকৃত ও বৈধ রিপোর্টই প্রকাশ করুন। প্রকাশিত হলে সাইটের &quot;পানির মান&quot; পেজে সবাই দেখতে পারবে।
        </p>
      )}

      {(clientError || state.error) && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
          {clientError || state.error}
        </p>
      )}

      <button type="submit" disabled={busy} className={`btn btn-primary ${compact ? "btn-sm w-full" : ""}`}>
        {uploading ? "ফাইল আপলোড হচ্ছে…" : pending ? "সংরক্ষণ হচ্ছে…" : "রিপোর্ট সংরক্ষণ করুন"}
      </button>
    </form>
  );
}

/** Upload + save lab quality report form; preserves confirmation notice after form reset. */
export function LabTestUploadForm({ today, compact = false, cloudinaryActive = false }: Props) {
  const [resetKey, setResetKey] = useState(0);
  const [successMsg, setSuccessMsg] = useState("");

  const handleSuccess = useCallback((message: string) => {
    setSuccessMsg(message);
    setResetKey((k) => k + 1);
  }, []);

  const handleDirty = useCallback(() => {
    setSuccessMsg("");
  }, []);

  return (
    <div>
      {successMsg && (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 sm:text-sm"
        >
          <span>✓ {successMsg}</span>
          <Link href="/quality" target="_blank" className="font-semibold text-sky-700 underline">
            সাইটে দেখুন ↗
          </Link>
        </div>
      )}
      <InnerLabForm
        key={resetKey}
        today={today}
        compact={compact}
        cloudinaryActive={cloudinaryActive}
        onSuccess={handleSuccess}
        onDirty={handleDirty}
      />
    </div>
  );
}

