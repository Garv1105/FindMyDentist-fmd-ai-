"use client";

import { BadgeCheck, Check, CircleAlert, Clock3, ExternalLink, FileText, Fingerprint, Plus, ShieldCheck, Trash2, Upload } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, IconButton, Tag } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { Select } from "@/components/app/Select";
import { useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { account, type Me } from "@/lib/fmd";
import { caseStage, colleges, referenceList, verification, type CaseUpdate, type DocumentKind, type Option, type Qualification, type VDocument, type VState } from "@/lib/dentistApi";
import { authChanged, useCouncils } from "@/lib/me";

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp";
const thisYear = new Date().getFullYear();
/** where the ID check was started from: the partner always sends people back to /account/dentist */
const RETURN = "fmd-verify-return";

/**
 * "Get verified" on the FastAPI backend (/me/verification): the registration and its certificate, every degree with
 * its certificate, an identity check, then consent and submit. FMD's team reviews it; the backend says what is still
 * missing (`requirements`) and whether it can be sent. Progress is kept on the server, so a dentist can stop anywhere.
 */
export function LiveVerification({ me, onChange }: { me: Me; onChange: () => void }) {
  const [s, setS] = useState<VState | null>(null);
  const { busy, err, setErr, run } = useRun();
  const query = useSearchParams();
  const back = useRef(false);
  const apply = useCallback(
    (next: VState) => {
      setS(next);
      onChange();
    },
    [onChange],
  );
  useEffect(() => {
    verification.state().then(setS, (e: Error) => setErr(e.message));
    // back from the identity provider (?kyc=done): fetch its result once, on the page the check was started from
    if (query.get("kyc") && !back.current) {
      back.current = true;
      const from = sessionStorage.getItem(RETURN);
      sessionStorage.removeItem(RETURN);
      if (from?.startsWith("/") && from.split("?")[0] !== window.location.pathname) return window.location.replace(`${from}${from.includes("?") ? "&" : "?"}kyc=done`);
      verification.refreshIdentity().then(setS, () => undefined);
    }
  }, [query, setErr]);

  if (!s) return <div className="h-48 animate-pulse rounded-2xl border border-line bg-[var(--surface)]" aria-busy />;
  const stage = caseStage(s);
  const c = s.case;
  const req = (k: string) => s.requirements.find((r) => r.key === k);
  const done = (...keys: string[]) => keys.every((k) => req(k)?.done ?? true);
  const editable = !c || s.can_edit;
  const status = me.dentist_profile?.verification_status ?? null;

  return (
    <section id="verify" aria-label="Verification" className="grid scroll-mt-24 gap-5 rounded-2xl border border-line bg-[var(--surface)] p-4 sm:p-6">
      <Header stage={stage} status={status} />
      {err && <Notice kind="error">{err}</Notice>}
      {stage === "needs_info" && c?.decision_note && (
        <Notice kind="info">
          <b>FMD asked for more information:</b> {c.decision_note}
        </Notice>
      )}
      {stage === "rejected" && (
        <Notice kind="error">
          <b>FMD couldn&apos;t verify this registration.</b> {c?.decision_note}
        </Notice>
      )}

      {stage === "review" ? (
        <InReview s={s} />
      ) : stage === "approved" || stage === "rejected" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[14px] text-ink-2">
            {stage === "approved" ? "Adding a specialty or renewing your registration? Start a new check; your verified degrees carry over." : "Fix what FMD pointed out and send it again."}
          </p>
          <Button variant="secondary" disabled={busy} onClick={() => run(async () => apply(await verification.start()))}>
            {stage === "approved" ? "Start a new check" : "Start again"}
          </Button>
        </div>
      ) : (
        <>
          <Registration me={me} s={s} editable={editable} done={done("registration", "registration_certificate", "name_change_proof", "renewal_receipt")} run={run} busy={busy} apply={apply} />
          <Degrees s={s} editable={editable} done={done("bds", "degree_certificates") && !req("degree_years")} run={run} busy={busy} apply={apply} />
          <Identity s={s} done={done("identity")} run={run} busy={busy} />
          <Submit s={s} run={run} busy={busy} apply={apply} />
        </>
      )}
    </section>
  );
}

