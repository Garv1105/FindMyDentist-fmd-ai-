"use client";

import { ChevronRight, Mail, Stethoscope } from "lucide-react";
import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { Button, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { clinics, type Clinic, type ClinicWrite } from "@/lib/fmd";
import { useMe } from "@/lib/me";
import { useClinic } from "../Shell";

const h2 = "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[length:calc(16px*var(--ts))] font-medium text-ink";
const sub = "text-[13px] font-normal text-ink-3";
const FIELDS: [keyof ClinicWrite, string, string?][] = [
  ["name", "Clinic name"],
  ["city", "City"],
  ["phone", "Clinic phone", "tel"],
  ["email", "Clinic email", "email"],
  ["gstin", "GSTIN (optional)"],
];

/** Settings on the FastAPI backend: the clinic's details (PATCH /clinics/{id}, owners only), and where each person's own
 *  profile and work email live. */
export function LiveSettings() {
  const { clinic, user } = useClinic();
  const me = useMe();
  const isOwner = user.role === "clinic_owner" || user.role === "clinic_manager";
  const [data, setData] = useState<Clinic | null>(null);
  const [form, setForm] = useState<ClinicWrite | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    clinics.get(clinic.id).then((r) => setData(r.clinic), (e: Error) => setError(e.message));
  }, [clinic.id]);

  if (!data)
    return error ? (
      <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{error}</p>
    ) : (
      <div aria-busy aria-label="Loading">
        <Panel className="h-[260px] motion-safe:animate-pulse" />
      </div>
    );
  const f: ClinicWrite = form ?? { name: data.name, city: data.city, phone: data.phone, email: data.email ?? "", gstin: data.gstin ?? "" };
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className={h2}>
          Clinic details <span className={sub}>{isOwner ? "shown on bills and on FMD" : "only an owner or manager can change these"}</span>
        </h2>
        <form
          className="mt-3 grid gap-3.5 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!form) return;
            setBusy(true);
            try {
              const next = await clinics.update(clinic.id, { ...form, email: form.email?.trim() || null, gstin: form.gstin?.trim() || null });
              setData(next);
              setForm(null);
              setError("");
              setSaved(true);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {FIELDS.map(([k, label, type]) => (
            <Field key={k} label={label}>
              <input
                id={`cs-${k}`}
                type={type ?? "text"}
                inputMode={type === "tel" ? "tel" : undefined}
                className={fieldCls}
                value={f[k] ?? ""}
                disabled={!isOwner}
                onChange={(e) => {
                  setSaved(false);
                  setForm({ ...f, [k]: e.target.value });
                }}
              />
            </Field>
          ))}
          {error && (
            <p role="alert" className="text-[14px] text-[var(--tone-bad)] sm:col-span-2">
              {error}
            </p>
          )}
          {isOwner && (
            <div className="flex items-center gap-3 sm:col-span-2">
              <Button type="submit" disabled={!form || busy}>
                {busy ? "Saving…" : "Save changes"}
              </Button>
              {saved && (
                <span role="status" className="text-[14px] text-[var(--tone-ok)]">
                  Saved.
                </span>
              )}
            </div>
          )}
        </form>
      </Panel>

      <Panel as="section" className="grid content-start gap-1 p-4 sm:p-5">
        <h2 className={h2}>You</h2>
        <Link href="/account/settings#security" className="flex items-center gap-3 rounded-xl px-1 py-3 hover:bg-[var(--surface-glass)]">
          <Mail className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
          <span className="min-w-0 flex-1">
            <span className="block text-[length:calc(15px*var(--ts))] text-ink">Work email</span>
            <span className="block truncate text-[13px] text-ink-3">{me?.email ?? "Not added"}</span>
          </span>
          {me?.email_verified ? <Tag tone="ok">Verified</Tag> : <Tag tone="warn">Not verified</Tag>}
          <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} />
        </Link>
        {me?.dentist_profile && (
          <Link href="/account/dentist" className="flex items-center gap-3 rounded-xl border-t border-line px-1 py-3 hover:bg-[var(--surface-glass)]">
            <Stethoscope className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
            <span className="min-w-0 flex-1">
              <span className="block text-[length:calc(15px*var(--ts))] text-ink">Your dentist profile</span>
              <span className="block text-[13px] text-ink-3">What patients see on FMD, and your verification</span>
            </span>
            <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} />
          </Link>
        )}
      </Panel>
    </div>
  );
}
