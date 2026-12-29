"use client";

import { Plus, UserRoundPlus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { ErrorLine, useSay } from "@/components/clinic/patients/live/ui";
import { calendar, clock, dayOf, minutesOf, type Appt, type ApptStatus, type CalendarData } from "@/lib/api/calendar";
import { patients, type S } from "@/lib/api/patients";
import { todayIst, useClinic } from "../../Shell";
import { DateStrip, Glance } from "../parts";
import { ApptSheet, STATUS } from "./ApptSheet";
import { BookSheet } from "./BookSheet";

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
const selectCls = "h-10 rounded-full border border-line bg-[var(--surface-glass)] px-3.5 text-[14px] text-ink outline-none [color-scheme:dark] hover:border-line-strong";
const PARTS: [string, number][] = [
  ["Morning", 12],
  ["Afternoon", 17],
  ["Evening", 24],
];
const hourOf = (iso: string, tz: string) => Number(new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }).slice(0, 2));

/** FMD Clinic calendar on the FastAPI backend: the day's list, FMD booking requests to confirm, booking, check-in and the visit. */
export function LiveCalendar() {
  const { clinic, base, date, setDate, user } = useClinic();
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const dentist = params.get("dentist") ?? "";
  const status = (params.get("status") ?? "") as ApptStatus | "";
  const setParam = useCallback(
    (k: string, v: string) => {
      const p = new URLSearchParams(params);
      if (v) p.set(k, v);
      else p.delete(k);
      router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
    },
    [params, path, router],
  );
  const [say, toast] = useSay();
  const [cal, setCal] = useState<CalendarData | null>(null);
  const [requests, setRequests] = useState<Appt[]>([]);
  const [free, setFree] = useState<S["FreeSlot"][]>([]);
  const [err, setErr] = useState("");
  const [version, setVersion] = useState(0);
  const [now] = useState(() => Date.now());
  const [open, setOpen] = useState<Appt | null>(null);
  const [booking, setBooking] = useState<{ patient?: { id: string; full_name: string } | null; walkIn?: boolean } | null>(null);
  const refresh = () => setVersion((v) => v + 1);

  useEffect(() => {
    let live = true;
    Promise.all([calendar.week(clinic.id, mondayOf(date)), calendar.requests(clinic.id), calendar.free(clinic.id, { start: date, dentist_id: dentist || undefined })]).then(
      ([c, r, f]) => live && (setCal(c), setRequests(r), setFree(f.slots), setErr("")),
      (e: Error) => live && setErr(e.message),
    );
    return () => void (live = false);
  }, [clinic.id, date, dentist, version]);

  // ?visit=<appointment> (from a patient's timeline) opens it on its own day; ?patient=<id> opens booking for them
  const visitId = params.get("visit");
  const patientId = params.get("patient");
  const linked = visitId ? cal?.appointments.find((a) => a.id === visitId) : undefined;
  const missing = !!visitId && !!cal && !linked;
  useEffect(() => {
    if (!missing || !visitId || !cal) return;
    calendar.visit(clinic.id, visitId).then((v) => setDate(dayOf(v.appointment.starts_at, cal.timezone)), () => setParam("visit", ""));
  }, [missing, visitId, cal, clinic.id, setDate, setParam]);
  const shownAppt = open ?? linked ?? null;
  const closeAppt = () => {
    setOpen(null);
    if (visitId) setParam("visit", "");
  };
  useEffect(() => {
    if (!patientId) return;
    patients.get(clinic.id, patientId).then((p) => setBooking({ patient: { id: p.id, full_name: p.full_name } }), () => setBooking({}));
    setParam("patient", "");
  }, [patientId, clinic.id, setParam]);

  const tz = cal?.timezone ?? "Asia/Kolkata";
  const week = useMemo(() => {
    if (!cal) return [];
    const closed = new Set(cal.closed.map((c) => c.day));
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(cal.start, i);
      return { date: d, closed: closed.has(d), booked: cal.appointments.filter((a) => dayOf(a.starts_at, tz) === d && a.status !== "cancelled" && a.status !== "requested").length };
    });
  }, [cal, tz]);
  const today = cal?.appointments.filter((a) => dayOf(a.starts_at, tz) === date && (!dentist || a.dentist_id === dentist)) ?? [];
  const shown = today.filter((a) => (status ? a.status === status : a.status !== "cancelled")).sort((x, y) => x.starts_at.localeCompare(y.starts_at));
  const closedDay = cal?.closed.find((c) => c.day === date);
  const nameOf = (id: string) => cal?.dentists.find((d) => d.user_id === id)?.name ?? "";
  const chairOf = (id: string | null) => cal?.chairs.find((c) => c.id === id)?.name;
  const update = (a: Appt) => {
    setCal((c) => (c ? { ...c, appointments: c.appointments.some((x) => x.id === a.id) ? c.appointments.map((x) => (x.id === a.id ? a : x)) : [...c.appointments, a] } : c));
    setRequests((r) => (a.status === "requested" ? r : r.filter((x) => x.id !== a.id)));
  };

  return (
    <div className="flex flex-col gap-4">
      {cal && (
        <Panel className="p-3 sm:p-4">
          <DateStrip days={week} date={date} onPick={setDate} onWeek={(d) => setDate(addDays(date, 7 * d))} />
        </Panel>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="sr-only" htmlFor="cal-dentist">
          Dentist
        </label>
        <select id="cal-dentist" className={selectCls} value={dentist} onChange={(e) => setParam("dentist", e.target.value)}>
          <option value="">All dentists</option>
          {cal?.dentists.map((d) => (
            <option key={d.user_id} value={d.user_id}>
              {d.name}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="cal-status">
          Status
        </label>
        <select id="cal-status" className={selectCls} value={status} onChange={(e) => setParam("status", e.target.value)}>
          <option value="">All but cancelled</option>
          {(Object.keys(STATUS) as ApptStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS[s][1]}
            </option>
          ))}
        </select>
        <Button variant="secondary" className="ml-auto" onClick={() => setBooking({ walkIn: true })} disabled={!cal}>
          <UserRoundPlus className="size-4" strokeWidth={1.75} />
          Walk-in
        </Button>
        <Button onClick={() => setBooking({})} disabled={!cal}>
          <Plus className="size-4" strokeWidth={2.25} />
          Book
        </Button>
      </div>
      {toast}
      <ErrorLine>{err}</ErrorLine>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel as="section" className="p-4 sm:p-5">
          {!cal ? (
            <div className="h-[420px] motion-safe:animate-pulse" aria-busy />
          ) : closedDay ? (
            <Empty title="The clinic is closed" hint={closedDay.reason ?? "Pick another day in the strip above."} />
          ) : (
            <Agenda
              tz={tz}
              now={now}
              appts={shown}
              free={status ? [] : free}
              nameOf={nameOf}
              chairOf={chairOf}
              onOpen={setOpen}
              onBook={() => setBooking({})}
            />
          )}
        </Panel>
        {cal && (
          <div className="flex flex-col gap-4">
            <Requests tz={tz} items={requests} nameOf={nameOf} onOpen={setOpen} />
            <Glance
              isToday={date === todayIst()}
              g={{
                booked: today.filter((a) => !["cancelled", "requested"].includes(a.status)).length,
                free: free.length,
                unconfirmed: today.filter((a) => a.status === "booked" || a.status === "requested").length,
                noShow: today.filter((a) => a.status === "no_show").length,
              }}
            />
          </div>
        )}
      </div>

      {shownAppt && cal && <ApptSheet key={shownAppt.id} clinicId={clinic.id} appt={shownAppt} cal={cal} base={base} onClose={closeAppt} onChanged={update} />}
      {booking && cal && (
        <BookSheet
          clinicId={clinic.id}
          cal={cal}
          date={date < todayIst() ? todayIst() : date}
          me={user.id}
          patient={booking.patient}
          walkIn={booking.walkIn}
          onClose={() => setBooking(null)}
          onBooked={(a) => {
            setBooking(null);
            const d = dayOf(a.starts_at, tz);
            if (d !== date) setDate(d);
            refresh();
            say(a.source === "walk_in" ? `${a.patient.full_name} is checked in with ${nameOf(a.dentist_id)}.` : `Booked ${a.patient.full_name} at ${clock(a.starts_at, tz)} with ${nameOf(a.dentist_id)}.`);
          }}
        />
      )}
    </div>
  );
}

function Agenda({ now, tz, appts, free, nameOf, chairOf, onOpen, onBook }: { now: number; tz: string; appts: Appt[]; free: S["FreeSlot"][]; nameOf: (id: string) => string; chairOf: (id: string | null) => string | undefined; onOpen: (a: Appt) => void; onBook: () => void }) {
  if (appts.length === 0 && free.length === 0) return <Empty title="Nothing on this day" hint="Try another day, dentist or status." />;
  return (
    <div className="flex flex-col gap-5">
      {PARTS.map(([name, until], i) => {
        const from = i ? PARTS[i - 1][1] : 0;
        const inPart = <T extends { starts_at: string }>(x: T) => hourOf(x.starts_at, tz) >= from && hourOf(x.starts_at, tz) < until;
        const items = appts.filter(inPart);
        const open = free.filter(inPart);
        if (!items.length && !open.length) return null;
        return (
          <section key={name} aria-label={name}>
            <h3 className="mb-2 flex justify-between text-[12.5px] font-medium uppercase tracking-[0.14em] text-ink-3">
              <span>{name}</span>
              <span>
                {items.length ? `${items.length} booked` : ""}
                {items.length && open.length ? " · " : ""}
                {open.length ? `${open.length} free` : ""}
              </span>
            </h3>
            <div className="flex flex-col gap-2">
              {items.map((a) => {
                const [tone, label] = STATUS[a.status];
                const isNow = Date.parse(a.starts_at) <= now && now < Date.parse(a.ends_at);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onOpen(a)}
                    className={`grid w-full grid-cols-[60px_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors sm:grid-cols-[76px_minmax(0,1fr)_auto] ${
                      isNow ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-line bg-[var(--surface-glass)] hover:border-line-strong"
                    } ${a.status === "completed" || a.status === "no_show" || a.status === "cancelled" ? "opacity-60" : ""}`}
                  >
                    <span>
                      <span className="block text-[length:calc(16px*var(--ts))] font-semibold text-ink">{clock(a.starts_at, tz)}</span>
                      <span className="block text-[12.5px] text-ink-3">{minutesOf(a)} min</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{a.patient.full_name}</span>
                      <span className="line-clamp-2 block text-[13.5px] text-ink-3 sm:line-clamp-1">
                        {a.treatment} · {nameOf(a.dentist_id)}
                        {chairOf(a.chair_id) ? ` · ${chairOf(a.chair_id)}` : ""}
                        {a.source === "fmd" ? " · via FMD" : a.source === "walk_in" ? " · walk-in" : ""}
                      </span>
                    </span>
                    <span className="grid justify-items-end gap-1">
                      {a.flag && <Tag tone="bad">Needs moving</Tag>}
                      <Tag tone={tone}>{a.status === "booked" && a.source === "fmd" ? "Booked via FMD" : label}</Tag>
                    </span>
                  </button>
                );
              })}
              {open.length > 0 && (
                <div className="rounded-2xl border border-dashed border-[color-mix(in_srgb,var(--tone-ok)_40%,transparent)] px-3.5 py-3">
                  <p className="mb-2 text-[13.5px] font-medium text-[var(--tone-ok)]">Free to book</p>
                  <div className="flex flex-wrap gap-2">
                    {/* shortcut: first 10 starts per part; the Book sheet lists every free time for the chosen treatment */}
                    {open.slice(0, 10).map((f) => (
                      <button
                        key={`${f.dentist_id}-${f.chair_id}-${f.starts_at}`}
                        type="button"
                        onClick={onBook}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--tone-ok)_45%,transparent)] px-3 py-1.5 text-[14px] text-ink hover:bg-[color-mix(in_srgb,var(--tone-ok)_10%,transparent)]"
                      >
                        <Plus className="size-3.5 text-[var(--tone-ok)]" strokeWidth={2.25} />
                        <span className="font-semibold">{clock(f.starts_at, tz)}</span>
                        <span className="text-ink-3">{nameOf(f.dentist_id)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Patients' FMD booking requests, oldest first: nothing is booked until the clinic confirms. */
function Requests({ tz, items, nameOf, onOpen }: { tz: string; items: Appt[]; nameOf: (id: string) => string; onOpen: (a: Appt) => void }) {
  return (
    <Panel as="section" className="p-4 sm:p-5">
      <h3 className="mb-1 flex justify-between text-[length:calc(15.5px*var(--ts))] font-medium text-ink">
        Requests from FMD <span className="text-[13.5px] font-normal text-ink-3">{items.length ? `${items.length} to confirm` : ""}</span>
      </h3>
      {items.length === 0 ? (
        <p className="py-3 text-[14px] text-ink-3">No requests waiting. Patients who ask for a time on FMD show here until you confirm.</p>
      ) : (
        <ul>
          {items.map((a) => (
            <li key={a.id} className="border-t border-line first:border-0">
              <button type="button" onClick={() => onOpen(a)} className="flex w-full items-center justify-between gap-3 py-3 text-left">
                <span className="min-w-0">
                  <span className="block truncate text-[14.5px] font-medium text-ink">{a.patient.full_name}</span>
                  <span className="block text-[13px] text-ink-3">
                    {new Date(a.starts_at).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: tz })} · {clock(a.starts_at, tz)} · {a.treatment} · {nameOf(a.dentist_id)}
                  </span>
                </span>
                <Tag tone="warn">Review</Tag>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
