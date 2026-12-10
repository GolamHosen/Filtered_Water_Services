"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import type { FormState } from "@/lib/form";
import { validateByKey, type SchemaKey } from "@/lib/validation";

type Props = {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: ReactNode;
  submit: string;
  schemaKey?: SchemaKey;
  className?: string;
  resetOnOk?: boolean;
  btnClass?: string;
};

/** Form wrapper: validates via shared Zod schemas client-side and surfaces server/field errors cleanly. */
export function ActionForm({
  action,
  children,
  submit,
  schemaKey,
  className = "space-y-4",
  resetOnOk = true,
  btnClass = "btn btn-primary",
}: Props) {
  const [state, run, pending] = useActionState(action, {} as FormState);
  const [clientErr, setClientErr] = useState<{ error?: string; fieldErrors?: Record<string, string> }>({});
  const [clearedServer, setClearedServer] = useState(false);
  const ref = useRef<HTMLFormElement>(null);

  const activeError = clientErr.error ?? (!clearedServer ? state.error : undefined);
  const activeFields = clientErr.fieldErrors ?? (!clearedServer ? state.fieldErrors : undefined);

  useEffect(() => {
    if (resetOnOk && state.ok) ref.current?.reset();
  }, [state, resetOnOk]);

  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    const controls = form.querySelectorAll<HTMLElement>("[name]");
    let firstInvalid: HTMLElement | null = null;
    controls.forEach((el) => {
      const name = el.getAttribute("name");
      const hasErr = Boolean(name && activeFields?.[name]);
      if (hasErr) {
        el.setAttribute("aria-invalid", "true");
        if (!firstInvalid) firstInvalid = el;
      } else {
        el.removeAttribute("aria-invalid");
      }
    });
    if (firstInvalid && clientErr.error) {
      (firstInvalid as HTMLElement).focus({ preventScroll: false });
    }
  }, [activeFields, clientErr.error]);

  const clearFieldError = (name: string) => {
    if (!name) return;
    setClientErr((prev) => {
      if (!prev.fieldErrors?.[name]) return prev;
      const next = { ...prev.fieldErrors };
      delete next[name];
      const remaining = Object.values(next);
      return remaining.length > 0 ? { error: remaining[0], fieldErrors: next } : {};
    });
  };

  const fieldEntries = activeFields ? Object.entries(activeFields).filter(([k]) => k !== "_form") : [];

  return (
    <form
      ref={ref}
      noValidate={Boolean(schemaKey)}
      className={className}
      onInput={(e) => {
        setClearedServer(true);
        const target = e.target as HTMLElement | null;
        clearFieldError(target?.getAttribute("name") ?? "");
      }}
      onChange={(e) => {
        setClearedServer(true);
        const target = e.target as HTMLElement | null;
        clearFieldError(target?.getAttribute("name") ?? "");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (schemaKey) {
          const check = validateByKey(schemaKey, fd);
          if (!check.ok) {
            setClientErr({ error: check.error, fieldErrors: check.fieldErrors });
            return;
          }
        }
        setClientErr({});
        setClearedServer(false);
        startTransition(() => {
          run(fd);
        });
      }}
    >
      {children}
      {activeError && (
        <div role="alert" className="space-y-1 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <p>{activeError}</p>
          {fieldEntries.length > 1 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs font-normal text-red-700">
              {fieldEntries.map(([field, msg]) => (
                <li key={field}>
                  <button
                    type="button"
                    className="text-left underline"
                    onClick={() => ref.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus()}
                  >
                    {msg}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {state.ok && state.message && !clientErr.error && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={btnClass}>
        {pending ? "অপেক্ষা করুন…" : submit}
      </button>
    </form>
  );
}
