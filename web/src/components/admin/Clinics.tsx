"use client";

import { AlertTriangle, ArrowLeft, ChevronRight, Clock3, Search } from "lucide-react";
import Link from "@/components/Link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { clinicCases, type ClinicCase, type ClinicCaseDetail, type ClinicTab } from "@/lib/adminOps";
import { fmtPhone } from "@/lib/fmd";
import { eventLabel, when } from "./Queue";

const TABS: [ClinicTab, string, "to_review" | "needs_info" | "approved" | "rejected" | null][] = [
  ["submitted", "To review", "to_review"],
  ["needs_info", "Waiting on clinic", "needs_info"],
  ["approved", "Approved", "approved"],
  ["rejected", "Not approved", "rejected"],
  ["revoked", "Revoked", null],
];
const STATUS: Record<ClinicCase["status"], [string, Tone]> = {
  draft: ["Draft", "muted"],
  submitted: ["To review", "accent"],
  needs_info: ["Waiting on clinic", "warn"],
  approved: ["Approved", "ok"],
  rejected: ["Not approved", "bad"],
  revoked: ["Revoked", "bad"],
};
const REASON = { first: "First check", changed: "Details changed", resubmitted: "Sent again" } as const;
const h2 = "text-[length:calc(16px*var(--ts))] font-medium text-ink";
const seg = (on: boolean) => `rounded-xl px-3 py-2 text-[14px] ${on ? "bg-[var(--surface-elevated)] font-medium text-ink shadow-[inset_0_0_0_1px_var(--border-strong)]" : "text-ink-3 hover:text-ink"}`;

/** Clinics asking to be listed on FMD, oldest first. */
export function ClinicQueue() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = TABS.find(([t]) => t === params.get("tab"))?.[0] ?? "submitted";
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [rows, setRows] = useState<{ key: string; list: ClinicCase[] } | null>(null);
  const [err, setErr] = useState("");
  const key = `${tab}|${q}`;
  useEffect(() => {
    clinicCases.counts().then((c) => setCounts(c as Record<string, number>), () => undefined);
  }, []);
  useEffect(() => {
    clinicCases.list(tab, q || undefined).then((list) => setRows({ key, list }), (e: Error) => setErr(e.message));
  }, [tab, q, key]);
  const go = (t: ClinicTab, query = q) => router.replace(`/admin/clinics?${new URLSearchParams({ ...(t !== "submitted" && { tab: t }), ...(query && { q: query }) })}`, { scroll: false });

  return (
    <div className="grid grid-cols-1 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">Clinic verifications</h1>
          <p className="text-[14.5px] text-ink-3">Clinics asking to be listed on FMD, oldest first. Flags are things to weigh, never blocks.</p>
        </div>
        {!!counts?.overdue && <Tag tone="bad">{counts.overdue} overdue</Tag>}
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Queue" className="flex gap-1 overflow-x-auto rounded-full border border-line bg-[var(--surface-glass)] p-1 [scrollbar-width:none]">
          {TABS.map(([t, label, c]) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => go(t)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] transition-colors ${tab === t ? "bg-[var(--surface-elevated)] font-medium text-ink shadow-[inset_0_0_0_1px_var(--border-strong)]" : "text-ink-3 hover:text-ink"}`}
            >
              {label}
              {counts && c && <span className="ml-1.5 text-ink-3 [font-variant-numeric:tabular-nums]">{counts[c] ?? 0}</span>}
            </button>
          ))}
        </div>
        <form
          role="search"
          className="relative min-w-[220px] flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            go(tab, text.trim());
          }}
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
          <input className={`${fieldCls} h-10 pl-10`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Clinic name, city or phone" aria-label="Search this tab" />
        </form>
      </div>
      {err && <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p>}
      {!rows || rows.key !== key ? (
        <Panel className="h-[240px] motion-safe:animate-pulse" aria-busy />
      ) : rows.list.length === 0 ? (
        <Panel className="grid place-items-center p-10 text-center">
          <p className="text-[length:calc(16px*var(--ts))] font-medium text-ink">{q ? `Nothing matches “${q}” here` : tab === "submitted" ? "Nothing to review" : "Nothing here yet"}</p>
          <p className="text-[14px] text-ink-3">New clinic submissions show up here, oldest first.</p>
        </Panel>
      ) : (
        <Panel as="section" className="divide-y divide-[var(--border)] p-0">
          {rows.list.map((c) => (
            <Link key={c.id} href={`/admin/clinics/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors hover:bg-[var(--surface-glass)] sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{c.clinic_name}</span>
                  {c.reason !== "first" && <Tag tone="accent">{REASON[c.reason]}</Tag>}
                  {c.overdue && (
                    <Tag tone="bad">
                      <Clock3 className="size-3" strokeWidth={2} /> Overdue
                    </Tag>
                  )}
                </span>
                <span className="block text-[13.5px] text-ink-3">{c.city}</span>
                {c.flags.length > 0 && (
                  <span className="mt-1 flex items-start gap-1.5 text-[13px] text-[var(--tone-warn)]">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} /> {c.flags.length === 1 ? c.flags[0] : `${c.flags.length} things to check: ${c.flags[0]}…`}
                  </span>
                )}
              </span>
              <span className="text-right text-[13px] text-ink-3">
                {tab === "submitted" || tab === "needs_info" ? `Sent ${when(c.submitted_at)}` : `Decided ${when(c.decided_at ?? null)}`}
                {c.reviewer_name && <span className="block">by {c.reviewer_name}</span>}
              </span>
              <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden />
            </Link>
          ))}
        </Panel>
      )}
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
            <dd className="text-ink">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

