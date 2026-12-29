"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "@/components/Link";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { ErrorLine, h3, Loading, row, sub, useLoad, useRun, useSay } from "@/components/clinic/patients/live/ui";
import { clock, dayOf } from "@/lib/api/calendar";
import { schedule, sessionsOf, toWeek, weekProblem, weekSummary, type Affected, type Chair, type DaysOff, type DentistSchedule, type Week } from "@/lib/api/schedule";
import { useClinic } from "../Shell";
import { WeekEditor } from "./WeekEditor";

const fromSessions = (s: DentistSchedule["sessions"]) => toWeek(s.map((x) => ({ weekday: x.weekday, from: x.starts, to: x.ends, chair: x.chair_id })));
const dayLabel = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const span = (a: string, b: string) => (a === b ? dayLabel(a) : `${dayLabel(a)} – ${dayLabel(b)}`);
const hm = (t: string) => t.slice(0, 5);
const compact = `${fieldCls} !w-auto`;
/** names may already carry the title */
const dr = (name: string) => (/^dr\.?\s/i.test(name) ? name : `Dr ${name}`);

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <Panel as="section" className="p-4 sm:p-5">
      <h2 className={h3}>{title}</h2>
      <p className={`${sub} mt-1 max-w-[72ch]`}>{hint}</p>
      <div className="mt-4">{children}</div>
    </Panel>
  );
}

/**
 * Hours and chairs on Keshav's backend. Owner and front desk set every dentist's weekly hours, chairs, visit lengths and
 * closed days, and accept or decline what dentists propose. A dentist sees their own hours, proposes changes, and adds
 * their own leave and extra sessions.
 */
