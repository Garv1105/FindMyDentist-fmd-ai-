"use client";

import { AlertTriangle, Check, CircleDashed, Minus } from "lucide-react";
import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { Button, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, ReasonSheet, useRun } from "@/components/clinic/patients/live/ui";
import { calendar, clock, minutesOf, type Action, type Appt, type ApptStatus, type CalendarData, type Visit } from "@/lib/api/calendar";
import { fmtPhone, fmd } from "@/lib/fmd";
import type { S } from "@/lib/api/patients";
import { VisitReportSheet } from "@/components/app/VisitReport";

export const STATUS: Record<ApptStatus, [Tone, string]> = {
  requested: ["warn", "Requested"],
  booked: ["muted", "Booked"],
  confirmed: ["ok", "Confirmed"],
  checked_in: ["accent", "In chair"],
  completed: ["muted", "Done"],
  no_show: ["bad", "No-show"],
  cancelled: ["muted", "Cancelled"],
};
const SOURCE = { desk: "At the front desk", walk_in: "Walk-in", fmd: "By the patient, on FMD" } as const;
const STEPS = ["Booked", "Confirmed", "In chair", "Done"] as const;
const STEP: Partial<Record<ApptStatus, number>> = { requested: 0, booked: 0, confirmed: 1, checked_in: 2, completed: 3 };
const FLAG = { clinic_closed: "The clinic is now closed at this time", dentist_away: "The dentist is now away at this time" } as const;

