"use client";

import { ChevronRight, Clock3, FileText } from "lucide-react";
import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { Button, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { clinicReports, type ClinicReport, type ClinicReportDetail } from "@/lib/adminOps";
import { fmtPhone } from "@/lib/fmd";
import { when } from "./Queue";

type Outcome = ClinicReportDetail["outcome"] & string;
const OUTCOMES: [Outcome, string, string][] = [
  ["upheld", "Upheld", "The report is right; the listing is changed or taken down."],
  ["details_fixed", "Details fixed", "The clinic's details were wrong and are now corrected."],
  ["not_upheld", "Not upheld", "The listing is correct as it is."],
  ["duplicate", "Duplicate", "Already handled under another report."],
];

/** People reporting a clinic listing (wrong owner, closed, wrong details): read, then resolve with a note to them. */
export function ClinicReports() {
  const [tab, setTab] = useState<"open" | "resolved">("open");
  const [counts, setCounts] = useState<{ open?: number; overdue?: number; resolved?: number } | null>(null);
  const [rows, setRows] = useState<{ tab: string; list: ClinicReport[] } | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    clinicReports.counts().then(setCounts, () => undefined);
  }, [version]);
  useEffect(() => {
    clinicReports.list(tab).then((list) => setRows({ tab, list }), (e: Error) => setErr(e.message));
  }, [tab, version]);
  return (
    <div className="grid grid-cols-1 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">Clinic reports</h1>
          <p className="text-[14.5px] text-ink-3">People telling FMD a listing is wrong: someone else&apos;s clinic, closed, or wrong details. Oldest first.</p>
        </div>
        {!!counts?.overdue && <Tag tone="bad">{counts.overdue} overdue</Tag>}
      </header>
      <div role="tablist" aria-label="Reports" className="flex w-fit gap-1 rounded-full border border-line bg-[var(--surface-glass)] p-1">
        {(
          [
            ["open", "Open"],
            ["resolved", "Resolved"],
          ] as const
        ).map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-3.5 py-1.5 text-[14px] ${tab === t ? "bg-[var(--surface-elevated)] font-medium text-ink shadow-[inset_0_0_0_1px_var(--border-strong)]" : "text-ink-3 hover:text-ink"}`}>
            {l}
            {counts && <span className="ml-1.5 text-ink-3">{counts[t] ?? 0}</span>}
          </button>
        ))}
      </div>
      {err && <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p>}
      {!rows || rows.tab !== tab ? (
        <Panel className="h-[240px] motion-safe:animate-pulse" aria-busy />
      ) : rows.list.length === 0 ? (
        <Panel className="grid place-items-center p-10 text-center">
          <p className="text-[length:calc(16px*var(--ts))] font-medium text-ink">{tab === "open" ? "No open reports" : "Nothing resolved yet"}</p>
          <p className="text-[14px] text-ink-3">Reports about clinic listings show up here.</p>
        </Panel>
      ) : (
        <Panel as="section" className="divide-y divide-[var(--border)] p-0">
          {rows.list.map((r) => (
            <button key={r.id} type="button" onClick={() => setOpened(r.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-glass)] sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{r.clinic_name}</span>
                  <Tag tone="warn">{r.reason_label}</Tag>
                  {r.open_on_clinic > 1 && <Tag tone="accent">{r.open_on_clinic} reports on this clinic</Tag>}
                  {r.overdue && (
                    <Tag tone="bad">
                      <Clock3 className="size-3" strokeWidth={2} /> Overdue
                    </Tag>
                  )}
                </span>
                <span className="block text-[13.5px] text-ink-3">
                  {r.city} · listing {r.listing_status}
                  {r.outcome ? ` · ${OUTCOMES.find((o) => o[0] === r.outcome)?.[1]}` : ""}
                </span>
              </span>
              <span className="text-right text-[13px] text-ink-3">{r.resolved_at ? `Resolved ${when(r.resolved_at)}` : `Sent ${when(r.created_at)}`}</span>
              <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden />
            </button>
          ))}
        </Panel>
      )}
      {opened && (
        <ReportSheet
          id={opened}
          onClose={() => setOpened(null)}
          onResolved={() => {
            setOpened(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}

function ReportSheet({ id, onClose, onResolved }: { id: string; onClose: () => void; onResolved: () => void }) {
  const [r, setR] = useState<ClinicReportDetail | null>(null);
  const [outcome, setOutcome] = useState<Outcome>("upheld");
  const [toReporter, setToReporter] = useState("");
  const [internal, setInternal] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    clinicReports.get(id).then(setR, (e: Error) => setErr(e.message));
  }, [id]);
  const person = (p: ClinicReportDetail["reporter"]) => [p.full_name, p.phone && fmtPhone(p.phone), p.email && `${p.email}${p.email_verified ? "" : " (not verified)"}`, p.is_verified_dentist && "verified dentist"].filter(Boolean).join(" · ");
  return (
    <Sheet title={r ? `${r.clinic_name}: ${r.reason_label}` : "Report"} onClose={onClose} wide>
      {!r ? (
        err ? <p role="alert" className="text-[14px] text-[var(--tone-bad)]">{err}</p> : <div className="h-60 motion-safe:animate-pulse" aria-busy />
      ) : (
        <div className="grid gap-4">
          <p className="rounded-2xl border border-line bg-[var(--surface-glass)] px-4 py-3 text-[14.5px] text-ink">&ldquo;{r.message}&rdquo;</p>
          <dl className="grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)]">
            <dt className="text-ink-3">Reported by</dt>
            <dd className="text-ink">{person(r.reporter)}</dd>
            <dt className="text-ink-3">Clinic</dt>
            <dd className="text-ink">
              {r.clinic_name}, {r.clinic_city} · {fmtPhone(r.clinic_phone)} · listing {r.listing_status}
              {r.verification_case_id && (
                <Link href={`/admin/clinics/${r.verification_case_id}`} className="ml-2 text-[var(--accent)] hover:underline">
                  Verification case ›
                </Link>
              )}
            </dd>
            <dt className="text-ink-3">Owners</dt>
            <dd className="text-ink">{r.owners.length ? r.owners.map(person).join("; ") : "None on FMD"}</dd>
            <dt className="text-ink-3">Sent</dt>
            <dd className="text-ink">{when(r.created_at)}</dd>
          </dl>
          {r.documents.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {r.documents.map((d) => (
                <a key={d.id} href={clinicReports.documentUrl(r.id, d.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-[13.5px] text-ink hover:border-line-strong">
                  <FileText className="size-4 text-ink-3" strokeWidth={1.75} /> {d.filename}
                </a>
              ))}
            </div>
          )}
          {r.other_reports.length > 0 && (
            <p className="text-[13.5px] text-ink-3">
              Other reports on this clinic: {r.other_reports.map((o) => `${o.reason_label} (${o.status}, ${when(o.created_at)})`).join("; ")}
            </p>
          )}
          {r.status === "resolved" ? (
            <div className="grid gap-1 border-t border-line pt-4 text-[14px]">
              <p className="text-ink">
                {r.outcome_label}. {r.resolution_note}
              </p>
              {r.internal_note && <p className="text-ink-3">Internal: {r.internal_note}</p>}
              <p className="text-[13px] text-ink-3">
                {when(r.resolved_at)}
                {r.resolved_by_name ? ` · ${r.resolved_by_name}` : ""}
              </p>
            </div>
          ) : (
            <form
              className="grid gap-3.5 border-t border-line pt-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (toReporter.trim().length < 5) return setErr("Write a short note to the person who reported it.");
                setBusy(true);
                setErr("");
                try {
                  await clinicReports.resolve(r.id, { outcome, note_to_reporter: toReporter.trim(), internal_note: internal.trim() || null });
                  onResolved();
                } catch (x) {
                  setErr((x as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                {OUTCOMES.map(([k, l, hint]) => (
                  <button key={k} type="button" aria-pressed={outcome === k} onClick={() => setOutcome(k)} className={`rounded-2xl border px-3.5 py-2.5 text-left ${outcome === k ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-line hover:border-line-strong"}`}>
                    <span className="block text-[14.5px] font-medium text-ink">{l}</span>
                    <span className="block text-[12.5px] text-ink-3">{hint}</span>
                  </button>
                ))}
              </div>
              <Field label="Note to the person who reported it">
                <textarea className={`${fieldCls} h-20 py-2.5`} value={toReporter} onChange={(e) => setToReporter(e.target.value)} />
              </Field>
              <Field label="Internal note (optional)" hint="Only admins see this">
                <input className={fieldCls} value={internal} onChange={(e) => setInternal(e.target.value)} />
              </Field>
              {err && <p role="alert" className="text-[14px] text-[var(--tone-bad)]">{err}</p>}
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : "Resolve report"}
              </Button>
            </form>
          )}
        </div>
      )}
    </Sheet>
  );
}
