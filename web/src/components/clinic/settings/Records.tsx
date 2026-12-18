"use client";

import { Download, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "@/components/Link";
import { Fragment, useEffect, useState } from "react";
import { Button, Empty, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, h3, row, sub, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { records, type AuditEntry, type AuditQuery, type DataRequest } from "@/lib/api/records";
import { shortDate } from "@/lib/api/patients";

const selectCls = "h-10 rounded-full border border-line bg-[var(--surface-glass)] px-3.5 text-[14px] text-ink outline-none [color-scheme:dark] hover:border-line-strong";
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** Who did what and when (GET /audit), with a check that no entry was changed or removed (GET /audit/verify). */
export function ActivityLog({ clinicId, base }: { clinicId: string; base: string }) {
  const filters = useLoad(() => records.auditFilters(clinicId));
  const check = useLoad(() => records.auditVerify(clinicId));
  const [q, setQ] = useState<AuditQuery>({});
  const [items, setItems] = useState<AuditEntry[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [openSeq, setOpenSeq] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [more, setMore] = useState(false);

  useEffect(() => {
    let live = true;
    records.audit(clinicId, q).then(
      (p) => live && (setItems(p.items), setNext(p.next_before), setErr("")),
      (e: Error) => live && setErr(e.message),
    );
    return () => void (live = false);
  }, [clinicId, q]);

  const loadMore = async () => {
    if (next === null) return;
    setMore(true);
    try {
      const p = await records.audit(clinicId, { ...q, before: next });
      setItems((x) => [...(x ?? []), ...p.items]);
      setNext(p.next_before);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setMore(false);
    }
  };
  const v = check.data;

  return (
    <div className="flex flex-col gap-4">
      {v && (
        <Panel className={`flex flex-wrap items-center gap-3 p-4 sm:p-5 ${v.ok ? "" : "border-[var(--tone-bad)]"}`}>
          <span className={`grid size-10 place-items-center rounded-2xl ${v.ok ? "bg-[color-mix(in_srgb,var(--tone-ok)_14%,transparent)]" : "bg-[color-mix(in_srgb,var(--tone-bad)_14%,transparent)]"}`}>
            {v.ok ? <ShieldCheck className="size-5 text-[var(--tone-ok)]" strokeWidth={1.75} /> : <ShieldAlert className="size-5 text-[var(--tone-bad)]" strokeWidth={1.75} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{v.ok ? "The log is intact" : "The log failed its check"}</span>
            <span className="block text-[13.5px] text-ink-3">
              {v.ok ? `All ${v.entries.toLocaleString("en-IN")} entries are chained and unchanged. Checked ${time(v.checked_at)}.` : `${v.problem?.message ?? "An entry doesn't match the chain."} (entry ${v.problem?.seq}). Tell FMD support.`}
            </span>
          </span>
          <a href={records.auditExportUrl(clinicId, q)} className="inline-flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-[14px] text-ink hover:border-[var(--accent)]">
            <Download className="size-4" strokeWidth={1.75} /> Download
          </a>
        </Panel>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="sr-only" htmlFor="log-person">
          Person
        </label>
        <select id="log-person" className={selectCls} value={q.actor ?? ""} onChange={(e) => setQ({ ...q, actor: e.target.value || undefined })}>
          <option value="">Everyone</option>
          {filters.data?.people.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="log-kind">
          Kind
        </label>
        <select id="log-kind" className={selectCls} value={q.category ?? ""} onChange={(e) => setQ({ ...q, category: e.target.value || undefined })}>
          <option value="">Everything</option>
          {filters.data?.categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <button type="button" aria-pressed={!!q.important} onClick={() => setQ({ ...q, important: !q.important })} className={`h-10 rounded-full border px-4 text-[14px] ${q.important ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2 hover:text-ink"}`}>
          Important only
        </button>
      </div>
      <ErrorLine>{err}</ErrorLine>

      <Panel as="section" className="p-4 sm:p-5">
        {!items ? (
          <div className="h-[360px] motion-safe:animate-pulse" aria-busy />
        ) : items.length === 0 ? (
          <Empty title="Nothing matches" hint="Try everyone and everything." />
        ) : (
          <ol>
            {items.map((e, i) => {
              const newDay = i === 0 || day(items[i - 1].occurred_at) !== day(e.occurred_at);
              const open = openSeq === e.seq;
              const details = Object.entries(e.details ?? {}).filter(([, val]) => val !== null && val !== "");
              return (
                <Fragment key={e.seq}>
                  {newDay && <li className="pb-1.5 pt-4 text-[12.5px] font-medium uppercase tracking-[0.14em] text-ink-3 first:pt-0">{day(e.occurred_at)}</li>}
                  <li className="border-t border-line">
                    <button type="button" aria-expanded={open} onClick={() => setOpenSeq(open ? null : e.seq)} className="grid w-full grid-cols-[64px_minmax(0,1fr)_auto] items-start gap-3 py-3 text-left">
                      <span className="pt-0.5 text-[13.5px] tabular-nums text-ink-3">{time(e.occurred_at)}</span>
                      <span className="min-w-0">
                        <span className="block text-[length:calc(15px*var(--ts))] text-ink">{e.summary}</span>
                        <span className="block truncate text-[13px] text-ink-3">
                          {e.actor.name}
                          {e.actor.role ? ` · ${e.actor.role.replace(/_/g, " ")}` : ""}
                          {e.patient ? ` · ${e.patient.erased ? "erased patient" : (e.patient.name ?? `#${e.patient.number}`)}` : ""}
                        </span>
                      </span>
                      <span className="flex flex-wrap justify-end gap-1">
                        {e.important && <Tag tone="warn">Important</Tag>}
                        <Tag tone="muted">{e.category_label}</Tag>
                      </span>
                    </button>
                    {open && (
                      <dl className="mb-3 ml-[76px] grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-2xl border border-line bg-[var(--surface-glass)] p-3 text-[13.5px]">
                        {details.map(([k, val]) => (
                          <Fragment key={k}>
                            <dt className="text-ink-3">{k.replace(/_/g, " ")}</dt>
                            <dd className="break-words text-ink">{typeof val === "object" ? JSON.stringify(val) : String(val)}</dd>
                          </Fragment>
                        ))}
                        {e.patient && !e.patient.erased && (
                          <>
                            <dt className="text-ink-3">patient</dt>
                            <dd>
                              <Link href={`${base}/patients/${e.patient.id}`} className="text-ink hover:underline">
                                Open record ›
                              </Link>
                            </dd>
                          </>
                        )}
                        {e.ip && (
                          <>
                            <dt className="text-ink-3">from</dt>
                            <dd className="text-ink">{e.ip}</dd>
                          </>
                        )}
                        <dt className="text-ink-3">entry</dt>
                        <dd className="font-mono text-[12px] text-ink-3">
                          #{e.seq} · {e.hash.slice(0, 16)}…
                        </dd>
                      </dl>
                    )}
                  </li>
                </Fragment>
              );
            })}
          </ol>
        )}
        {next !== null && items && (
          <div className="pt-3 text-center">
            <Button variant="secondary" size="sm" disabled={more} onClick={loadMore}>
              {more ? "Loading…" : "Show older"}
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
}

const KIND: Record<string, string> = { access: "Copy of their data", correction: "Correct their data", erasure: "Erase their data", grievance: "Complaint", consent_withdrawal: "Withdraw consent" };
const STATE: Record<string, [Tone, string]> = { pending: ["warn", "Needs your answer"], completed: ["ok", "Erased"], rejected: ["muted", "Kept"], scheduled: ["muted", "Scheduled"], processing: ["accent", "Processing"], cancelled: ["muted", "Withdrawn"] };
const BASIS: [NonNullable<import("@/lib/api/patients").S["ClinicDecision"]["legal_basis"]>, string][] = [
  ["dental_records", "Dental records must be kept"],
  ["tax_records", "Tax and billing records"],
  ["ongoing_treatment", "Treatment is still going on"],
  ["legal_claim", "A legal claim is open"],
];

/** Patients asking FMD to erase their data: the clinic erases its copy or keeps it for a legal reason, by the due date. */
export function DataRequests({ clinicId }: { clinicId: string }) {
  const list = useLoad(() => records.dataRequests(clinicId));
  const [answering, setAnswering] = useState<DataRequest | null>(null);
  const [now] = useState(() => Date.now());
  if (!list.data) return list.err ? <ErrorLine>{list.err}</ErrorLine> : <Panel className="h-[260px] motion-safe:animate-pulse" />;
  return (
    <Panel as="section" className="p-4 sm:p-5">
      <h2 className={`${h3} mb-1`}>
        Data requests <span className={sub}>{list.data.filter((r) => r.status === "pending").length} to answer</span>
      </h2>
      <p className="mb-2 text-[13.5px] text-ink-3">When a patient asks FMD to erase their data, the clinic decides for its own records: erase them, or keep them where the law says so.</p>
      {list.data.length === 0 ? (
        <Empty title="No requests" hint="Requests from patients show here with a date to answer by." />
      ) : (
        <ul>
          {list.data.map((r) => {
            const [tone, label] = STATE[r.status] ?? ["muted", r.status];
            const late = r.status === "pending" && Date.parse(r.due_at) < now;
            return (
              <li key={r.id} className={row}>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-[length:calc(15px*var(--ts))] text-ink">
                    {r.patients.map((p) => (p.erased ? "Erased patient" : p.full_name)).join(", ")}
                    <Tag tone={late ? "bad" : tone}>{late ? "Overdue" : label}</Tag>
                  </span>
                  <span className="block text-[13px] text-ink-3">
                    {KIND[r.kind] ?? r.kind} · {r.reference} · asked {shortDate(r.created_at)}
                    {r.status === "pending" ? ` · answer by ${shortDate(r.due_at)}` : r.decided_at ? ` · answered ${shortDate(r.decided_at)}` : ""}
                    {r.decision_note ? ` · ${r.decision_note}` : ""}
                  </span>
                </span>
                {r.status === "pending" && (
                  <Button size="sm" onClick={() => setAnswering(r)}>
                    Answer
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {answering && (
        <AnswerSheet
          r={answering}
          onClose={() => setAnswering(null)}
          onSave={async (b) => {
            const done = await records.decide(clinicId, answering.id, b);
            list.setData(list.data!.map((x) => (x.id === done.id ? done : x)));
            setAnswering(null);
          }}
        />
      )}
    </Panel>
  );
}

function AnswerSheet({ r, onClose, onSave }: { r: DataRequest; onClose: () => void; onSave: (b: import("@/lib/api/patients").S["ClinicDecision"]) => Promise<void> }) {
  // the law's minimum: records stay until keep_until (years after the last visit), so erasing waits till then
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const mustKeep = !!r.keep_until && r.keep_until > today;
  const [decision, setDecision] = useState<"erase" | "keep">(mustKeep ? "keep" : "erase");
  const [basis, setBasis] = useState<(typeof BASIS)[number][0]>("dental_records");
  const [until, setUntil] = useState(r.keep_until ?? "");
  const [note, setNote] = useState("");
  const { busy, err, setErr, run } = useRun();
  return (
    <Sheet title={`Answer ${r.reference}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (decision === "keep" && !until) return setErr("Say until when the records are kept.");
          void run(() => onSave(decision === "keep" ? { decision, legal_basis: basis, retain_until: until, note: note.trim() || null } : { decision, note: note.trim() || null }));
        }}
      >
        <p className="text-[14px] text-ink-2">{r.patients.map((p) => p.full_name).join(", ")} asked FMD to erase their data.</p>
        {mustKeep && (
          <p className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_45%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] px-3.5 py-2.5 text-[14px] text-ink">
            Dental records must be kept until {shortDate(r.keep_until!)}, so they can&apos;t be erased yet. Keep them until then; the patient is told why.
          </p>
        )}
        <div className="flex gap-1.5" role="group" aria-label="Decision">
          {(
            [
              ["erase", "Erase the record"],
              ["keep", "Keep it for now"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" disabled={k === "erase" && mustKeep} aria-pressed={decision === k} onClick={() => setDecision(k)} className={`rounded-full border px-3.5 py-1.5 text-[14px] disabled:opacity-40 ${decision === k ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {l}
            </button>
          ))}
        </div>
        {decision === "erase" ? (
          <p className="text-[13.5px] text-ink-3">Their name, contact details and free-text notes are removed. Visits, treatments and bills stay without their identity, as the law requires.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Why it's kept">
              <select className={fieldCls} value={basis} onChange={(e) => setBasis(e.target.value as typeof basis)}>
                {BASIS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Keep until">
              <input className={fieldCls} type="date" min={r.keep_until ?? undefined} value={until} onChange={(e) => setUntil(e.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Note to the patient (optional)">
          <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {decision === "erase" ? "Erase record" : "Keep and tell the patient"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