/** One appointment: details, the next allowed moves (his TRANSITIONS), and the visit checklist once the patient is in. */
export function ApptSheet({ clinicId, appt: first, cal, base, onClose, onChanged }: { clinicId: string; appt: Appt; cal: CalendarData; base: string; onClose: () => void; onChanged: (a: Appt) => void }) {
  const [a, setA] = useState(first);
  const [ask, setAsk] = useState<"decline" | "cancel" | null>(null);
  const { busy, err, run } = useRun();
  const tz = cal.timezone;
  const dentist = cal.dentists.find((d) => d.user_id === a.dentist_id)?.name ?? "Dentist";
  const chair = cal.chairs.find((c) => c.id === a.chair_id)?.name;
  const [opened] = useState(() => Date.now());
  const started = Date.parse(a.starts_at) <= opened;
  // check-in is for someone at the desk today, not a future booking
  const day = (t: number | string) => new Date(t).toLocaleDateString("en-CA", { timeZone: tz });
  const today = day(a.starts_at) === day(opened);
  const [tone, label] = STATUS[a.status];
  const step = STEP[a.status];

  const act = (action: Action, extra: { reason?: string; cancelled_by?: "patient" | "clinic" } = {}) =>
    run(async () => {
      const next = await calendar.status(clinicId, a.id, { action, ...extra });
      setA(next);
      onChanged(next);
    });
  const checkIn = () =>
    run(async () => {
      await calendar.checkIn(clinicId, a.id);
      const next = { ...a, status: "checked_in" as const };
      setA(next);
      onChanged(next);
    });

  return (
    <Sheet title={a.patient.full_name} onClose={onClose}>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[14px]">
        <Tag tone={tone}>{a.status === "booked" && a.source === "fmd" ? "Booked via FMD" : label}</Tag>
        <Link href={`${base}/patients/${a.patient.id}`} className="text-ink-2 underline-offset-4 hover:text-ink hover:underline">
          Open patient record ›
        </Link>
      </div>
      {a.flag && (
        <p className="mb-3 flex items-start gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_45%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] px-3.5 py-2.5 text-[14px] text-ink">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--tone-warn)]" strokeWidth={1.75} /> {FLAG[a.flag]}. Move or cancel it.
        </p>
      )}
      <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[length:calc(15px*var(--ts))]">
        <dt className="text-ink-3">Time</dt>
        <dd className="text-ink">
          {new Date(a.starts_at).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: tz })} · {clock(a.starts_at, tz)} – {clock(a.ends_at, tz)} · {minutesOf(a)} min
        </dd>
        <dt className="text-ink-3">Treatment</dt>
        <dd className="text-ink">{a.treatment}</dd>
        <dt className="text-ink-3">Dentist</dt>
        <dd className="text-ink">
          {dentist}
          {chair ? ` · ${chair}` : ""}
        </dd>
        <dt className="text-ink-3">Booked</dt>
        <dd className="text-ink">{SOURCE[a.source]}</dd>
        {a.patient.phone && (
          <>
            <dt className="text-ink-3">Phone</dt>
            <dd>
              <a href={`tel:${a.patient.phone}`} className="text-ink hover:underline">
                {fmtPhone(a.patient.phone)}
              </a>
            </dd>
          </>
        )}
        {(a.request_note || a.note) && (
          <>
            <dt className="text-ink-3">Note</dt>
            <dd className="text-ink">{a.request_note || a.note}</dd>
          </>
        )}
        {a.status === "cancelled" && a.cancel_reason && (
          <>
            <dt className="text-ink-3">Cancelled</dt>
            <dd className="text-ink">
              {a.cancelled_by === "patient" ? "By the patient" : "By the clinic"}: {a.cancel_reason}
            </dd>
          </>
        )}
      </dl>

      {a.status === "requested" && (
        <p className="mt-4 rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_45%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] px-3.5 py-2.5 text-[14px] text-ink">
          The patient asked for this time on FMD and was told the clinic will confirm. Nothing is booked until you confirm it.
          {a.request_expires_at ? ` The request lapses ${new Date(a.request_expires_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz })}.` : ""}
        </p>
      )}

      {step !== undefined && (
        <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="text-[12px] text-ink-3" aria-current={i === step ? "step" : undefined}>
              <span className={`mb-1.5 block h-1.5 rounded-full ${i <= step && a.status !== "requested" ? "bg-[var(--accent)]" : "bg-[var(--surface-glass)] ring-1 ring-[var(--border)]"}`} />
              <span className={i === step ? "font-medium text-ink" : ""}>{i === 0 && a.status === "requested" ? "Requested" : s}</span>
            </li>
          ))}
        </ol>
      )}

      <ErrorLine>{err}</ErrorLine>
      <div className="mt-5 flex flex-wrap gap-2">
        {a.status === "requested" && (
          <>
            <Button disabled={busy} onClick={() => act("confirm")}>
              Confirm request
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setAsk("decline")}>
              Decline
            </Button>
          </>
        )}
        {a.status === "booked" && (
          <Button disabled={busy} onClick={() => act("confirm")}>
            Mark confirmed
          </Button>
        )}
        {(a.status === "booked" || a.status === "confirmed") && today && (
          <Button variant={a.status === "confirmed" ? "primary" : "secondary"} disabled={busy} onClick={checkIn}>
            Check in
          </Button>
        )}
        {(a.status === "booked" || a.status === "confirmed") && started && (
          <Button variant="secondary" disabled={busy} onClick={() => act("no_show")}>
            No-show
          </Button>
        )}
        {(a.status === "cancelled" || a.status === "no_show") && (
          <Button variant="secondary" disabled={busy} onClick={() => act("reopen")}>
            Reopen
          </Button>
        )}
        {/* not once they're in the chair: finish the visit instead */}
        {["booked", "confirmed"].includes(a.status) && (
          <Button variant="secondary" disabled={busy} onClick={() => setAsk("cancel")}>
            Cancel appointment
          </Button>
        )}
      </div>

      {(a.status === "checked_in" || a.status === "completed") && (
        <VisitPanel
          clinicId={clinicId}
          apptId={a.id}
          onFinished={() => {
            const next = { ...a, status: "completed" as const };
            setA(next);
            onChanged(next);
          }}
        />
      )}

      {ask === "decline" && (
        <ReasonSheet
          title="Decline this request?"
          label="Reason, sent to the patient"
          hint="For example: fully booked that day. Suggest another time if you can."
          action="Decline request"
          onClose={() => setAsk(null)}
          onSave={async (reason) => {
            await act("decline", { reason, cancelled_by: "clinic" });
            setAsk(null);
          }}
        />
      )}
      {ask === "cancel" && (
        <CancelSheet
          onClose={() => setAsk(null)}
          onSave={async (by, reason) => {
            await act("cancel", { cancelled_by: by, reason });
            setAsk(null);
          }}
        />
      )}
    </Sheet>
  );
}

