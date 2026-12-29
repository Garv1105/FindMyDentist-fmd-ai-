"use client";

import { useEffect, useState } from "react";
import { Button, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { OtpStep, useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { fmd, fmtPhone, type Me } from "@/lib/fmd";
import { Section } from "./Dentist";

/* Keshav's account deletion (GET/POST/DELETE /me/deletion, POST /me/deletion/code): a grace period, then erasure. */
type Blocker = { code: "sole_owner" | "upcoming_appointments"; message: string; clinic_name: string | null; count: number | null };
type Request = { reference: string; status: string; scheduled_for: string | null; created_at: string; blockers: Blocker[]; forwarded_to: string[] };
type Preview = {
  blockers: Blocker[];
  is_dentist: boolean;
  signed_clinical_records: boolean;
  clinic_staff: boolean;
  clinical_retention_years: number;
  clinics_holding_records: { clinic_id: string; clinic_name: string }[];
  upcoming_fmd_visits: number;
  grace_days: number;
  request: Request | null;
};
const REASONS: [string, string][] = [
  ["not_using", "I don't use it any more"],
  ["privacy", "Privacy worries"],
  ["too_many_messages", "Too many messages"],
  ["found_another_app", "I found another app"],
  ["duplicate_account", "I have another account"],
  ["other", "Something else"],
];
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const del = {
  preview: () => fmd<Preview>("/me/deletion"),
  code: () => fmd<void>("/me/deletion/code", { method: "POST" }),
  start: (b: { otp: string; reason: string | null; details: string | null; ask_clinics: boolean }) => fmd<Request>("/me/deletion", { body: b }),
  cancel: () => fmd<void>("/me/deletion", { method: "DELETE" }),
};

export function LiveDeleteAccount({ me }: { me: Me }) {
  const [p, setP] = useState<Preview | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const { err, run } = useRun();
  const load = () => del.preview().then(setP);
  useEffect(() => void load().catch(() => setP(null)), []);
  if (!p) return null;
  const req = p.request;

  return (
    <Section title="Delete your account" tag={req && <Tag tone="warn">Deletion scheduled</Tag>}>
      {note && <Notice kind="success">{note}</Notice>}
      {err && <Notice kind="error">{err}</Notice>}
      {req ? (
        <>
          <p className="text-[14.5px] text-ink-2">
            Your account is set to be deleted{req.scheduled_for ? ` on ${day(req.scheduled_for)}` : ""} (reference <span className="tabular-nums">{req.reference}</span>). Until then you can change your mind and keep it.
          </p>
          {req.blockers.length > 0 && (
            <ul className="list-disc pl-5 text-[14px] text-ink-2">
              {req.blockers.map((b) => (
                <li key={b.code + (b.clinic_name ?? "")}>{b.message}</li>
              ))}
            </ul>
          )}
          {req.forwarded_to.length > 0 && <p className="text-[14px] text-ink-3">We asked {req.forwarded_to.join(", ")} to erase their records too.</p>}
          <div>
            <Button variant="secondary" onClick={() => void run(async () => (await del.cancel(), await load(), setNote("Deletion cancelled. Your account stays as it is.")))}>
              Keep my account
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[14.5px] text-ink-2">This deletes your FMD account and the information in it after {p.grace_days} days, so you can change your mind. We explain exactly what happens before you confirm.</p>
          {p.blockers.length > 0 && (
            <div className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] px-4 py-3 text-[14px] text-ink">
              <p className="font-medium">Sort these out first</p>
              <ul className="mt-1 list-disc pl-5 text-ink-2">
                {p.blockers.map((b) => (
                  <li key={b.code + (b.clinic_name ?? "")}>{b.message}</li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <Button variant="secondary" className="!text-[var(--tone-bad)]" disabled={p.blockers.length > 0} onClick={() => (setNote(null), setOpen(true))}>
              Delete my account
            </Button>
          </div>
        </>
      )}
      {open && (
        <DeleteSheet
          me={me}
          p={p}
          onClose={() => setOpen(false)}
          onDone={async () => {
            setOpen(false);
            await load();
            setNote("We've scheduled the deletion.");
          }}
        />
      )}
    </Section>
  );
}

function DeleteSheet({ me, p, onClose, onDone }: { me: Me; p: Preview; onClose: () => void; onDone: () => Promise<void> }) {
  const { busy, err, run } = useRun();
  const [step, setStep] = useState<"explain" | "code">("explain");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [askClinics, setAskClinics] = useState(false);
  const [sure, setSure] = useState(false);
  const clinics = p.clinics_holding_records;
  return (
    <Sheet title="Delete your account?" onClose={onClose}>
      <div className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        {step === "explain" ? (
          <>
            <div className="grid gap-3 text-[14px] text-ink-2">
              <div>
                <p className="font-medium text-ink">After {p.grace_days} days we delete</p>
                <ul className="mt-1 list-disc pl-5">
                  <li>your profile, preferences and sign-ins</li>
                  <li>records you uploaded and anything you shared</li>
                  <li>your FMD AI conversations, posts and comments</li>
                </ul>
              </div>
              <div>
                <p className="font-medium text-ink">What stays</p>
                <ul className="mt-1 list-disc pl-5">
                  <li>payment invoices and receipts, as the law requires</li>
                  {p.upcoming_fmd_visits > 0 && <li>your {p.upcoming_fmd_visits === 1 ? "upcoming visit" : `${p.upcoming_fmd_visits} upcoming visits`} booked through FMD stay booked; cancel them with the clinic if you need to</li>}
                  {(p.signed_clinical_records || p.clinic_staff) && <li>your name on clinic records you signed or worked on, marked as former staff</li>}
                  <li>clinics keep treatment records for at least {p.clinical_retention_years} years after your last visit</li>
                </ul>
              </div>
            </div>
            {clinics.length > 0 && (
              <label className="flex items-start gap-2.5 text-[14px] text-ink">
                <input type="checkbox" checked={askClinics} onChange={(e) => setAskClinics(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
                Also ask {clinics.map((c) => c.clinic_name).join(", ")} to erase my record. It&apos;s their decision.
              </label>
            )}
            <Field label="Why are you leaving? (optional)">
              <select className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">Choose a reason</option>
                {REASONS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            {reason && (
              <Field label="Anything else? (optional)">
                <input className={fieldCls} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />
              </Field>
            )}
            <label className="flex items-start gap-2.5 text-[14px] text-ink">
              <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
              I understand my account and its data will be deleted after {p.grace_days} days, and this can&apos;t be undone once it&apos;s done.
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Keep my account
              </Button>
              <Button disabled={!sure || busy} onClick={() => void run(async () => (await del.code(), setStep("code")))}>
                {busy ? "Sending code…" : "Continue"}
              </Button>
            </div>
          </>
        ) : (
          <OtpStep
            to={me.phone ? fmtPhone(me.phone) : "your mobile"}
            busy={busy}
            run={run}
            onResend={() => del.code()}
            onBack={() => setStep("explain")}
            onCode={(otp) => run(async () => (await del.start({ otp, reason: reason || null, details: details.trim() || null, ask_clinics: askClinics }), await onDone()))}
          />
        )}
      </div>
    </Sheet>
  );
}
