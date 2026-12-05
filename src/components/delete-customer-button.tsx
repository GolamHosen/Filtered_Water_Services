"use client";

import { useActionState, useCallback, useEffect, useState } from "react";
import { deleteCustomerAction } from "@/app/admin/(panel)/actions";
import { bn } from "@/lib/constants";
import type { FormState } from "@/lib/form";

type Props = {
  customerId: number;
  customerName: string;
  customerPhone: string;
  redirectTo?: string;
  label?: string;
  className?: string;
};

/** Confirmation modal button that permanently deletes a customer and all linked database records. */
export function DeleteCustomerButton({
  customerId,
  customerName,
  customerPhone,
  redirectTo,
  label = "মুছুন",
  className = "btn btn-ghost btn-sm !border-red-200 !text-red-700 hover:!bg-red-50",
}: Props) {
  const [open, setOpen] = useState(false);

  const runDelete = useCallback(
    async (_prev: FormState) => {
      const res = await deleteCustomerAction(customerId, redirectTo);
      if (res.ok) setOpen(false);
      return res;
    },
    [customerId, redirectTo],
  );

  const [state, action, pending] = useActionState(runDelete, {} as FormState);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        🗑 {label}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`del-cust-${customerId}`}
          onClick={() => {
            if (!pending) setOpen(false);
          }}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl border border-red-200 bg-white p-5 text-left whitespace-normal shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 id={`del-cust-${customerId}`} className="text-lg font-bold text-red-700">
                গ্রাহক স্থায়ীভাবে মুছে ফেলুন
              </h3>
              <p className="text-sm font-semibold text-slate-900">
                {customerName} ({bn(customerPhone)})
              </p>
            </div>

            <p className="rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-900">
              এই গ্রাহকের সব অর্ডার, ডেলিভারি, পেমেন্ট, জার খাতা, নিয়মিত অর্ডার (সাবস্ক্রিপশন), ওটিপি এবং এসএমএস লগ ডাটাবেজ থেকে সম্পূর্ণভাবে মুছে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।
            </p>

            {state.error && (
              <p role="alert" className="rounded-xl bg-red-100 px-3 py-2 text-sm font-medium text-red-800">
                {state.error}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setOpen(false)}
                className="btn btn-ghost btn-sm"
              >
                বাতিল
              </button>
              <form action={action}>
                <button type="submit" disabled={pending} className="btn btn-danger btn-sm">
                  {pending ? "মুছে ফেলা হচ্ছে…" : "হ্যাঁ, সব তথ্য মুছুন"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

