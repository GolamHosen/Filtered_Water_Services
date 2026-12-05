"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/lib/form";

type Props = {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: ReactNode;
  submit: string;
  className?: string;
  resetOnOk?: boolean;
  btnClass?: string;
};

/** Form wrapper: shows server errors/success without React 19's automatic field reset on failure. */
export function ActionForm({
  action,
  children,
  submit,
  className = "space-y-4",
  resetOnOk = true,
  btnClass = "btn btn-primary",
}: Props) {
  const [state, run, pending] = useActionState(action, {} as FormState);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnOk && state.ok) ref.current?.reset();
  }, [state, resetOnOk]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => {
          run(fd);
        });
      }}
    >
      {children}
      {state.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && state.message && (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={btnClass}>
        {pending ? "অপেক্ষা করুন…" : submit}
      </button>
    </form>
  );
}
