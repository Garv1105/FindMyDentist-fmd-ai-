"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Panel } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";

/** Shared bits for the Clinic OS screens on the FastAPI backend, in the same look as the demo screens. */

export const h3 = "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[length:calc(16px*var(--ts))] font-medium text-ink";
export const sub = "text-[13px] font-normal text-ink-3";
export const row = "flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0";

/** Load once, again on `reload()`; `null` while loading, an Error when it failed. */
export function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const reload = useCallback(() => fnRef.current().then(setData, (e: Error) => setErr(e.message)), []);
  useEffect(() => {
    let live = true;
    fn().then((d) => live && setData(d), (e: Error) => live && setErr(e.message));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fn is rebuilt every render; callers key the component to reload
  }, []);
  return { data, err, reload, setData };
}

/** A short confirmation line that clears itself. */
export function useSay() {
  const [msg, setMsg] = useState("");
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(""), 3500);
  }, []);
  useEffect(() => () => clearTimeout(t.current), []);
  const node = msg ? (
    <p role="status" className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-ok)_8%,transparent)] px-4 py-3 text-[14.5px] text-ink">
      {msg}
    </p>
  ) : null;
  return [say, node] as const;
}

export function ErrorLine({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-bad)_40%,transparent)] px-4 py-3 text-[14.5px] text-[var(--tone-bad)]">
      {children}
    </p>
  );
}

export function Loading({ tall = false }: { tall?: boolean }) {
  return (
    <div aria-busy aria-label="Loading">
      <Panel className={`${tall ? "h-[480px]" : "h-[260px]"} motion-safe:animate-pulse`} />
    </div>
  );
}

/** Run a save: busy flag, error text, and the result on success. */
export function useRun() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setErr("");
    try {
      return await fn();
    } catch (e) {
      setErr((e as Error).message);
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, setErr, run };
}

/** A pill tab bar like the patient record's. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: readonly (readonly [T, string])[]; value: T; onChange: (t: T) => void; label: string }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
      <div role="tablist" aria-label={label} className="flex w-max gap-1 rounded-full border border-line-strong p-1">
        {tabs.map(([t, name]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={value === t}
            onClick={() => onChange(t)}
            className={`whitespace-nowrap rounded-full px-4 py-1.5 text-[14px] ${value === t ? "bg-[var(--button-primary)] font-semibold text-[var(--button-primary-fg)]" : "text-ink-2 hover:text-ink"}`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Ask for a reason before an action the record keeps (remove, void, cancel). */
export function ReasonSheet({ title, label, action, hint, onClose, onSave }: { title: string; label: string; action: string; hint?: string; onClose: () => void; onSave: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave(reason.trim()));
        }}
      >
        <Field label={label} hint={hint}>
          <input className={fieldCls} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {action}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