function Header({ stage, status }: { stage: ReturnType<typeof caseStage>; status: string | null }) {
  const look =
    stage === "approved" || status === "verified"
      ? { tone: "bg-emerald-500/15 text-emerald-400", tag: <Tag tone="ok">Verified</Tag>, text: "FMD checked your registration with your dental council. Your profile shows the badge." }
      : stage === "review"
        ? { tone: "bg-amber-500/15 text-amber-400", tag: <Tag tone="warn">In review</Tag>, text: "FMD's team is checking your documents. You'll get an email when it's done." }
        : stage === "needs_info"
          ? { tone: "bg-amber-500/15 text-amber-400", tag: <Tag tone="warn">More information needed</Tag>, text: "Add what FMD asked for below, then send it again." }
          : stage === "rejected"
            ? { tone: "bg-rose-500/15 text-rose-400", tag: <Tag tone="bad">Not approved</Tag>, text: "This check was closed without the badge." }
            : { tone: "bg-[rgb(var(--accent-rgb)/0.15)] text-[var(--accent)]", tag: <Tag tone="bad">Not verified</Tag>, text: "Four short steps, about 10 minutes. Your progress is saved as you go." };
  return (
    <div className="flex flex-wrap items-start gap-3">
      <span className={`grid size-11 shrink-0 place-items-center rounded-full ${look.tone}`}>
        <BadgeCheck className="size-6" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[length:calc(18px*var(--hs))] font-semibold text-ink">Get verified</h2>
        <p className="text-[13.5px] text-ink-3">{look.text}</p>
      </div>
      {look.tag}
    </div>
  );
}

/** a numbered step: a green tick once the backend says it's complete */
function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <fieldset className="grid gap-3 border-t border-line pt-5">
      <legend className="contents">
        <span className="flex items-center gap-2.5">
          <span className={`grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${done ? "bg-emerald-500 text-white" : "bg-[var(--accent)] text-white"}`}>
            {done ? <Check className="size-4" strokeWidth={3} aria-label="Done" /> : n}
          </span>
          <span className="text-[length:calc(16px*var(--ts))] font-semibold text-ink">{title}</span>
        </span>
      </legend>
      {children}
    </fieldset>
  );
}

type StepProps = { s: VState; run: (fn: () => Promise<void>) => Promise<void>; busy: boolean; apply: (s: VState) => void };

/* ---------------- 1. registration ---------------- */

