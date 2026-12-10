"use client";

import Link from "next/link";
import { useActionState, useCallback, useState } from "react";
import { deleteObjectionAction, updateObjectionAction } from "@/app/admin/(panel)/actions";
import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui";
import { bn, fmtDateTime, labelOf, OBJECTION_CATEGORIES, OBJECTION_STATUS, toneOf } from "@/lib/constants";
import type { FormState } from "@/lib/form";

export type AdminObjectionRow = {
  id: number;
  customerId: number | null;
  name: string;
  phone: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  adminNote: string;
  resolvedAt: Date | string | null;
  createdAt: Date | string;
  customerName?: string | null;
  institutionName?: string | null;
};

type CardProps = {
  item: AdminObjectionRow;
  expandOpen?: boolean;
  hideCustomerLink?: boolean;
};

function AdminObjectionCard({ item, expandOpen = false, hideCustomerLink = false }: CardProps) {
  const [open, setOpen] = useState(expandOpen && item.status !== "resolved");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const runUpdate = useCallback(
    (prev: FormState, fd: FormData) => updateObjectionAction(item.id, prev, fd),
    [item.id],
  );

  const runDelete = useCallback(async () => deleteObjectionAction(item.id), [item.id]);
  const [delState, delAction, delPending] = useActionState(runDelete, {} as FormState);

  const displayName = item.institutionName || item.customerName || item.name;
  const subName = item.institutionName && item.name && item.name !== item.institutionName ? item.name : null;

  return (
    <article
      className={`rounded-2xl border p-4 transition ${
        item.status === "new"
          ? "border-red-200 bg-red-50/35"
          : item.status === "reviewing"
            ? "border-amber-200 bg-amber-50/30"
            : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={toneOf(OBJECTION_STATUS, item.status)}>{labelOf(OBJECTION_STATUS, item.status)}</Badge>
            <Badge tone="sky">{labelOf(OBJECTION_CATEGORIES, item.category)}</Badge>
            {item.customerId ? (
              <Badge tone="green">নিবন্ধিত গ্রাহক</Badge>
            ) : (
              <Badge tone="slate">অতিথি / অনিবন্ধিত</Badge>
            )}
          </div>
          <h3 className="text-base font-bold text-slate-900">{item.subject}</h3>
          <p className="text-xs text-slate-600">
            প্রেরক:{" "}
            {item.customerId && !hideCustomerLink ? (
              <Link href={`/admin/customers/${item.customerId}`} className="font-semibold text-sky-800 underline">
                {displayName}
              </Link>
            ) : (
              <b className="text-slate-900">{displayName}</b>
            )}
            {subName ? ` (${subName})` : ""} •{" "}
            <a href={`tel:${item.phone}`} className="font-medium text-sky-700 underline">
              📞 {bn(item.phone)}
            </a>
          </p>
        </div>

        <div className="text-right text-xs text-slate-500">
          <p>{fmtDateTime(item.createdAt)}</p>
          {item.resolvedAt && <p className="text-emerald-700">সমাধান: {fmtDateTime(item.resolvedAt)}</p>}
        </div>
      </div>

      <p className="mt-3 whitespace-pre-line rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800">
        {item.message}
      </p>

      {item.adminNote && !open && (
        <p className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-950">
          <b>আপনার জবাব / নোট:</b> {item.adminNote}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setOpen((v) => !v)} className="btn btn-ghost btn-sm">
            {open ? "ফর্ম বন্ধ করুন" : item.adminNote ? "জবাব ও অবস্থা সম্পাদনা" : "জবাব লিখুন / অবস্থা বদলান"}
          </button>
          {item.customerId && !hideCustomerLink && (
            <Link href={`/admin/customers/${item.customerId}`} className="text-xs font-semibold text-sky-700 underline">
              গ্রাহক প্রোফাইল →
            </Link>
          )}
        </div>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="btn btn-ghost btn-sm !border-red-200 !text-red-700 hover:!bg-red-50"
          >
            🗑 মুছুন
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-red-700">নিশ্চিত?</span>
            <form action={delAction}>
              <button type="submit" disabled={delPending} className="btn btn-danger btn-sm">
                {delPending ? "মুছছে…" : "হ্যাঁ, মুছুন"}
              </button>
            </form>
            <button type="button" disabled={delPending} onClick={() => setConfirmDelete(false)} className="btn btn-ghost btn-sm">
              বাতিল
            </button>
          </div>
        )}
      </div>

      {delState.error && (
        <p role="alert" className="mt-2 rounded-xl bg-red-100 px-3 py-2 text-xs font-medium text-red-800">
          {delState.error}
        </p>
      )}

      {open && (
        <ActionForm
          action={runUpdate}
          schemaKey="objectionUpdate"
          submit="সংরক্ষণ করুন"
          resetOnOk={false}
          className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
          btnClass="btn btn-primary btn-sm"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">অবস্থা</span>
              <select name="status" defaultValue={item.status} className="input !py-1.5 text-sm">
                {OBJECTION_STATUS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-slate-700">কর্তৃপক্ষের জবাব / নোট (গ্রাহক দেখতে পাবেন)</span>
              <textarea
                name="adminNote"
                rows={2}
                defaultValue={item.adminNote}
                maxLength={1000}
                placeholder="গ্রাহকের অভিযোগের প্রেক্ষিতে কী ব্যবস্থা নেওয়া হয়েছে বা জবাব লিখুন…"
                className="input resize-y text-sm"
              />
            </label>
          </div>
        </ActionForm>
      )}
    </article>
  );
}

/** Shared list renderer for customer objection letters in /admin and /admin/objections. */
export function AdminObjectionsList({
  items,
  expandOpen = false,
  hideCustomerLink = false,
  empty = "কোনো অভিযোগপত্র নেই।",
}: {
  items: AdminObjectionRow[];
  expandOpen?: boolean;
  hideCustomerLink?: boolean;
  empty?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
        {empty}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <AdminObjectionCard
          key={item.id}
          item={item}
          expandOpen={expandOpen}
          hideCustomerLink={hideCustomerLink}
        />
      ))}
    </div>
  );
}

