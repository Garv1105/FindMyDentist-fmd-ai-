/**
 * Clinic OS calendar and visits on Keshav's backend (/calendar, /requests, /free-slots, /appointments, /visits).
 * Patients' FMD bookings arrive as "requested": the clinic confirms or declines; nothing is confirmed instantly.
 */
import { fmd } from "../fmd.ts";
import type { S } from "./patients";

export type Appt = S["AppointmentRead"];
export type ApptStatus = Appt["status"];
export type CalendarData = S["CalendarRead"];
export type Visit = S["VisitRead"];
export type Action = S["AppointmentStatusChange"]["action"];

const c = (id: string) => `/clinics/${id}`;
const qs = (o: Record<string, string | number | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  return s.size ? `?${s}` : "";
};

export const calendar = {
  week: (id: string, start: string, days = 7) => fmd<CalendarData>(`${c(id)}/calendar${qs({ start, days })}`),
  requests: (id: string) => fmd<Appt[]>(`${c(id)}/requests`),
  free: (id: string, q: { start: string; days?: number; treatment_code?: string; dentist_id?: string }) => fmd<S["FreeSlots"]>(`${c(id)}/free-slots${qs({ days: 1, ...q })}`),
  book: (id: string, b: S["AppointmentCreate"]) => fmd<Appt>(`${c(id)}/appointments`, { method: "POST", body: b }),
  move: (id: string, appt: string, b: S["AppointmentMove"]) => fmd<Appt>(`${c(id)}/appointments/${appt}`, { method: "PATCH", body: b }),
  status: (id: string, appt: string, b: S["AppointmentStatusChange"]) => fmd<Appt>(`${c(id)}/appointments/${appt}/status`, { method: "POST", body: b }),
  visit: (id: string, appt: string) => fmd<Visit>(`${c(id)}/visits/${appt}`),
  checkIn: (id: string, appt: string) => fmd<Visit>(`${c(id)}/visits/${appt}/check-in`, { method: "POST" }),
  mark: (id: string, appt: string, b: S["StageMark"]) => fmd<Visit>(`${c(id)}/visits/${appt}/marks`, { method: "POST", body: b }),
  waiveBill: (id: string, appt: string, reason: string) => fmd<Visit>(`${c(id)}/visits/${appt}/waive-bill`, { method: "POST", body: { reason } }),
  finish: (id: string, appt: string) => fmd<Visit>(`${c(id)}/visits/${appt}/finish`, { method: "POST" }),
};

/** Clock time in the clinic's zone, e.g. "9:30". */
export const clock = (iso: string, tz = "Asia/Kolkata") => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: false, timeZone: tz }).replace(/^0/, "");
/** The calendar day (YYYY-MM-DD) of an instant in the clinic's zone. */
export const dayOf = (iso: string, tz = "Asia/Kolkata") => new Date(iso).toLocaleDateString("en-CA", { timeZone: tz });
export const minutesOf = (a: { starts_at: string; ends_at: string }) => Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60_000);