function Registration({ me, s, editable, done, run, busy, apply }: StepProps & { me: Me; editable: boolean; done: boolean }) {
  const councils = useCouncils();
  const reg = me.dentist_profile;
  const c = s.case;
  const [f, setF] = useState({
    council: reg?.council ?? "",
    no: reg?.registration_no ?? "",
    year: reg?.registration_year ? String(reg.registration_year) : "",
    type: c?.registration_type ?? "permanent",
    until: c?.registration_valid_until ?? "",
    differs: c?.name_differs ?? false,
    name: c?.name_on_documents ?? "",
    hpr: c?.hpr_id ?? "",
    dci: c?.dci_id ?? "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const year = Number(f.year);
  const save = () =>
    run(async () => {
      if (!f.council || !f.no.trim() || !(Number.isInteger(year) && year >= 1900 && year <= thisYear)) throw new Error("Choose your council and add your registration number and year.");
      await account.saveDentistProfile({ council: f.council, registration_no: f.no.trim(), registration_year: year });
      authChanged();
      if (!s.case) await verification.start();
      const update: CaseUpdate = {
        registration_type: f.type,
        registration_valid_until: f.until || null,
        hpr_id: f.hpr.trim() || null,
        dci_id: f.dci.trim() || null,
        name_differs: f.differs,
        name_on_documents: f.differs ? f.name.trim() || null : null,
      };
      apply(await verification.update(update));
    });
  const needRenewal = s.requirements.some((r) => r.key === "renewal_receipt");
  return (
    <Step n={1} title="Your council registration" done={done}>
      <p className="-mt-1 text-[13px] text-ink-3">Patients only see a &ldquo;Registration verified&rdquo; badge after FMD confirms this with your State Dental Council.</p>
      <Field label="State Dental Council">
        <Select
          value={f.council}
          disabled={!editable}
          onChange={(v) => set("council", v)}
          placeholder={councils.list.length ? "Choose the council you're registered with" : "Loading councils…"}
          options={councils.list.map((x) => ({ value: x.code, label: x.name }))}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        <Field label="Registration number">
          <input className={`${fieldCls} h-11`} value={f.no} disabled={!editable} onChange={(e) => set("no", e.target.value)} maxLength={50} autoComplete="off" placeholder="As printed on your certificate" />
        </Field>
        <Field label="Year of registration">
          <input className={`${fieldCls} h-11`} value={f.year} disabled={!editable} onChange={(e) => set("year", e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder={`e.g. ${thisYear - 5}`} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Registration type">
          <Select
            value={f.type}
            disabled={!editable}
            onChange={(v) => set("type", v as typeof f.type)}
            options={[
              { value: "permanent", label: "Permanent" },
              { value: "provisional", label: "Provisional", hint: "for interns" },
            ]}
          />
        </Field>
        <Field label="Valid until (if printed)" hint="Optional">
          <input className={`${fieldCls} h-11`} type="date" value={f.until} disabled={!editable} onChange={(e) => set("until", e.target.value)} />
        </Field>
      </div>
      <label className="flex w-fit cursor-pointer items-start gap-2.5 text-[14px] text-ink-2">
        <input type="checkbox" checked={f.differs} disabled={!editable} onChange={(e) => set("differs", e.target.checked)} className="mt-0.5 size-[18px] accent-[var(--accent)]" />
        The name on my certificates is different from {me.full_name}
      </label>
      {f.differs && (
        <Field label="Name exactly as on your certificates">
          <input className={`${fieldCls} h-11`} value={f.name} disabled={!editable} onChange={(e) => set("name", e.target.value)} maxLength={200} />
        </Field>
      )}
      <details className="group">
        <summary className="cursor-pointer text-[13.5px] font-medium text-[var(--accent)]">Add your HPR or DCI ID (optional)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="HPR ID">
            <input className={`${fieldCls} h-11`} value={f.hpr} disabled={!editable} onChange={(e) => set("hpr", e.target.value)} maxLength={30} />
          </Field>
          <Field label="DCI ID">
            <input className={`${fieldCls} h-11`} value={f.dci} disabled={!editable} onChange={(e) => set("dci", e.target.value)} maxLength={30} />
          </Field>
        </div>
      </details>
      {editable && (
        <Button variant="secondary" className="w-fit" disabled={busy} onClick={save}>
          {busy ? "Saving…" : c ? "Save registration" : "Save and continue"}
        </Button>
      )}
      {c && (
        <div className="grid gap-2">
          <Docs kind="registration_certificate" label="Registration certificate" s={s} editable={editable} run={run} busy={busy} apply={apply} />
          {c.name_differs && <Docs kind="name_change_proof" label="Proof of name change (gazette, marriage certificate or affidavit)" s={s} editable={editable} run={run} busy={busy} apply={apply} />}
          {needRenewal && <Docs kind="renewal_receipt" label="Registration renewal receipt" s={s} editable={editable} run={run} busy={busy} apply={apply} />}
        </div>
      )}
    </Step>
  );
}

/* ---------------- 2. degrees ---------------- */

function Degrees({ s, editable, done, run, busy, apply }: StepProps & { editable: boolean; done: boolean }) {
  const c = s.case;
  const [specialties, setSpecialties] = useState<Option[]>([]);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    referenceList("mds-specialties").then(setSpecialties, () => setSpecialties([]));
  }, []);
  const problems = s.requirements.filter((r) => r.key === "degree_years");
  return (
    <Step n={2} title="Your degrees" done={!!c && done}>
      {!c ? (
        <p className="-mt-1 text-[13px] text-ink-3">Save your registration first.</p>
      ) : (
        <>
          <p className="-mt-1 text-[13px] text-ink-3">Your BDS, and each MDS you want shown as a specialty. Each needs its degree certificate.</p>
          {problems.map((p) => (
            <Notice key={p.label} kind="info">
              {p.label}
            </Notice>
          ))}
          <ul className="grid gap-2">
            {c.qualifications.map((q) => (
              <Degree key={q.id} q={q} docs={c.documents.filter((d) => d.qualification_id === q.id)} editable={editable && !q.carried_over} s={s} run={run} busy={busy} apply={apply} />
            ))}
          </ul>
          {editable &&
            (adding ? (
              <AddDegree specialties={specialties} hasBds={c.qualifications.some((q) => q.degree === "BDS")} onClose={() => setAdding(false)} run={run} busy={busy} apply={(x) => (apply(x), setAdding(false))} />
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong text-[14px] font-medium text-ink-2 hover:border-[rgb(var(--accent-rgb)/0.6)] hover:text-ink"
              >
                <Plus className="size-4" strokeWidth={1.75} /> Add a degree
              </button>
            ))}
        </>
      )}
    </Step>
  );
}

function Degree({ q, docs, editable, s, run, busy, apply }: StepProps & { q: Qualification; docs: VDocument[]; editable: boolean }) {
  return (
    <li className="grid gap-2 rounded-xl border border-line bg-[var(--surface-elevated)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block text-[length:calc(15px*var(--ts))] font-semibold text-ink">
            {q.degree}
            {q.specialty_name ? ` in ${q.specialty_name}` : ""}
          </span>
          <span className="block text-[13px] text-ink-3">
            {q.university} · {q.year}
          </span>
        </span>
        {q.carried_over || q.verified ? <Tag tone="ok">Verified</Tag> : docs.length ? <Tag tone="muted">Certificate added</Tag> : <Tag tone="warn">Needs certificate</Tag>}
        {editable && (
          <IconButton label={`Remove ${q.degree}`} className="size-9" disabled={busy} onClick={() => run(async () => apply(await verification.removeQualification(q.id)))}>
            <Trash2 className="size-4" strokeWidth={1.5} />
          </IconButton>
        )}
      </div>
      {!q.carried_over && <Docs kind="degree_certificate" qualificationId={q.id} label={`${q.degree} certificate`} s={s} editable={editable} run={run} busy={busy} apply={apply} compact />}
    </li>
  );
}

function AddDegree({ specialties, hasBds, onClose, run, busy, apply }: { specialties: Option[]; hasBds: boolean; onClose: () => void } & Omit<StepProps, "s">) {
  const [f, setF] = useState({ degree: (hasBds ? "MDS" : "BDS") as "BDS" | "MDS", specialty: "", university: "", year: "" });
  const [hints, setHints] = useState<string[]>([]);
  const list = useId();
  const q = f.university.trim();
  useEffect(() => {
    if (q.length < 2) return;
    const t = setTimeout(() => colleges(q).then(setHints, () => undefined), 250);
    return () => clearTimeout(t);
  }, [q]);
  const save = () =>
    run(async () => {
      const year = Number(f.year);
      if (f.degree === "MDS" && !f.specialty) throw new Error("Choose the MDS specialty.");
      if (q.length < 2) throw new Error("Enter the name of your college, as on the certificate.");
      if (!(Number.isInteger(year) && year >= 1950 && year <= thisYear)) throw new Error("Enter the year you passed, as on the certificate.");
      apply(await verification.addQualification({ degree: f.degree, specialty: f.degree === "MDS" ? f.specialty : null, university: q, year }));
    });
  return (
    <div className="grid gap-3 rounded-xl border border-line-strong p-3">
      <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
        <Field label="Degree">
          <Select
            value={f.degree}
            onChange={(v) => setF({ ...f, degree: v as "BDS" | "MDS" })}
            options={[
              { value: "BDS", label: "BDS" },
              { value: "MDS", label: "MDS" },
            ]}
          />
        </Field>
        {f.degree === "MDS" ? (
          <Field label="Specialty">
            <Select value={f.specialty} onChange={(v) => setF({ ...f, specialty: v })} placeholder="Choose a specialty" options={specialties.map((x) => ({ value: x.code, label: x.name }))} />
          </Field>
        ) : (
          <span />
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <Field label="College">
          <input className={`${fieldCls} h-11`} list={list} value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })} maxLength={200} placeholder="As printed on the certificate" />
        </Field>
        <datalist id={list}>
          {hints.map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
        <Field label="Year passed">
          <input className={`${fieldCls} h-11`} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" placeholder={String(thisYear - 3)} />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={save}>
          {busy ? "Adding…" : "Add degree"}
        </Button>
        <Button size="sm" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/* ---------------- documents ---------------- */

function Docs({ kind, label, qualificationId, s, editable, run, busy, apply, compact = false }: StepProps & { kind: DocumentKind; label: string; qualificationId?: string; editable: boolean; compact?: boolean }) {
  const id = useId();
  const docs = (s.case?.documents ?? []).filter((d) => d.kind === kind && (qualificationId ? d.qualification_id === qualificationId : true));
  const pick = (file: File | undefined) => file && run(async () => apply(await verification.addDocument(kind, file, qualificationId)));
  return (
    <div className="grid gap-1.5">
      {!compact && <span className="text-[13.5px] font-medium text-ink-2">{label}</span>}
      {docs.map((d) => (
        <div key={d.id} className="flex items-center gap-2.5 rounded-lg bg-[var(--surface-glass)] px-3 py-2 text-[13.5px]">
          <FileText className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
          <a href={verification.documentUrl(d.id)} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-ink hover:underline">
            {d.filename}
          </a>
          <span className="shrink-0 text-ink-3">{kb(d.size_bytes)}</span>
          {editable && (
            <IconButton label={`Remove ${d.filename}`} className="size-8" disabled={busy} onClick={() => run(async () => apply(await verification.removeDocument(d.id)))}>
              <Trash2 className="size-3.5" strokeWidth={1.5} />
            </IconButton>
          )}
        </div>
      ))}
      {editable && (
        <>
          <label
            htmlFor={id}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong px-4 py-3 text-[14px] font-medium text-ink-2 hover:border-[rgb(var(--accent-rgb)/0.6)] hover:text-ink focus-within:outline-2 focus-within:outline-[var(--accent)]"
          >
            <Upload className="size-4 text-[var(--accent)]" strokeWidth={1.75} /> {docs.length ? "Add another page" : `Upload ${compact ? "certificate" : label.toLowerCase()}`}
          </label>
          <input id={id} type="file" accept={ACCEPT} className="sr-only" disabled={busy} onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
          {!compact && !docs.length && <span className="text-[12.5px] text-ink-3">PDF, JPG or PNG, up to 10 MB. Only FMD&apos;s verification team sees it.</span>}
        </>
      )}
    </div>
  );
}

/* ---------------- 3. identity ---------------- */

function Identity({ s, done, run, busy }: Omit<StepProps, "apply"> & { done: boolean }) {
  const last = s.case?.checks.at(-1);
  return (
    <Step n={3} title="Check your identity" done={!!s.case && done}>
      {!s.case ? (
        <p className="-mt-1 text-[13px] text-ink-3">Save your registration first.</p>
      ) : s.identity_manual ? (
        <p className="-mt-1 text-[14px] text-ink-2">FMD&apos;s team confirms your identity while reviewing your documents. Nothing to do here.</p>
      ) : done ? (
        <p className="flex items-center gap-2 text-[14px] text-ink-2">
          <ShieldCheck className="size-5 text-[var(--tone-ok)]" strokeWidth={1.75} /> Identity checked.
        </p>
      ) : (
        <>
          <p className="-mt-1 text-[14px] text-ink-2">A quick photo of your Aadhaar, PAN or passport and a selfie, on our verification partner&apos;s secure page. FMD keeps only the result, never the photos or the ID number.</p>
          {last && last.status !== "approved" && (
            <p className="flex items-center gap-2 text-[13.5px] text-ink-3">
              {last.status === "declined" ? <CircleAlert className="size-4 text-[var(--tone-bad)]" strokeWidth={1.9} /> : <Clock3 className="size-4" strokeWidth={1.9} />}
              {last.status === "declined" ? `The last check didn't pass. ${s.identity_attempts_left} ${s.identity_attempts_left === 1 ? "try" : "tries"} left.` : "Your last check is still being processed."}
            </p>
          )}
          {s.identity_test_mode && <Notice kind="info">Test mode: the check passes straight away and no ID is asked for.</Notice>}
          <Button
            className="w-fit"
            disabled={busy || s.identity_attempts_left === 0}
            onClick={() =>
              run(async () => {
                const { url } = await verification.identity();
                sessionStorage.setItem(RETURN, window.location.pathname + window.location.search);
                window.location.assign(url);
              })
            }
          >
            <Fingerprint className="size-4" strokeWidth={1.9} /> {last ? "Try again" : "Check my ID"} <ExternalLink className="size-3.5" strokeWidth={1.9} />
          </Button>
        </>
      )}
    </Step>
  );
}

/* ---------------- 4. review and submit ---------------- */

function Submit({ s, run, busy, apply }: StepProps) {
  const [consent, setConsent] = useState(false);
  const left = s.requirements.filter((r) => !r.done);
  return (
    <Step n={4} title="Review and send" done={false}>
      <ul className="grid gap-1.5">
        {s.requirements.map((r) => (
          <li key={r.key + r.label} className="flex items-center gap-2.5 text-[14px]">
            {r.done ? <Check className="size-4 shrink-0 text-[var(--tone-ok)]" strokeWidth={2.5} aria-label="Done" /> : <span aria-label="Still to do" className="size-4 shrink-0 rounded-full border-2 border-line-strong" />}
            <span className={r.done ? "text-ink-2" : "text-ink"}>{r.label}</span>
          </li>
        ))}
      </ul>
      <label className="flex cursor-pointer items-start gap-2.5 text-[14px] text-ink-2">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-[18px] accent-[var(--accent)]" />
        I agree that FMD may use these documents and checks to verify my registration and degrees, and that the details are true.
      </label>
      <button
        type="button"
        disabled={busy || !consent || !s.can_submit}
        onClick={() =>
          run(async () => {
            apply(await verification.submit());
            authChanged();
          })
        }
        className="h-12 rounded-xl bg-[color-mix(in_srgb,var(--accent)_78%,black)] text-[length:calc(15px*var(--ts))] font-semibold text-white hover:bg-[color-mix(in_srgb,var(--accent)_90%,black)] disabled:opacity-45"
      >
        {busy ? "Sending…" : "Send for verification"}
      </button>
      {left.length > 0 && <p className="text-center text-[13px] text-ink-3">{left.length === 1 ? "One thing" : `${left.length} things`} still to do before you can send it.</p>}
    </Step>
  );
}

function InReview({ s }: { s: VState }) {
  const c = s.case!;
  return (
    <div className="grid gap-2 rounded-xl border border-line bg-[var(--surface-elevated)] p-4 text-[14px] text-ink-2">
      <p>
        Sent {c.submitted_at ? new Date(c.submitted_at).toLocaleDateString("en-IN", { day: "numeric", month: "long" }) : ""}: {c.qualifications.length} {c.qualifications.length === 1 ? "degree" : "degrees"}, {c.documents.length}{" "}
        {c.documents.length === 1 ? "document" : "documents"}.
      </p>
      <p className="text-ink-3">You can&apos;t change it while it&apos;s being reviewed. If FMD needs anything else, it asks here and by email.</p>
    </div>
  );
}