function CancelSheet({ onClose, onSave }: { onClose: () => void; onSave: (by: "patient" | "clinic", reason: string) => Promise<void> }) {
  const [by, setBy] = useState<"patient" | "clinic">("patient");
  const [reason, setReason] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title="Cancel this appointment?" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave(by, reason.trim()));
        }}
      >
        <div className="flex gap-1.5" role="group" aria-label="Who is cancelling">
          {(
            [
              ["patient", "The patient asked"],
              ["clinic", "The clinic is cancelling"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)} className={`rounded-full border px-3.5 py-1.5 text-[14px] ${by === k ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {l}
            </button>
          ))}
        </div>
        <Field label="Reason" hint={by === "clinic" ? "Sent to the patient" : "Kept on record"}>
          <input className={fieldCls} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            Cancel appointment
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

const DOT = {
  done: <Check className="size-3.5 text-[var(--tone-ok)]" strokeWidth={2.5} />,
  skipped: <Minus className="size-3.5 text-ink-3" strokeWidth={2.5} />,
  in_progress: <CircleDashed className="size-3.5 text-[var(--accent)]" strokeWidth={2.25} />,
  not_started: <span className="size-2 rounded-full bg-[var(--border)]" />,
} as const;

/** The visit as a checklist (GET /visits/{id}): each stage, mark done or skipped, waive the bill, then finish. */
function VisitPanel({ clinicId, apptId, onFinished }: { clinicId: string; apptId: string; onFinished: () => void }) {
  const [v, setV] = useState<Visit | null>(null);
  const [waiving, setWaiving] = useState(false);
  const [report, setReport] = useState(false);
  const { busy, err, run } = useRun();
  useEffect(() => {
    let live = true;
    calendar.visit(clinicId, apptId).then((x) => live && setV(x));
    return () => void (live = false);
  }, [clinicId, apptId]);
  if (!v) return <div className="mt-5 h-40 rounded-2xl border border-line motion-safe:animate-pulse" aria-busy />;
  const stages = v.stages.filter((s) => v.can_see_clinical || !s.clinical);
  return (
    <section className="mt-6 border-t border-line pt-5" aria-label="Visit">
      <h3 className="mb-1 flex items-baseline justify-between text-[length:calc(16px*var(--ts))] font-medium text-ink">
        Visit
        <span className="text-[13px] font-normal text-ink-3">
          {stages.filter((s) => s.status === "done" || s.status === "skipped").length} of {stages.length} done
        </span>
      </h3>
      {v.flags && v.flags.length > 0 && (
        <p className="mb-2 text-[13.5px] text-[var(--tone-bad)]">
          {v.flags
            .filter((f) => f.severe)
            .map((f) => f.text)
            .join(" · ")}
        </p>
      )}
      <ul>
        {stages.map((s) => (
          <li key={s.key} className={`flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-0 ${v.current === s.key ? "text-ink" : ""}`}>
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center">{DOT[s.status]}</span>
              <span className="min-w-0">
                <span className="block text-[14.5px] text-ink">{s.label}</span>
                {s.summary && <span className="block truncate text-[12.5px] text-ink-3">{s.summary}</span>}
              </span>
            </span>
            {!v.finished_at && s.key !== "check_in" && (s.status === "not_started" || s.status === "in_progress" || s.marked) && (
              <span className="flex shrink-0 gap-1">
                {s.marked ? (
                  <button type="button" disabled={busy} className="rounded-full px-2.5 py-1 text-[12.5px] text-ink-3 hover:text-ink" onClick={() => run(async () => setV(await calendar.mark(clinicId, apptId, { stage: s.key, value: null })))}>
                    Undo
                  </button>
                ) : (
                  <>
                    <button type="button" disabled={busy} className="rounded-full border border-line px-2.5 py-1 text-[12.5px] text-ink-2 hover:border-[var(--accent)] hover:text-ink" onClick={() => run(async () => setV(await calendar.mark(clinicId, apptId, { stage: s.key, value: "done" })))}>
                      Done
                    </button>
                    <button type="button" disabled={busy} className="rounded-full px-2.5 py-1 text-[12.5px] text-ink-3 hover:text-ink" onClick={() => run(async () => setV(await calendar.mark(clinicId, apptId, { stage: s.key, value: "skipped" })))}>
                      Skip
                    </button>
                  </>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {v.bill_waived_reason && <p className="mt-2 text-[13.5px] text-ink-3">No bill for this visit: {v.bill_waived_reason}</p>}
      <ErrorLine>{err}</ErrorLine>
      {v.finished_at ? (
        <p className="mt-3 flex items-center gap-1.5 text-[14px] text-[var(--tone-ok)]">
          <Check className="size-4" strokeWidth={2.25} /> Visit finished
          {v.next_visit ? ` · next: ${new Date(v.next_visit.starts_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${v.next_visit.treatment ?? "visit"}` : ""}
          {v.can_see_clinical && (
            <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setReport(true)}>
              Visit report
            </Button>
          )}
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button disabled={busy || !!v.finish_blocker} onClick={() => run(async () => (setV(await calendar.finish(clinicId, apptId)), onFinished()))}>
            Finish visit
          </Button>
          {v.can_waive_bill && !v.bill_waived_reason && (
            <Button variant="secondary" disabled={busy} onClick={() => setWaiving(true)}>
              No bill for this visit
            </Button>
          )}
          {v.finish_blocker && <span className="text-[13.5px] text-ink-3">{v.finish_blocker}</span>}
        </div>
      )}
      {/* the write-up for the patient, to print and hand over; dentists and the owner only (it carries the diagnosis) */}
      {report && <VisitReportSheet load={() => fmd<S["VisitReport"]>(`/clinics/${clinicId}/visits/${apptId}/report`)} onClose={() => setReport(false)} />}
      {waiving && (
        <ReasonSheet
          title="No bill for this visit?"
          label="Reason"
          hint="For example: review visit, included in the plan package. Kept on record."
          action="Save"
          onClose={() => setWaiving(false)}
          onSave={async (reason) => {
            setV(await calendar.waiveBill(clinicId, apptId, reason));
            setWaiving(false);
          }}
        />
      )}
    </section>
  );
}