export function LiveSchedule() {
  const { clinic, user, base } = useClinic();
  const manage = user.role !== "dentist";
  const data = useLoad(() => Promise.all([schedule.team(clinic.id), schedule.chairs(clinic.id), schedule.daysOff(clinic.id), manage ? schedule.lengths(clinic.id) : Promise.resolve(null)]));
  if (data.err) return <ErrorLine>{data.err}</ErrorLine>;
  if (!data.data) return <Loading tall />;
  const [team, chairs, off, lengths] = data.data;
  const reload = () => void data.reload();
  const shown = manage ? team : team.filter((d) => d.user_id === user.id);

  return (
    <div className="flex flex-col gap-4">
      <Section
        title={manage ? "Dentists' hours" : "My hours"}
        hint={
          manage
            ? "When each dentist works here, and the chair they usually use. Bookings must fall inside these hours. Dentists can propose changes; you accept or decline them."
            : "When you work at this clinic, as the clinic set it. Propose a change and the clinic will accept or decline it."
        }
      >
        {shown.length ? (
          <ul>
            {shown.map((d) => (
              <DentistRow key={d.user_id} clinicId={clinic.id} d={d} chairs={chairs} manage={manage} mine={d.user_id === user.id} onSaved={reload} />
            ))}
          </ul>
        ) : (
          <Empty title="No dentists at this clinic yet" hint="Invite them from Team; their hours appear here." />
        )}
      </Section>

      <Section
        title={manage ? "Leave and extra sessions" : "My leave and extra sessions"}
        hint={
          manage
            ? "Days a dentist is away, and one-off sessions outside their weekly hours. Dentists can add their own leave, and offer extra sessions for you to accept."
            : "Days you're away from this clinic, and extra sessions you can offer outside your weekly hours."
        }
      >
        <TimeOff clinicId={clinic.id} off={off} team={team} chairs={chairs} manage={manage} myId={user.id} onSaved={reload} />
      </Section>

      {manage && (
        <>
          <Section title="Closed days" hint="Holidays and other days the whole clinic is shut. Nobody can be booked then.">
            <Closures clinicId={clinic.id} off={off} onSaved={reload} />
          </Section>
          <Section title="Chairs" hint="The dental chairs visits are booked on. A chair out of use keeps its past visits.">
            <Chairs clinicId={clinic.id} chairs={chairs} onSaved={reload} />
          </Section>
          {lengths && (
            <Section title="Visit lengths" hint="How long one visit for each of your treatments usually takes. Booking uses it to find free times.">
              {lengths.length ? (
                <Lengths clinicId={clinic.id} lengths={lengths} base={base} />
              ) : (
                <Empty title="No treatments yet" hint="Add what you offer in clinic setup, then set how long each visit takes." />
              )}
            </Section>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- dentists' weekly hours ---------------- */

function DentistRow({ clinicId, d, chairs, manage, mine, onSaved }: { clinicId: string; d: DentistSchedule; chairs: Chair[]; manage: boolean; mine: boolean; onSaved: () => void }) {
  const [week, setWeek] = useState<Week | null>(null);
  const [note, setNote] = useState("");
  const { busy, err, setErr, run } = useRun();
  const [say, said] = useSay();
  const act = (fn: () => Promise<unknown>, msg: string) =>
    void run(async () => {
      await fn();
      setWeek(null);
      say(msg);
      onSaved();
    });
  const save = () => {
    if (!week) return;
    const problem = weekProblem(week);
    if (problem) return setErr(problem);
    if (manage) act(() => schedule.setHours(clinicId, d.user_id, sessionsOf(week)), "Hours saved.");
    else act(() => schedule.propose(clinicId, { sessions: sessionsOf(week), note: note.trim() || null }), "Sent to the clinic.");
  };
  const p = d.proposal?.status === "pending" ? d.proposal : null;

  return (
    <li className={`${row} flex-col !items-stretch`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-ink">
            {dr(d.name)}
            {mine && <span className="font-normal text-ink-3"> (you)</span>}
            {d.engagement === "consultant" && <span className="font-normal text-ink-3"> · Visiting consultant</span>}
          </p>
          <p className="mt-0.5 text-[14px] text-ink-2">{weekSummary(fromSessions(d.sessions), chairs)}</p>
        </div>
        {!week && (manage || mine) && (
          <Button variant="secondary" size="sm" onClick={() => setWeek(fromSessions(d.sessions))}>
            {manage ? "Set hours" : "Propose a change"}
          </Button>
        )}
      </div>

      {p && (
        <div className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] px-4 py-3 text-[14px]">
          <p className="font-medium text-ink">{mine && !manage ? "You proposed" : "Proposed by the dentist"}</p>
          <p className="text-ink-2">{weekSummary(fromSessions(p.sessions), chairs)}</p>
          {p.note && <p className="mt-1 text-ink-2">“{p.note}”</p>}
          <div className="mt-2.5 flex gap-2">
            {manage && (
              <>
                <Button size="sm" disabled={busy} onClick={() => act(() => schedule.decide(clinicId, d.user_id, true), "New hours accepted.")}>
                  Accept
                </Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => schedule.decide(clinicId, d.user_id, false), "Proposal declined.")}>
                  Decline
                </Button>
              </>
            )}
            {mine && !manage && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => schedule.withdraw(clinicId), "Proposal withdrawn.")}>
                Withdraw
              </Button>
            )}
          </div>
        </div>
      )}

      {week && (
        <div className="flex flex-col gap-3">
          <WeekEditor week={week} onChange={setWeek} chairs={chairs} closedLabel="Not working" newDay={{ from: "10:00", to: "14:00", chair: "" }} />
          {chairs.length > 0 && <p className="text-[12.5px] text-ink-3">The usual chair is picked by default when booking. Two dentists can&apos;t have the same chair at the same time.</p>}
          {!manage && (
            <Field label="Message to the clinic (optional)">
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={fieldCls} />
            </Field>
          )}
          <div className="flex gap-2">
            <Button disabled={busy} onClick={save}>
              {busy ? "Saving…" : manage ? "Save hours" : "Send to the clinic"}
            </Button>
            <Button variant="secondary" onClick={() => setWeek(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <ErrorLine>{err}</ErrorLine>
      {said}
    </li>
  );
}

/* ---------------- visits already booked when a day closes ---------------- */

function Booked({ list, onDone }: { list: Affected; onDone: () => void }) {
  if (!list.length) return null;
  return (
    <div role="status" className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] px-4 py-3 text-[14px]">
      <p className="font-medium text-ink">
        {list.length} patient{list.length > 1 ? "s are" : " is"} booked then. Nothing was cancelled: call them to move or cancel the visit in the calendar.
      </p>
      <ul className="mt-1.5 flex flex-col gap-0.5 text-ink-2">
        {list.map((a) => (
          <li key={a.id}>
            {dayLabel(dayOf(a.starts_at))} {clock(a.starts_at)} · <span className="text-ink">{a.patient.full_name}</span>
            {a.patient.phone && (
              <>
                {" · "}
                <a href={`tel:${a.patient.phone}`} className="tabular-nums underline-offset-4 hover:underline">
                  {a.patient.phone}
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
      <Button size="sm" variant="secondary" className="mt-2.5" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

/* ---------------- closures ---------------- */

function Closures({ clinicId, off, onSaved }: { clinicId: string; off: DaysOff; onSaved: () => void }) {
  const today = dayOf(new Date().toISOString());
  const [from, setFrom] = useState("");
  const [booked, setBooked] = useState<Affected>([]);
  const { busy, err, run } = useRun();
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void run(async () => {
      setBooked(await schedule.close(clinicId, { starts_on: String(f.get("starts_on")), ends_on: String(f.get("ends_on") ?? "") || null, reason: String(f.get("reason") ?? "").trim() || null }));
      form.reset();
      setFrom("");
      onSaved();
    });
  };
  return (
    <div className="flex flex-col gap-3">
      {off.closures.length > 0 && (
        <ul>
          {off.closures.map((c) => (
            <li key={c.id} className={row}>
              <span className="text-[14.5px] text-ink">
                {span(c.starts_on, c.ends_on)}
                {c.reason && <span className="text-ink-3"> · {c.reason}</span>}
              </span>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => { await schedule.reopen(clinicId, c.id); onSaved(); })}>
                Open again
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <Field label="From">
          <input name="starts_on" type="date" required min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={compact} />
        </Field>
        <Field label="To (if more than a day)">
          <input name="ends_on" type="date" min={from || today} className={compact} />
        </Field>
        <div className="min-w-44 flex-1">
          <Field label="Reason (optional)">
            <input name="reason" maxLength={100} placeholder="Diwali" className={fieldCls} />
          </Field>
        </div>
        <Button type="submit" disabled={busy}>
          Close these days
        </Button>
      </form>
      <ErrorLine>{err}</ErrorLine>
      <Booked list={booked} onDone={() => setBooked([])} />
    </div>
  );
}

/* ---------------- leave and extra sessions ---------------- */

function TimeOff({ clinicId, off, team, chairs, manage, myId, onSaved }: { clinicId: string; off: DaysOff; team: DentistSchedule[]; chairs: Chair[]; manage: boolean; myId: string; onSaved: () => void }) {
  const today = dayOf(new Date().toISOString());
  const [kind, setKind] = useState<"leave" | "extra">("leave");
  const [partDay, setPartDay] = useState(false);
  const [from, setFrom] = useState("");
  const [booked, setBooked] = useState<Affected>([]);
  const { busy, err, run } = useRun();
  const chairName = (id: string | null) => chairs.find((c) => c.id === id)?.name;
  const who = (name: string, id: string) => (id === myId ? "You" : dr(name));
  const pick = manage && team.length > 1;
  const rows = [
    ...off.leave.map((l) => ({ key: `l${l.id}`, at: l.starts_on + (l.starts ?? ""), leave: l, extra: null })),
    ...off.extra_sessions.map((x) => ({ key: `x${x.id}`, at: x.day + x.starts, leave: null, extra: x })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const user_id = get("user_id") || (manage && team.length === 1 ? team[0].user_id : null);
    void run(async () => {
      if (kind === "leave")
        setBooked(await schedule.leave(clinicId, { user_id, starts_on: get("starts_on"), ends_on: partDay ? null : get("ends_on") || null, starts: partDay ? get("starts") : null, ends: partDay ? get("ends") : null, reason: get("reason") || null }));
      else await schedule.extra(clinicId, { user_id, day: get("starts_on"), starts: get("starts"), ends: get("ends"), chair_id: get("chair_id") || null, note: get("reason") || null });
      form.reset();
      setFrom("");
      onSaved();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {rows.length ? (
        <ul>
          {rows.map(({ key, leave, extra }) => (
            <li key={key} className={row}>
              <div className="min-w-0 text-[14.5px]">
                {leave ? (
                  <p className="text-ink">
                    <span className="font-medium">{who(leave.name, leave.user_id)}</span> away · {span(leave.starts_on, leave.ends_on)}
                    {leave.starts && leave.ends && `, ${hm(leave.starts)}–${hm(leave.ends)}`}
                    {leave.reason && <span className="text-ink-3"> · {leave.reason}</span>}
                  </p>
                ) : (
                  extra && (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink">
                      <span>
                        <span className="font-medium">{who(extra.name, extra.user_id)}</span> extra session · {dayLabel(extra.day)}, {hm(extra.starts)}–{hm(extra.ends)}
                        {chairName(extra.chair_id) && ` (${chairName(extra.chair_id)})`}
                        {extra.note && <span className="text-ink-3"> · {extra.note}</span>}
                      </span>
                      {extra.status === "proposed" && <Tag tone="warn">{manage ? "Proposed by the dentist" : "Waiting for the clinic"}</Tag>}
                    </p>
                  )
                )}
              </div>
              <div className="flex gap-2">
                {extra?.status === "proposed" && manage && (
                  <>
                    <Button size="sm" disabled={busy} onClick={() => void run(async () => { await schedule.decideExtra(clinicId, extra.id, true); onSaved(); })}>
                      Accept
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => { await schedule.decideExtra(clinicId, extra.id, false); onSaved(); })}>
                      Decline
                    </Button>
                  </>
                )}
                {(leave || manage || extra?.status === "proposed") && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (leave) await schedule.cancelLeave(clinicId, leave.id);
                        else if (extra) setBooked(await schedule.removeExtra(clinicId, extra.id));
                        onSaved();
                      })
                    }
                  >
                    {leave ? "Cancel leave" : "Remove"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-ink-3">No leave or extra sessions coming up.</p>
      )}

      <form onSubmit={add} className="flex flex-col gap-3 rounded-2xl border border-line p-4">
        <div role="radiogroup" aria-label="Add" className="flex w-max gap-1 rounded-full border border-line-strong p-1">
          {(
            [
              ["leave", "Leave"],
              ["extra", "Extra session"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={`rounded-full px-4 py-1.5 text-[13.5px] ${kind === k ? "bg-[var(--button-primary)] font-semibold text-[var(--button-primary-fg)]" : "text-ink-2 hover:text-ink"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {pick && (
            <Field label="Dentist">
              <select name="user_id" required className={compact}>
                {team.map((d) => (
                  <option key={d.user_id} value={d.user_id}>
                    {dr(d.name)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={kind === "leave" ? "From" : "Day"}>
            <input name="starts_on" type="date" required min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={compact} />
          </Field>
          {kind === "leave" && !partDay && (
            <Field label="To (if more than a day)">
              <input name="ends_on" type="date" min={from || today} className={compact} />
            </Field>
          )}
          {(kind === "extra" || partDay) && (
            <>
              <Field label="Starts">
                <input name="starts" type="time" required className={`${compact} tabular-nums`} />
              </Field>
              <Field label="Ends">
                <input name="ends" type="time" required className={`${compact} tabular-nums`} />
              </Field>
            </>
          )}
          {kind === "extra" && chairs.length > 0 && (
            <Field label="Chair">
              <select name="chair_id" className={compact}>
                <option value="">Any chair</option>
                {chairs
                  .filter((c) => c.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <div className="min-w-44 flex-1">
            <Field label={kind === "leave" ? "Reason (optional)" : "Note (optional)"}>
              <input name="reason" maxLength={kind === "leave" ? 100 : 200} placeholder={kind === "leave" ? "Conference" : "Saturday evening clinic"} className={fieldCls} />
            </Field>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {kind === "leave" && (
            <label className="flex items-center gap-2 text-[14px] text-ink-2">
              <input type="checkbox" checked={partDay} onChange={(e) => setPartDay(e.target.checked)} className="size-4 accent-[var(--accent)]" />
              Part of a day
            </label>
          )}
          <Button type="submit" disabled={busy}>
            {kind === "leave" ? "Add leave" : manage ? "Add extra session" : "Offer to the clinic"}
          </Button>
        </div>
        {kind === "extra" && !manage && <p className="text-[12.5px] text-ink-3">The clinic accepts it before patients can be booked then.</p>}
      </form>
      <ErrorLine>{err}</ErrorLine>
      <Booked list={booked} onDone={() => setBooked([])} />
    </div>
  );
}

/* ---------------- chairs ---------------- */

function Chairs({ clinicId, chairs, onSaved }: { clinicId: string; chairs: Chair[]; onSaved: () => void }) {
  const { busy, err, run } = useRun();
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(new FormData(form).get("name") ?? "").trim();
    void run(async () => {
      await schedule.addChair(clinicId, name);
      form.reset();
      onSaved();
    });
  };
  return (
    <div className="flex flex-col gap-3">
      {chairs.length > 0 && (
        <ul>
          {chairs.map((c) => (
            <li key={c.id} className={row}>
              <span className="flex items-center gap-2 text-[14.5px] text-ink">
                {c.name}
                {!c.active && <Tag tone="muted">Out of use</Tag>}
              </span>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => { await schedule.setChair(clinicId, c.id, { name: c.name, active: !c.active }); onSaved(); })}>
                {c.active ? "Take out of use" : "Back in use"}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <input name="name" required maxLength={50} placeholder={`Chair ${chairs.length + 1}`} aria-label="Chair name" className={`${fieldCls} max-w-xs`} />
        <Button type="submit" variant="secondary" disabled={busy} className="shrink-0 whitespace-nowrap">
          Add a chair
        </Button>
      </form>
      <ErrorLine>{err}</ErrorLine>
    </div>
  );
}

/* ---------------- visit lengths ---------------- */

function Lengths({ clinicId, lengths: initial, base }: { clinicId: string; lengths: NonNullable<Awaited<ReturnType<typeof schedule.lengths>>>; base: string }) {
  const [lengths, setLengths] = useState(initial);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(initial.map((l) => [l.code, String(l.minutes)])));
  const [reset, setReset] = useState<Set<string>>(new Set());
  const { busy, err, setErr, run } = useRun();
  const [say, said] = useSay();
  const changes: Record<string, number | null> = {};
  for (const l of lengths) {
    if (reset.has(l.code)) changes[l.code] = null;
    else if (values[l.code] !== String(l.minutes)) changes[l.code] = Number(values[l.code]);
  }
  const dirty = Object.keys(changes).length > 0;
  const save = () => {
    if (Object.values(changes).some((m) => m !== null && (!Number.isInteger(m) || m < 5 || m > 480))) return setErr("A visit takes between 5 and 480 minutes.");
    void run(async () => {
      const next = await schedule.setLengths(clinicId, changes);
      setLengths(next);
      setValues(Object.fromEntries(next.map((l) => [l.code, String(l.minutes)])));
      setReset(new Set());
      say("Visit lengths saved.");
    });
  };
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {lengths.map((l) => (
          <li key={l.code} className="flex items-center gap-2 border-b border-line py-2">
            <span className="min-w-0 flex-1 text-[14.5px] text-ink">{l.name}</span>
            {l.custom && !reset.has(l.code) && (
              <button type="button" className="text-[12.5px] text-ink-3 hover:text-ink" title="Go back to FMD's usual length" onClick={() => setReset(new Set(reset).add(l.code))}>
                Use FMD default
              </button>
            )}
            {reset.has(l.code) ? (
              <span className="w-28 text-right text-[12.5px] text-ink-3">FMD default</span>
            ) : (
              <label className="flex items-center gap-1.5 text-[13px] text-ink-3">
                <input type="number" min={5} max={480} step={5} inputMode="numeric" aria-label={`${l.name}, minutes`} value={values[l.code]} onChange={(e) => setValues({ ...values, [l.code]: e.target.value })} className={`${fieldCls} !h-9 !w-20 tabular-nums`} />
                min
              </label>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={!dirty || busy} onClick={save}>
          {busy ? "Saving…" : "Save visit lengths"}
        </Button>
        <span className="text-[13px] text-ink-3">
          Change your treatments in{" "}
          <Link href={`${base}/setup?step=treatments`} className="text-ink underline-offset-4 hover:underline">
            clinic setup
          </Link>
          .
        </span>
      </div>
      <ErrorLine>{err}</ErrorLine>
      {said}
    </div>
  );
}
