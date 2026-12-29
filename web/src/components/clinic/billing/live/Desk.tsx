"use client";

import { CheckCircle2, Phone } from "lucide-react";
import Link from "@/components/Link";
import { useState } from "react";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, h3, row, sub, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { billing, MODE, toPaise, type FollowUp } from "@/lib/api/billing";
import { inrPaise, shortDate, type S } from "@/lib/api/patients";
import { fmtPhone } from "@/lib/fmd";

/** End of day: money in and out by mode, cash expected in the drawer, and the count (GET cash-day, POST cash-close). */
export function CashDay({ clinicId, say, date }: { clinicId: string; say: (m: string) => void; /** another day than today; key the component by it */ date?: string }) {
  const day = useLoad(() => billing.cashDay(clinicId, date));
  const [closing, setClosing] = useState(false);
  if (!day.data) return day.err ? <ErrorLine>{day.err}</ErrorLine> : <Panel className="h-[300px] motion-safe:animate-pulse" />;
  const d = day.data;
  const inTotal = d.flows.reduce((n, f) => n + f.in_paise, 0) + (d.online_in_paise ?? 0);
  return (
    <>
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className={`${h3} mb-3`}>
          {date ? "Cash for the day" : "Today's cash"}
          <span className={sub}>{shortDate(d.day)}</span>
        </h2>
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {d.flows.map((f) => (
            <div key={f.mode} className="rounded-2xl border border-line p-3">
              <span className="block text-[length:calc(22px*var(--hs))] font-light tabular-nums text-ink">{inrPaise(f.in_paise)}</span>
              <span className="text-[13.5px] text-ink-3">
                {MODE[f.mode]}
                {f.out_paise ? ` · ${inrPaise(f.out_paise)} out` : ""}
              </span>
            </div>
          ))}
          {(d.online_in_paise ?? 0) > 0 && (
            <div className="rounded-2xl border border-line p-3">
              <span className="block text-[length:calc(22px*var(--hs))] font-light tabular-nums text-ink">{inrPaise(d.online_in_paise!)}</span>
              <span className="text-[13.5px] text-ink-3">Paid online</span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-[var(--surface-glass)] px-4 py-3.5">
          <span>
            <span className="block text-[13.5px] text-ink-3">Cash that should be in the drawer</span>
            <span className="block text-[length:calc(24px*var(--hs))] font-semibold tabular-nums text-ink">{inrPaise(d.cash_expected_paise)}</span>
          </span>
          {d.closed ? (
            <span className="text-right text-[14px]">
              <span className="flex items-center justify-end gap-1.5 text-[var(--tone-ok)]">
                <CheckCircle2 className="size-4" strokeWidth={2} /> Closed by {d.closed.closed_by_name}
              </span>
              <span className={`block ${d.closed.difference_paise ? "text-[var(--tone-warn)]" : "text-ink-3"}`}>
                Counted {inrPaise(d.closed.cash_counted_paise)}
                {d.closed.difference_paise ? ` · ${d.closed.difference_paise > 0 ? "over" : "short"} by ${inrPaise(Math.abs(d.closed.difference_paise))}` : " · matches"}
              </span>
            </span>
          ) : (
            <Button onClick={() => setClosing(true)}>Count and close the day</Button>
          )}
        </div>
        <p className="mt-2 text-[13px] text-ink-3">{inrPaise(inTotal)} came in. From recorded payments only; operational figures, not audited accounts.</p>
      </Panel>
      {d.recent && d.recent.length > 0 && (
        <Panel as="section" className="p-4 sm:p-5">
          <h2 className={`${h3} mb-1`}>Earlier days</h2>
          <ul>
            {d.recent.map((c) => (
              <li key={c.day} className={row}>
                <span className="text-[length:calc(15px*var(--ts))] text-ink">
                  {shortDate(c.day)} <span className="text-[13px] text-ink-3">· {c.closed_by_name}</span>
                </span>
                <span className="flex items-center gap-2 text-[14px] tabular-nums">
                  {inrPaise(c.cash_counted_paise)}
                  <Tag tone={c.difference_paise ? "warn" : "ok"}>{c.difference_paise ? `${c.difference_paise > 0 ? "+" : "−"}${inrPaise(Math.abs(c.difference_paise))}` : "Matched"}</Tag>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {closing && (
        <CloseSheet
          expected={d.cash_expected_paise}
          onClose={() => setClosing(false)}
          onSave={async (counted, note) => {
            day.setData(await billing.cashClose(clinicId, { day: d.day, cash_counted_paise: counted, note }));
            setClosing(false);
            say("Day closed. The count is kept on record.");
          }}
        />
      )}
    </>
  );
}

function CloseSheet({ expected, onClose, onSave }: { expected: number; onClose: () => void; onSave: (counted: number, note: string | null) => Promise<void> }) {
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const { busy, err, setErr, run } = useRun();
  const p = counted.trim() === "0" ? 0 : toPaise(counted);
  const diff = p === null ? null : p - expected;
  return (
    <Sheet title="Close the day" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (p === null) return setErr("Enter the cash you counted, in rupees.");
          if (diff && note.trim().length < 3) return setErr("Add a note on why the count doesn't match.");
          void run(() => onSave(p, note.trim() || null));
        }}
      >
        <Field label="Cash counted in the drawer (₹)" hint={`Expected ${inrPaise(expected)}`}>
          <input className={`${fieldCls} text-[length:calc(17px*var(--ts))] tabular-nums`} inputMode="decimal" autoFocus value={counted} onChange={(e) => setCounted(e.target.value)} />
        </Field>
        {diff !== null && (
          <p className={`text-[14.5px] ${diff ? "text-[var(--tone-warn)]" : "text-[var(--tone-ok)]"}`}>{diff ? `${diff > 0 ? "Over" : "Short"} by ${inrPaise(Math.abs(diff))}` : "Matches what's expected"}</p>
        )}
        {!!diff && (
          <Field label="Note">
            <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. ₹200 change given from petty cash" />
          </Field>
        )}
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Close the day"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

const KIND: Record<FollowUp["kind"], [string, "warn" | "accent" | "bad" | "muted"]> = {
  dues: ["Money due", "warn"],
  plan: ["Plan not started", "accent"],
  recall: ["Due for recall", "accent"],
  missed: ["Missed visit", "bad"],
  unbilled: ["Work not billed", "warn"],
  other: ["Other", "muted"],
};
type Outcome = S["FollowUpCreate"]["outcome"];
const OUTCOME: [Outcome, string][] = [
  ["no_answer", "No answer"],
  ["will_come", "Will come in"],
  ["booked", "Booked a visit"],
  ["will_pay", "Will pay"],
  ["paid", "Paid"],
  ["not_interested", "Not interested"],
  ["wrong_number", "Wrong number"],
  ["other", "Other"],
];

/** Who to call today: dues, plans not started, recalls, missed visits (GET/POST /follow-ups). */
export function FollowUps({ clinicId, base, say, limit }: { clinicId: string; base: string; say: (m: string) => void; /** Home shows the first few and links to the rest */ limit?: number }) {
  const list = useLoad(() => billing.followUps(clinicId));
  const [logging, setLogging] = useState<FollowUp | null>(null);
  if (!list.data) return list.err ? <ErrorLine>{list.err}</ErrorLine> : <Panel className="h-[300px] motion-safe:animate-pulse" />;
  return (
    <Panel as="section" className="p-4 sm:p-5">
      <h2 className={`${h3} mb-1`}>
        Follow-ups <span className={sub}>{list.data.length} to call</span>
      </h2>
      {list.data.length === 0 ? (
        <Empty title="No one to call" hint="Dues, plans not started and recalls show here." />
      ) : (
        <ul>
          {list.data.slice(0, limit).map((f) => (
            <li key={`${f.kind}-${f.patient_id}-${f.detail}`} className={row}>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 text-[length:calc(15px*var(--ts))] text-ink">
                  <Link href={`${base}/patients/${f.patient_id}`} className="hover:underline">
                    {f.patient_name}
                  </Link>
                  <Tag tone={KIND[f.kind][1]}>{KIND[f.kind][0]}</Tag>
                </span>
                <span className="block text-[13px] text-ink-3">
                  {f.detail}
                  {f.amount_paise ? ` · ${inrPaise(f.amount_paise)}` : ""}
                  {f.last_outcome ? ` · last call: ${OUTCOME.find((o) => o[0] === f.last_outcome)?.[1].toLowerCase()}${f.last_at ? ` on ${shortDate(f.last_at)}` : ""}` : ""}
                </span>
              </span>
              <span className="flex gap-2">
                {f.phone && (
                  <a href={`tel:${f.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[14px] text-ink hover:border-[var(--accent)]">
                    <Phone className="size-4" strokeWidth={1.75} />
                    <span className="sr-only sm:not-sr-only">{fmtPhone(f.phone)}</span>
                  </a>
                )}
                <Button size="sm" variant="secondary" onClick={() => setLogging(f)}>
                  Log call
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {limit && list.data.length > limit ? (
        <Link href={`${base}/tasks`} className="mt-3 inline-flex min-h-11 items-center text-[15px] font-medium text-[var(--accent)] hover:underline">
          See all {list.data.length} calls
        </Link>
      ) : null}
      {logging && (
        <LogSheet
          f={logging}
          onClose={() => setLogging(null)}
          onSave={async (outcome, note, next_on) => {
            await billing.logFollowUp(clinicId, { patient_id: logging.patient_id, kind: logging.kind, outcome, note, next_on });
            setLogging(null);
            await list.reload();
            say("Call logged.");
          }}
        />
      )}
    </Panel>
  );
}

function LogSheet({ f, onClose, onSave }: { f: FollowUp; onClose: () => void; onSave: (o: Outcome, note: string | null, next: string | null) => Promise<void> }) {
  const [outcome, setOutcome] = useState<Outcome>("no_answer");
  const [note, setNote] = useState("");
  const [next, setNext] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={`Call · ${f.patient_name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave(outcome, note.trim() || null, next || null));
        }}
      >
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="What happened">
          {OUTCOME.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={outcome === k} onClick={() => setOutcome(k)} className={`rounded-full border px-3 py-1.5 text-[13.5px] ${outcome === k ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {l}
            </button>
          ))}
        </div>
        <Field label="Note (optional)">
          <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Field label="Call again on (optional)">
          <input className={fieldCls} type="date" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            Save
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
