"use client";

import { AlertTriangle, ArrowLeft, ExternalLink, FileText } from "lucide-react";
import Link from "@/components/Link";
import { useParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { admin, type CaseDetail, type CaseStatus, type Checklist, type Decision, type Evidence } from "@/lib/adminApi";
import { eventLabel, when } from "./Queue";

export const STATUS: Record<CaseStatus, [string, Tone]> = {
  draft: ["Draft", "muted"],
  submitted: ["To review", "accent"],
  in_review: ["In review", "accent"],
  needs_info: ["Waiting on dentist", "warn"],
  approved: ["Approved", "ok"],
  rejected: ["Not approved", "bad"],
};
const EVIDENCE: [Evidence, string][] = [
  ["register_site", "The council's online register"],
  ["certificate_qr", "The certificate's QR code"],
  ["good_standing_letter", "A good-standing letter from the council"],
  ["council_call", "A phone call to the council"],
];
const pct = (n: number | null) => (n === null ? "–" : `${Math.round(n)}%`);
const h2 = "text-[length:calc(16px*var(--ts))] font-medium text-ink";

/** One verification case: everything to check, the documents, the identity result, its history, and the decision. */
export function Case() {
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<CaseDetail | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    admin.case(id).then(setC, (e: Error) => setErr(e.message));
  }, [id]);
  if (err) return <Notice kind="error">{err}</Notice>;
  if (!c) return <div className="h-[420px] animate-pulse rounded-3xl border border-line bg-[var(--surface)]" aria-busy />;
  const [label, tone] = STATUS[c.status];
  const open = c.status === "submitted" || c.status === "in_review";
  const docs = (kind: string, qualId?: string) => c.documents.filter((d) => d.kind === kind && (qualId ? d.qualification_id === qualId : true));

  return (
    <div className="grid grid-cols-1 gap-5">
      <Link href="/admin" className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-[var(--accent)] hover:underline">
        <ArrowLeft className="size-4" strokeWidth={1.9} /> Verifications
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2.5 text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">
            {c.dentist_name} <Tag tone={tone}>{label}</Tag>
            {c.resubmitted && <Tag tone="accent">Sent again</Tag>}
          </h1>
          <p className="text-[14.5px] text-ink-3">
            {[c.dentist_public_id, c.dentist_phone, c.dentist_email && `${c.dentist_email}${c.dentist_email_verified ? "" : " (not confirmed)"}`, c.dentist_since && `on FMD since ${new Date(c.dentist_since).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {c.dentist_id && (
          <Link href={`/admin/dentists/${c.dentist_id}`} className="text-[14px] font-medium text-[var(--accent)] hover:underline">
            Dentist&apos;s profile
          </Link>
        )}
      </header>

      {c.flags.length > 0 && (
        <Panel as="section" className="grid gap-2 border-[color-mix(in_srgb,var(--tone-warn)_45%,transparent)] p-4">
          <h2 className="flex items-center gap-2 text-[length:calc(15px*var(--ts))] font-medium text-[var(--tone-warn)]">
            <AlertTriangle className="size-4" strokeWidth={2} /> To weigh before deciding
          </h2>
          <ul className="grid list-disc gap-1 pl-6 text-[14px] text-ink-2">
            {c.flags.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </Panel>
      )}
      {c.previous_request && <Notice kind="info">Last time FMD asked: {c.previous_request}</Notice>}
      {c.decision_note && !open && (
        <Notice kind="info">
          {c.reason_label ? `${c.reason_label}. ` : ""}
          {c.decision_note}
          {c.reviewer_name ? ` (${c.reviewer_name})` : ""}
        </Notice>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <Panel as="section" className="grid gap-3 p-5">
            <h2 className={h2}>Registration</h2>
            <Facts
              rows={[
                ["Council", c.council_name],
                ["Registration number", c.registration_no],
                ["Year", c.registration_year ?? null],
                ["Type", c.registration_type === "provisional" ? "Provisional" : "Permanent"],
                ["Valid until", c.registration_valid_until],
                ["Name on certificates", c.name_differs ? c.name_on_documents : "Same as the account"],
                ["HPR ID", c.hpr_id],
                ["DCI ID", c.dci_id],
              ]}
            />
            <DocList c={c} items={[...docs("registration_certificate"), ...docs("name_change_proof"), ...docs("renewal_receipt")]} />
          </Panel>

          <Panel as="section" className="grid gap-3 p-5">
            <h2 className={h2}>Degrees</h2>
            <ul className="grid gap-3">
              {c.qualifications.map((q) => (
                <li key={q.id} className="grid gap-2 rounded-2xl border border-line p-3">
                  <p className="flex flex-wrap items-center gap-2 text-[length:calc(15px*var(--ts))] font-medium text-ink">
                    {q.degree}
                    {q.specialty_name ? ` in ${q.specialty_name}` : ""}
                    {q.carried_over && <Tag tone="ok">Verified before</Tag>}
                  </p>
                  <p className="text-[13.5px] text-ink-3">
                    {q.university} · {q.year}
                  </p>
                  <DocList c={c} items={docs("degree_certificate", q.id)} />
                </li>
              ))}
            </ul>
          </Panel>

          <Panel as="section" className="grid gap-3 p-5">
            <h2 className={h2}>Identity check</h2>
            {c.staff_checks.length === 0 ? (
              <p className="text-[14px] text-ink-3">No automatic check: confirm the dentist&apos;s identity from the documents.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[13.5px]">
                  <thead className="text-ink-3">
                    <tr>
                      {["When", "Result", "Liveness", "Face match", "ID", "Name on ID", "Name match"].map((h) => (
                        <th key={h} className="pb-2 pr-3 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-ink-2 [font-variant-numeric:tabular-nums]">
                    {c.staff_checks.map((k) => (
                      <tr key={k.created_at} className="border-t border-line">
                        <td className="py-2 pr-3">{when(k.created_at)}</td>
                        <td className="py-2 pr-3">
                          <Tag tone={k.status === "approved" ? "ok" : k.status === "declined" ? "bad" : "muted"}>{k.status}</Tag>
                        </td>
                        <td className="py-2 pr-3">{pct(k.liveness_score)}</td>
                        <td className="py-2 pr-3">{pct(k.face_match_score)}</td>
                        <td className="py-2 pr-3">{k.document_type ?? "–"}</td>
                        <td className="py-2 pr-3">{k.name_on_id ?? "–"}</td>
                        <td className="py-2 pr-3">{pct(k.name_match)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel as="section" className="grid gap-3 p-5">
            <h2 className={h2}>History</h2>
            <ol className="grid gap-2.5">
              {c.history.map((x, i) => (
                <li key={i} className="grid grid-cols-[130px_1fr] gap-3 text-[13.5px]">
                  <span className="text-ink-3">{when(x.at)}</span>
                  <span className="text-ink-2">
                    <b className="font-medium text-ink">{eventLabel(x.event)}</b>
                    {x.by ? ` · ${x.by}` : ""}
                    {x.note && <span className="block text-ink-3">{x.note}</span>}
                  </span>
                </li>
              ))}
            </ol>
            {c.clinic_cases.length > 0 && (
              <p className="text-[14px] text-ink-2">
                Registering a clinic too, waiting for this decision:{" "}
                {c.clinic_cases.map((k, i) => (
                  <span key={k.id}>
                    {i > 0 && ", "}
                    <Link href={`/admin/clinics/${k.id}`} className="font-medium text-[var(--accent)] hover:underline">
                      {k.clinic_name}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            {c.other_cases.length > 0 && (
              <p className="text-[13.5px] text-ink-3">
                Other cases:{" "}
                {c.other_cases.map((o, i) => (
                  <span key={o.id}>
                    {i > 0 && ", "}
                    <Link href={`/admin/cases/${o.id}`} className="text-[var(--accent)] hover:underline">
                      {STATUS[o.status][0]} {when(o.decided_at ?? o.submitted_at)}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </Panel>
        </div>

        <div className="grid gap-5 xl:sticky xl:top-[88px]">
          {open && <DecisionPanel c={c} onDone={setC} />}
          {c.can_revoke && <Revoke c={c} onDone={setC} />}
          {c.can_reopen && <Reopen c={c} onDone={setC} />}
        </div>
      </div>
    </div>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
      {rows
        .filter(([, v]) => v !== null && v !== undefined && v !== "")
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-3">{k}</dt>
            <dd className="mb-1.5 text-ink sm:mb-0">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

/** documents: images show a small preview (recorded as a preview view); opening one is recorded too */
function DocList({ c, items }: { c: CaseDetail; items: CaseDetail["documents"] }) {
  if (!items.length) return <p className="text-[13.5px] text-[var(--tone-warn)]">No document</p>;
  return (
    <ul className="flex flex-wrap gap-3">
      {items.map((d) => (
        <li key={d.id}>
          <a href={admin.documentUrl(c.id, d.id)} target="_blank" rel="noreferrer" className="group grid w-[160px] gap-1.5 rounded-xl border border-line p-2 hover:border-line-strong">
            {d.content_type.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element -- a private document behind the admin session; never cached by the optimizer
              <img src={admin.documentUrl(c.id, d.id, true)} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />
            ) : (
              <span className="grid aspect-[4/3] place-items-center rounded-lg bg-[var(--surface-glass)]">
                <FileText className="size-8 text-ink-3" strokeWidth={1.5} />
              </span>
            )}
            <span className="flex items-center gap-1 truncate text-[12.5px] text-ink-2 group-hover:text-ink">
              <span className="truncate">{d.filename}</span> <ExternalLink className="size-3 shrink-0" strokeWidth={1.9} />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- deciding ---------------- */

type Kind = "approve" | "needs_info" | "reject";

function DecisionPanel({ c, onDone }: { c: CaseDetail; onDone: (c: CaseDetail) => void }) {
  const [kind, setKind] = useState<Kind>("approve");
  const [reasons, setReasons] = useState<{ code: string; label: string }[]>([]);
  const [confirm, setConfirm] = useState<{ d: Decision; summary: [string, string][] } | null>(null);
  const { busy, err, setErr, run } = useRun();
  const mds = c.qualifications.filter((q) => q.degree === "MDS" && !q.carried_over);
  const [a, setA] = useState({ registration: false, evidence: "" as Evidence | "", evidenceNote: "", identity: false, bds: false, specialties: [] as string[], validUntil: c.registration_valid_until ?? "", note: "" });
  // fixes to what the dentist typed, to match the certificate (QualificationCorrection): only changed fields are sent
  const [fix, setFix] = useState<Record<string, { university: string; year: string }>>({});
  const editable = c.qualifications.filter((q) => !q.carried_over);
  const corrections = editable
    .map((q) => {
      const x = fix[q.id];
      if (!x) return null;
      const university = x.university.trim() && x.university.trim() !== q.university ? x.university.trim() : null;
      const year = x.year && Number(x.year) !== q.year ? Number(x.year) : null;
      return university || year ? { qualification_id: q.id, ...(university ? { university } : {}), ...(year ? { year } : {}), label: `${q.degree}: ${[university, year].filter(Boolean).join(", ")}` } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const [info, setInfo] = useState({ note: "", reason: "" });
  const [rej, setRej] = useState({ reason: "", note: "" });
  useEffect(() => {
    admin.reasons().then(setReasons, () => undefined);
  }, []);

  const review = () => {
    setErr(null);
    if (kind === "approve") {
      if (!a.registration || !a.identity || !a.evidence) return setErr("Confirm the registration and the identity, and say how you confirmed the registration.");
      if (a.evidence === "council_call" && !a.evidenceNote.trim()) return setErr("Record who you spoke to at the council and when.");
      const checklist: Checklist = {
        registration_confirmed: true,
        evidence: a.evidence,
        evidence_note: a.evidenceNote.trim() || null,
        identity_confirmed: true,
        bds_confirmed: a.bds,
        verified_specialties: a.specialties,
        registration_valid_until: a.validUntil || null,
      };
      if (corrections.some((x) => "year" in x && !(Number.isInteger(x.year) && x.year! >= 1950 && x.year! <= new Date().getFullYear()))) return setErr("A corrected year must be a year of passing, not in the future.");
      return setConfirm({
        d: { decision: "approve", checklist, note: a.note.trim() || null, corrections: corrections.map((x) => ({ qualification_id: x.qualification_id, university: "university" in x ? x.university : undefined, year: "year" in x ? x.year : undefined })) },
        summary: [
          ...(corrections.length ? ([["Corrections", corrections.map((x) => x.label).join("; ")]] as [string, string][]) : []),
          ["Decision", "Approve: the dentist gets the badge and is listed"],
          ["Registration", EVIDENCE.find(([k]) => k === a.evidence)![1] + (a.evidenceNote ? ` (${a.evidenceNote.trim()})` : "")],
          ["BDS", a.bds ? "Verified" : "Not verified"],
          ["Specialties", a.specialties.length ? mds.filter((q) => a.specialties.includes(q.id)).map((q) => q.specialty_name ?? "MDS").join(", ") : "None"],
        ],
      });
    }
    if (kind === "needs_info") {
      if (info.note.trim().length < 5) return setErr("Tell the dentist what you need from them.");
      return setConfirm({ d: { decision: "needs_info", note: info.note.trim(), reason_code: info.reason || null }, summary: [["Decision", "Ask for more information"], ["Message to the dentist", info.note.trim()]] });
    }
    if (!rej.reason) return setErr("Choose why it can't be approved.");
    setConfirm({
      d: { decision: "reject", reason_code: rej.reason, note: rej.note.trim() || null },
      summary: [["Decision", "Not approved"], ["Reason", reasons.find((r) => r.code === rej.reason)?.label ?? rej.reason], ...(rej.note.trim() ? ([["Message", rej.note.trim()]] as [string, string][]) : [])],
    });
  };

  if (confirm)
    return (
      <Panel as="section" className="grid gap-4 p-5">
        <h2 className={h2}>Check before you confirm</h2>
        <Facts rows={confirm.summary} />
        <p className="text-[13.5px] text-ink-3">The dentist is told by email{c.dentist_email ? "" : " (none on the account: SMS if set up)"}. You can put a decision right later with Revoke or Reopen.</p>
        {err && <Notice kind="error">{err}</Notice>}
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => run(async () => onDone(await admin.decide(c.id, confirm.d)))}>
            {busy ? "Saving…" : "Confirm"}
          </Button>
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Back
          </Button>
        </div>
      </Panel>
    );

  return (
    <Panel as="section" className="grid gap-4 p-5">
      <h2 className={h2}>Decision</h2>
      <div role="tablist" aria-label="Decision" className="grid grid-cols-3 gap-1 rounded-2xl border border-line bg-[var(--surface-glass)] p-1">
        {(
          [
            ["approve", "Approve"],
            ["needs_info", "Ask for more"],
            ["reject", "Don't approve"],
          ] as [Kind, string][]
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`rounded-xl py-2 text-[13.5px] ${kind === k ? "bg-[var(--surface-elevated)] font-medium text-ink" : "text-ink-3 hover:text-ink"}`}>
            {l}
          </button>
        ))}
      </div>
      {err && <Notice kind="error">{err}</Notice>}

      {kind === "approve" && (
        <div className="grid gap-3 text-[14px] text-ink-2">
          <Check on={a.registration} set={(v) => setA({ ...a, registration: v })}>
            I confirmed the registration with {c.council_name}
          </Check>
          <Field label="How you confirmed it">
            <select className={fieldCls} value={a.evidence} onChange={(e) => setA({ ...a, evidence: e.target.value as Evidence })}>
              <option value="" disabled>
                Choose
              </option>
              {EVIDENCE.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          {a.evidence === "council_call" && (
            <Field label="Who you spoke to, and when">
              <input className={fieldCls} value={a.evidenceNote} onChange={(e) => setA({ ...a, evidenceNote: e.target.value })} maxLength={500} />
            </Field>
          )}
          <Field label="Registration valid until" hint="Optional">
            <input className={fieldCls} type="date" value={a.validUntil} onChange={(e) => setA({ ...a, validUntil: e.target.value })} />
          </Field>
          <Check on={a.identity} set={(v) => setA({ ...a, identity: v })}>
            I&apos;m satisfied the documents and identity check belong to this dentist
          </Check>
          <Check on={a.bds} set={(v) => setA({ ...a, bds: v })}>
            The BDS certificate checks out
          </Check>
          {mds.map((q) => (
            <Check key={q.id} on={a.specialties.includes(q.id)} set={(v) => setA({ ...a, specialties: v ? [...a.specialties, q.id] : a.specialties.filter((x) => x !== q.id) })}>
              Verify MDS in {q.specialty_name ?? "this specialty"}
            </Check>
          ))}
          {editable.length > 0 && (
            <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-[13.5px] font-medium text-[var(--accent)]">Correct a degree&apos;s college or year (optional)</summary>
              <p className="mt-2 text-[13px] text-ink-3">When the certificate shows it differently from what the dentist typed. Saved with the approval.</p>
              <div className="mt-3 grid gap-3">
                {editable.map((q) => {
                  const x = fix[q.id] ?? { university: q.university, year: String(q.year) };
                  const put = (patch: Partial<typeof x>) => setFix({ ...fix, [q.id]: { ...x, ...patch } });
                  return (
                    <div key={q.id} className="grid gap-2 sm:grid-cols-[1fr_96px]">
                      <Field label={`${q.degree}${q.specialty_name ? ` in ${q.specialty_name}` : ""}: college`}>
                        <input className={fieldCls} value={x.university} onChange={(e) => put({ university: e.target.value })} maxLength={200} />
                      </Field>
                      <Field label="Year">
                        <input className={fieldCls} value={x.year} onChange={(e) => put({ year: e.target.value.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" />
                      </Field>
                    </div>
                  );
                })}
              </div>
            </details>
          )}
          <Field label="Note for the record" hint="Optional">
            <textarea className={`${fieldCls} h-20 resize-none py-2.5`} value={a.note} onChange={(e) => setA({ ...a, note: e.target.value })} maxLength={1000} />
          </Field>
        </div>
      )}
      {kind === "needs_info" && (
        <div className="grid gap-3">
          <Field label="What the dentist should send">
            <textarea className={`${fieldCls} h-28 resize-none py-2.5`} value={info.note} onChange={(e) => setInfo({ ...info, note: e.target.value })} maxLength={1000} placeholder="e.g. The registration certificate is cut off at the bottom. Upload the whole page." />
          </Field>
          <p className="text-[13px] text-ink-3">Only their case reopens; they see this message and an email.</p>
        </div>
      )}
      {kind === "reject" && (
        <div className="grid gap-3">
          <Field label="Reason">
            <select className={fieldCls} value={rej.reason} onChange={(e) => setRej({ ...rej, reason: e.target.value })}>
              <option value="" disabled>
                Choose a reason
              </option>
              {reasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Message to the dentist" hint="Optional">
            <textarea className={`${fieldCls} h-24 resize-none py-2.5`} value={rej.note} onChange={(e) => setRej({ ...rej, note: e.target.value })} maxLength={1000} />
          </Field>
        </div>
      )}
      <Button onClick={review}>Review decision</Button>
    </Panel>
  );
}

function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-[var(--accent)]" />
      <span>{children}</span>
    </label>
  );
}

function Revoke({ c, onDone }: { c: CaseDetail; onDone: (c: CaseDetail) => void }) {
  const [reasons, setReasons] = useState<{ code: string; label: string }[]>([]);
  const [f, setF] = useState({ reason: "", note: "", sure: false });
  const { busy, err, run } = useRun();
  useEffect(() => {
    admin.reasons().then(setReasons, () => undefined);
  }, []);
  return (
    <Panel as="section" className="grid gap-3 p-5">
      <h2 className={h2}>Revoke verification</h2>
      <p className="text-[13.5px] text-ink-3">Takes the badge, degrees and specialties off the profile. The dentist is told why.</p>
      {err && <Notice kind="error">{err}</Notice>}
      <Field label="Reason">
        <select className={fieldCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>
          <option value="" disabled>
            Choose a reason
          </option>
          {reasons.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Message to the dentist" hint="At least 10 characters">
        <textarea className={`${fieldCls} h-20 resize-none py-2.5`} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} />
      </Field>
      <Check on={f.sure} set={(sure) => setF({ ...f, sure })}>
        I&apos;m sure: remove {c.dentist_name}&apos;s verification
      </Check>
      <Button variant="secondary" disabled={busy || !f.reason || f.note.trim().length < 10 || !f.sure} onClick={() => run(async () => onDone(await admin.revoke(c.id, f.reason, f.note.trim())))}>
        {busy ? "Revoking…" : "Revoke"}
      </Button>
    </Panel>
  );
}

function Reopen({ c, onDone }: { c: CaseDetail; onDone: (c: CaseDetail) => void }) {
  const [note, setNote] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Panel as="section" className="grid gap-3 p-5">
      <h2 className={h2}>Reopen</h2>
      <p className="text-[13.5px] text-ink-3">Undo this rejection: the case goes back in the queue, undecided.</p>
      {err && <Notice kind="error">{err}</Notice>}
      <Field label="Why" hint="At least 5 characters">
        <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Field>
      <Button variant="secondary" disabled={busy || note.trim().length < 5} onClick={() => run(async () => onDone(await admin.reopen(c.id, note.trim())))}>
        {busy ? "Reopening…" : "Reopen case"}
      </Button>
    </Panel>
  );
}
