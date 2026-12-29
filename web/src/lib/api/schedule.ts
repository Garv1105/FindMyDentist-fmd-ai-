/**
 * Hours and chairs on Keshav's backend: each dentist's weekly sessions (owner and front desk set them; a dentist
 * proposes a change), chairs, visit lengths, clinic closures, leave and one-off extra sessions.
 */
import { fmd } from "../fmd.ts";
import type { S } from "./patients";

export type Session = S["Session"];
export type DentistSchedule = S["DentistSchedule"];
export type Chair = S["ChairRead"];
export type DaysOff = S["DaysOff"];
export type Affected = S["AppointmentRead"][];

const c = (id: string) => `/clinics/${id}`;
/** closures, leave and removing an extra session answer with the visits already booked then (nothing is cancelled) */
const hit = (r: S["Affected"] | null | undefined): Affected => r?.affected ?? [];

export const schedule = {
  team: (id: string) => fmd<DentistSchedule[]>(`${c(id)}/hours/dentists`),
  setHours: (id: string, user: string, sessions: Session[]) => fmd<DentistSchedule>(`${c(id)}/hours/dentists/${user}`, { method: "PUT", body: { sessions } }),
  propose: (id: string, b: S["ProposalWrite"]) => fmd<DentistSchedule>(`${c(id)}/hours/proposal`, { body: b }),
  withdraw: (id: string) => fmd<DentistSchedule>(`${c(id)}/hours/proposal`, { method: "DELETE" }),
  decide: (id: string, user: string, accept: boolean) => fmd<DentistSchedule>(`${c(id)}/hours/dentists/${user}/proposal`, { body: { accept } }),

  chairs: (id: string) => fmd<Chair[]>(`${c(id)}/chairs`),
  addChair: (id: string, name: string) => fmd<Chair>(`${c(id)}/chairs`, { body: { name, active: true } }),
  setChair: (id: string, chair: string, b: S["ChairWrite"]) => fmd<Chair>(`${c(id)}/chairs/${chair}`, { method: "PUT", body: b }),

  lengths: (id: string) => fmd<S["VisitLength"][]>(`${c(id)}/visit-lengths`),
  /** null puts a treatment back to FMD's usual length */
  setLengths: (id: string, lengths: Record<string, number | null>) => fmd<S["VisitLength"][]>(`${c(id)}/visit-lengths`, { method: "PUT", body: { lengths } }),

  daysOff: (id: string) => fmd<DaysOff>(`${c(id)}/days-off`),
  close: (id: string, b: S["ClosureWrite"]) => fmd<S["Affected"]>(`${c(id)}/closures`, { body: b }).then(hit),
  reopen: (id: string, closure: string) => fmd<void>(`${c(id)}/closures/${closure}`, { method: "DELETE" }),
  leave: (id: string, b: S["LeaveWrite"]) => fmd<S["Affected"]>(`${c(id)}/leave`, { body: b }).then(hit),
  cancelLeave: (id: string, leave: string) => fmd<void>(`${c(id)}/leave/${leave}`, { method: "DELETE" }),
  extra: (id: string, b: S["ExtraSessionWrite"]) => fmd<S["ExtraSessionRead"]>(`${c(id)}/extra-sessions`, { body: b }),
  decideExtra: (id: string, extra: string, accept: boolean) => fmd<S["ExtraSessionRead"]>(`${c(id)}/extra-sessions/${extra}/decision`, { body: { accept } }),
  removeExtra: (id: string, extra: string) => fmd<S["Affected"]>(`${c(id)}/extra-sessions/${extra}`, { method: "DELETE" }).then(hit),
};

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** One editable session; `chair` is a chair id or "" for any. */
export type Slot = { from: string; to: string; chair: string };
export type Week = Slot[][];

const hm = (t: string) => t.slice(0, 5);
export const toWeek = (rows: { weekday: number; from: string; to: string; chair?: string | null }[]): Week => {
  const week: Week = [[], [], [], [], [], [], []];
  for (const r of rows) week[r.weekday]?.push({ from: hm(r.from), to: hm(r.to), chair: r.chair ?? "" });
  for (const d of week) d.sort((a, b) => a.from.localeCompare(b.from));
  return week;
};
export const sessionsOf = (w: Week): Session[] => w.flatMap((d, weekday) => d.map((s) => ({ weekday, starts: s.from, ends: s.to, chair_id: s.chair || null })));

/** The first problem in a week, or null: both times set, ends after starts, no overlaps within a day. */
export function weekProblem(w: Week): string | null {
  for (const [i, day] of w.entries()) {
    const sorted = [...day].sort((a, b) => a.from.localeCompare(b.from));
    for (const [j, s] of sorted.entries()) {
      if (!s.from || !s.to) return `${WEEKDAYS[i]}: fill in both times.`;
      if (s.from >= s.to) return `${WEEKDAYS[i]}: the end must be after the start.`;
      if (j > 0 && s.from < sorted[j - 1].to) return `${WEEKDAYS[i]}: two sessions overlap.`;
    }
  }
  return null;
}

/** "14:00" → "2 pm", "10:30" → "10:30 am" */
export function shortTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  const h12 = h % 12 || 12;
  return `${m ? `${h12}:${String(m).padStart(2, "0")}` : h12} ${h < 12 ? "am" : "pm"}`;
}

/** "Mon 10 am–2 pm, 5 pm–9 pm · Tue …", with the chair when there is one */
export function weekSummary(w: Week, chairs: Chair[] = []) {
  const name = (id: string) => chairs.find((c) => c.id === id)?.name;
  const days = w
    .map((d, i) => (d.length ? `${WEEKDAYS[i].slice(0, 3)} ${d.map((s) => `${shortTime(s.from)}–${shortTime(s.to)}${name(s.chair) ? ` (${name(s.chair)})` : ""}`).join(", ")}` : null))
    .filter(Boolean);
  return days.length ? days.join(" · ") : "No hours set";
}