/** One clinic's case: what they sent, who sent it, what looks off, and the decision. */
export function ClinicCase() {
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<ClinicCaseDetail | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    clinicCases.get(id).then(setC, (e: Error) => setErr(e.message));
  }, [id]);
  if (!c) return err ? <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p> : <Panel className="h-[420px] motion-safe:animate-pulse" aria-busy />;
  const k = c.clinic;
  const [label, tone] = STATUS[c.status];
  const address = [k.address_line1, k.address_line2, k.landmark, k.locality, k.city, k.state_name, k.postal_code].filter(Boolean).join(", ");
  return (
    <div className="grid grid-cols-1 gap-5">
      <Link href="/admin/clinics" className="inline-flex w-fit items-center gap-1.5 text-[14px] text-ink-3 hover:text-ink">
        <ArrowLeft className="size-4" strokeWidth={1.75} /> Clinic verifications
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">{k.name}</h1>
        <Tag tone={tone}>{label}</Tag>
        {c.reason !== "first" && <Tag tone="accent">{REASON[c.reason]}</Tag>}
      </header>
      {((c.flags?.length ?? 0) > 0 || (c.duplicates?.length ?? 0) > 0 || (c.changed_since_submit?.length ?? 0) > 0) && (
        <Panel as="section" className="grid gap-2 border-[color-mix(in_srgb,var(--tone-warn)_45%,transparent)] p-4">
          <h2 className="flex items-center gap-2 text-[length:calc(15px*var(--ts))] font-medium text-[var(--tone-warn)]">
            <AlertTriangle className="size-4" strokeWidth={2} /> Things to weigh
          </h2>
          <ul className="grid gap-1 text-[14px] text-ink-2">
            {c.flags?.map((f) => <li key={f}>{f}</li>)}
            {c.changed_since_submit && c.changed_since_submit.length > 0 && <li>Changed since they sent it: {c.changed_since_submit.join(", ")}</li>}
            {c.duplicates?.map((d) => (
              <li key={d.clinic_id}>
                Possible duplicate: {d.name}, {d.city} ({fmtPhone(d.phone)}, {d.listing_status}). {d.why}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <Panel as="section" className="grid gap-3 p-5">
            <h2 className={h2}>The clinic</h2>
            <Facts
              rows={[
                ["Type", k.clinic_type_label],
                ["Address", address],
                ["Phone", fmtPhone(k.phone)],
                ["Email", k.email],
                ["Registration no.", c.registration_no],
                ["GSTIN", k.gstin],
                ["Chairs", k.chairs],
                ["Their note", c.note],
              ]}
            />
          </Panel>
          {c.submitted_by && (
            <Panel as="section" className="grid gap-3 p-5">
              <h2 className={h2}>The owner</h2>
              <Facts
                rows={[
                  ["Name", c.submitted_by.full_name],
                  ["Phone", fmtPhone(c.submitted_by.phone)],
                  ["Email", c.submitted_by.email ? `${c.submitted_by.email}${c.submitted_by.email_verified ? " (verified)" : " (not verified)"}` : null],
                  [
                    "Dentist check",
                    c.submitted_by.dentist_case_id ? (
                      <Link key="d" href={`/admin/cases/${c.submitted_by.dentist_case_id}`} className="font-medium text-[var(--accent)] hover:underline">
                        {c.submitted_by.is_verified_dentist ? "Verified: open their case" : "Not decided yet: open it first"}
                      </Link>
                    ) : c.submitted_by.is_verified_dentist ? (
                      "Verified dentist on FMD"
                    ) : (
                      "Not a verified dentist"
                    ),
                  ],
                  ["Identity check", c.submitted_by.identity_check ? `${c.submitted_by.identity_check.provider}, ${when(c.submitted_by.identity_check.created_at)}` : "None"],
                ]}
              />
            </Panel>
          )}
          <Panel as="section" className="grid gap-3 p-5">
            <h2 className={h2}>Documents and photos</h2>
            {c.documents.length === 0 && !c.photos?.length ? (
              <p className="text-[14px] text-ink-3">Nothing uploaded.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {c.documents.map((d) => (
                  <a key={d.id} href={clinicCases.documentUrl(c.id, d.id)} target="_blank" rel="noreferrer" className="grid w-[160px] gap-1.5 rounded-xl border border-line p-2 hover:border-line-strong">
                    {d.content_type.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a private document behind the admin session
                      <img src={clinicCases.documentUrl(c.id, d.id, true)} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />
                    ) : (
                      <span className="grid aspect-[4/3] place-items-center rounded-lg bg-[var(--surface-glass)] text-[12px] uppercase text-ink-3">{d.content_type.split("/").pop()}</span>
                    )}
                    <span className="truncate text-[13px] text-ink">{d.kind_label}</span>
                    {d.challenge_code && <span className="text-[12px] text-ink-3">Code shown: {d.challenge_code}</span>}
                  </a>
                ))}
                {c.photos?.map((p) => (
                  <a key={p.id} href={clinicCases.photoUrl(c.id, p.id)} target="_blank" rel="noreferrer" className="grid w-[160px] gap-1.5 rounded-xl border border-line p-2 hover:border-line-strong">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a private photo behind the admin session */}
                    <img src={clinicCases.photoUrl(c.id, p.id)} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />
                    <span className="truncate text-[13px] text-ink">{p.kind_label} photo</span>
                  </a>
                ))}
              </div>
            )}
          </Panel>
          {c.history && c.history.length > 0 && (
            <Panel as="section" className="grid gap-3 p-5">
              <h2 className={h2}>History</h2>
              <ol className="grid gap-2">
                {c.history.map((x, i) => (
                  <li key={i} className="grid grid-cols-[130px_1fr] gap-3 text-[13.5px]">
                    <span className="text-ink-3">{when(x.at)}</span>
                    <span className="text-ink">
                      {eventLabel(x.event)}
                      {x.by ? ` · ${x.by}` : ""}
                      {x.note ? <span className="block text-ink-3">{x.note}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
        </div>
        <div className="grid gap-5 xl:sticky xl:top-24">
          {c.status === "submitted" && <Decision c={c} onDone={setC} />}
          {c.decision_note && c.status !== "submitted" && (
            <Panel as="section" className="grid gap-2 p-5">
              <h2 className={h2}>Decision</h2>
              <p className="text-[14px] text-ink-2">
                {c.reason_label ? `${c.reason_label}. ` : ""}
                {c.decision_note}
              </p>
              <p className="text-[13px] text-ink-3">
                {when(c.decided_at)}
                {c.reviewer_name ? ` · ${c.reviewer_name}` : ""}
              </p>
            </Panel>
          )}
          {c.can_revoke && <Revoke c={c} onDone={setC} />}
        </div>
      </div>
    </div>
  );
}

const CHECKS: [keyof Omit<import("@/lib/api/schema").components["schemas"]["ClinicChecklist"], "evidence_note">, string, boolean][] = [
  ["registration_confirmed", "The registration matches the state's records", true],
  ["address_confirmed", "The address is real and matches the documents", true],
  ["signboard_confirmed", "The signboard photo shows this clinic's name", true],
  ["names_match", "Names match across documents and the listing", true],
  ["holder_called", "I called the registration holder", false],
  ["video_confirmed", "The walk-through video matches", false],
];

function Decision({ c, onDone }: { c: ClinicCaseDetail; onDone: (c: ClinicCaseDetail) => void }) {
  const [kind, setKind] = useState<"approve" | "needs_info" | "reject">("approve");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [evidence, setEvidence] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [reasons, setReasons] = useState<{ code: string; label: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    clinicCases.reasons().then(setReasons, () => undefined);
  }, []);
  const required = CHECKS.filter(([, , req]) => req).every(([k]) => checks[k]);
  const submit = async () => {
    setErr("");
    if (kind === "approve" && !required) return setErr("Tick the four required checks to approve.");
    if (kind === "needs_info" && note.trim().length < 5) return setErr("Tell the clinic exactly what to fix.");
    if (kind === "reject" && !reason) return setErr("Choose a rejection reason.");
    setBusy(true);
    try {
      onDone(
        await clinicCases.decide(c.id, {
          decision: kind,
          reason_code: kind === "reject" ? reason : null,
          note: note.trim() || null,
          checklist:
            kind === "approve"
              ? {
                  // the four required checks are ticked (checked above), so they're sent as true
                  registration_confirmed: true,
                  address_confirmed: true,
                  signboard_confirmed: true,
                  names_match: true,
                  holder_called: !!checks.holder_called,
                  video_confirmed: !!checks.video_confirmed,
                  evidence_note: evidence.trim() || null,
                }
              : null,
        }),
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel as="section" className="grid gap-4 p-5">
      <h2 className={h2}>Decision</h2>
      <div role="tablist" aria-label="Decision" className="grid grid-cols-3 gap-1 rounded-2xl border border-line bg-[var(--surface-glass)] p-1">
        {(
          [
            ["approve", "Approve"],
            ["needs_info", "Ask for more"],
            ["reject", "Don't approve"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={seg(kind === k)}>
            {l}
          </button>
        ))}
      </div>
      {kind === "approve" && (
        <div className="grid gap-2.5">
          {CHECKS.map(([k, l, req]) => (
            <label key={k} className="flex items-start gap-2.5 text-[14px] text-ink">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={!!checks[k]} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} />
              <span>
                {l}
                {!req && <span className="text-ink-3"> (if done)</span>}
              </span>
            </label>
          ))}
          <Field label="What you checked (optional)">
            <input className={fieldCls} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="e.g. KPME register entry 2024/118 matches" />
          </Field>
        </div>
      )}
      {kind === "reject" && (
        <Field label="Reason">
          <select className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Choose</option>
            {reasons.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={kind === "needs_info" ? "What the clinic must fix" : "Note to the clinic (optional)"}>
        <textarea className={`${fieldCls} h-24 py-2.5`} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {err && <p role="alert" className="text-[14px] text-[var(--tone-bad)]">{err}</p>}
      <Button onClick={submit} disabled={busy}>
        {busy ? "Saving…" : kind === "approve" ? "Approve and list the clinic" : kind === "needs_info" ? "Send back to the clinic" : "Don't approve"}
      </Button>
    </Panel>
  );
}

function Revoke({ c, onDone }: { c: ClinicCaseDetail; onDone: (c: ClinicCaseDetail) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [reasons, setReasons] = useState<{ code: string; label: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (open) clinicCases.reasons().then(setReasons, () => undefined);
  }, [open]);
  return (
    <Panel as="section" className="grid gap-3 p-5">
      <h2 className={h2}>Take the clinic off FMD</h2>
      {!open ? (
        <>
          <p className="text-[14px] text-ink-3">Removes the listing and its verified badge. The owner sees the reason.</p>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Revoke
          </Button>
        </>
      ) : (
        <>
          <Field label="Reason">
            <select className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose</option>
              {reasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Message to the owner" hint="At least 10 characters">
            <textarea className={`${fieldCls} h-24 py-2.5`} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {err && <p role="alert" className="text-[14px] text-[var(--tone-bad)]">{err}</p>}
          <Button
            disabled={busy}
            onClick={async () => {
              if (!reason || note.trim().length < 10) return setErr("Choose a reason and write at least 10 characters.");
              setBusy(true);
              try {
                onDone(await clinicCases.revoke(c.id, { reason_code: reason, note: note.trim() }));
              } catch (e) {
                setErr((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Revoke verification
          </Button>
        </>
      )}
    </Panel>
  );
}
