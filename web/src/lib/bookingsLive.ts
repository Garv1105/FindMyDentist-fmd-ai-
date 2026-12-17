/**
 * Booking and My appointments on Keshav's backend. Every booking is a request the clinic (or the dentist) confirms:
 *   a clinic with a calendar  → GET /providers/{id}/availability, POST /public/clinics/{clinic}/appointment-requests
 *   a dentist without one     → POST /providers/{id}/visit-requests (when and part of the day; they reply)
 *   My appointments           → GET /me/appointments + /me/visit-requests; cancel / withdraw
 * Results are mapped onto sample/bookings.ts's Booking so the pages stay the same.
 */
import { fmd } from "./fmd.ts";
import type { components } from "./api/schema";
import type { Booking, BookingEvent, Input, Status } from "../sample/bookings.ts";
import type { Window } from "../sample/providers.ts";

type S = components["schemas"];
type MyAppt = S["MyAppointment"];
type MyVisit = S["VisitRequestRead"];

const VISIT = "v_"; // ids of visit requests in our URLs, so cancel knows which endpoint to call
const istDay = (t: number) => new Date(t + 5.5 * 3_600_000).toISOString().slice(0, 10);
const ref = (id: string) => `FMD-${id.replace(/-/g, "").slice(-6).toUpperCase()}`;
const nobody = { id: "", name: "", specialty: "", photo: "" };

/** open times (epoch ms) across the dentist's clinics, with the clinic each belongs to */
export async function availabilityLive(publicId: string, now = Date.now()) {
  const a = await fmd<S["Availability"]>(`/providers/${encodeURIComponent(publicId)}/availability?start=${istDay(now)}&days=7`);
  const clinicOf = new Map<number, string>();
  for (const t of a.times) for (const s of t.slots) clinicOf.set(Date.parse(s), t.clinic.id);
  return { slots: [...clinicOf.keys()].filter((t) => t > now).sort((x, y) => x - y), clinicOf, minutes: a.minutes };
}

function fromAppt(a: MyAppt): Booking {
  const status: Status =
    a.status === "requested" ? "requested" : a.status === "completed" ? "completed" : a.status === "no_show" ? "no_show" : a.status === "cancelled" ? (a.cancelled_by === "patient" ? "cancelled_by_patient" : "cancelled_by_clinic") : "confirmed";
  const events: BookingEvent[] = [{ at: a.starts_at, type: "requested", by: "you" }];
  if (status === "confirmed" || status === "completed") events.push({ at: a.starts_at, type: "confirmed", by: "clinic" });
  if (status.startsWith("cancelled")) events.push({ at: a.starts_at, type: "cancelled", by: status === "cancelled_by_patient" ? "you" : "clinic", note: a.cancel_reason ?? undefined });
  if (status === "completed") events.push({ at: a.ends_at, type: "completed", by: "clinic" });
  return {
    id: a.id,
    ref: ref(a.id),
    dentist: { ...nobody, name: a.dentist_name },
    clinic: { id: a.clinic.id, name: a.clinic.name, area: "", city: a.clinic.city, address: a.clinic.address, mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.clinic.name}, ${a.clinic.address}`)}` },
    type: "consultation",
    typeLabel: a.treatment,
    minutes: Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60_000),
    start: Date.parse(a.starts_at),
    window: null,
    for: null, // the backend always fills patient_name, even for the account holder
    notes: a.note,
    fee: null,
    payment: "at_clinic",
    status,
    events,
    created_at: a.starts_at,
    key: a.id,
    live: true,
  };
}

function fromVisit(v: MyVisit): Booking {
  const status: Status = v.status === "requested" ? "requested" : v.status === "accepted" ? "confirmed" : v.status === "withdrawn" ? "cancelled_by_patient" : "cancelled_by_clinic";
  const events: BookingEvent[] = [{ at: v.created_at, type: "requested", by: "you" }];
  const at = v.decided_at ?? v.expires_at;
  if (status === "confirmed") events.push({ at, type: "confirmed", by: "clinic", note: v.reply ?? undefined });
  if (status === "cancelled_by_clinic") events.push({ at, type: "cancelled", by: "clinic", note: v.reply ?? (v.status === "expired" ? "The dentist didn't reply in time." : undefined) });
  if (status === "cancelled_by_patient") events.push({ at, type: "cancelled", by: "you" });
  return {
    id: VISIT + v.id,
    ref: ref(v.id),
    dentist: { ...nobody, id: v.dentist.public_id, name: v.dentist.name },
    clinic: { id: "", name: "", area: "", city: "", address: "", mapUrl: "" }, // the dentist's reply says where
    type: "consultation",
    start: null,
    window: null,
    whenText: status === "confirmed" && v.reply ? v.reply : v.when_label.charAt(0).toUpperCase() + v.when_label.slice(1),
    for: null,
    notes: v.note,
    fee: null,
    payment: "at_clinic",
    status,
    events,
    created_at: v.created_at,
    key: v.id,
    live: true,
  };
}

export async function listLive(): Promise<Booking[]> {
  const [appts, visits] = await Promise.all([fmd<MyAppt[]>("/me/appointments"), fmd<MyVisit[]>("/me/visit-requests").catch(() => [] as MyVisit[])]);
  return [...appts.map(fromAppt), ...visits.map(fromVisit)].sort((x, y) => (y.start ?? Date.parse(y.created_at)) - (x.start ?? Date.parse(x.created_at)));
}

const when = (w: Window, now: number): S["VisitRequestCreate"]["preferred_when"] => {
  const days = Math.round((Date.parse(`${w.date}T00:00:00+05:30`) - Date.parse(`${istDay(now)}T00:00:00+05:30`)) / 86_400_000);
  return days <= 2 ? "soon" : days <= 6 - ((new Date(now).getUTCDay() + 6) % 7) ? "this_week" : days <= 13 ? "next_week" : "flexible";
};

export async function createLive(input: Input, now = Date.now()): Promise<Booking> {
  const note = [input.notes, input.for?.age != null ? `Age ${input.for.age}` : null].filter(Boolean).join(" · ") || null;
  if (input.start) {
    const { clinicOf } = await availabilityLive(input.dentist_id, now);
    const clinic = clinicOf.get(input.start);
    if (!clinic) throw Object.assign(new Error("That time isn't open any more. Please pick another."), { code: "not_open" });
    try {
      const a = await fmd<MyAppt>(`/public/clinics/${clinic}/appointment-requests`, {
        method: "POST",
        body: { dentist_id: input.dentist_id, starts_at: new Date(input.start).toISOString(), treatment_code: null, patient_name: input.for?.name ?? null, note, consent: true },
      });
      return fromAppt(a);
    } catch (e) {
      // someone asked for the same time a moment before: the page goes back to fresh times
      if ((e as { status?: number }).status === 409) throw Object.assign(new Error((e as Error).message), { code: "slot_taken" });
      throw e;
    }
  }
  const w = input.window!;
  const dateNote = `Asked for ${new Date(`${w.date}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}`;
  const v = await fmd<MyVisit>(`/providers/${encodeURIComponent(input.dentist_id)}/visit-requests`, {
    method: "POST",
    body: { preferred_when: when(w, now), part_of_day: w.part, patient_name: input.for?.name ?? null, note: [dateNote, note].filter(Boolean).join(". "), consent: true },
  });
  return { ...fromVisit(v), window: w }; // the confirmation page shows the day they picked
}

export async function cancelLive(id: string): Promise<Booking> {
  if (id.startsWith(VISIT)) return fromVisit(await fmd<MyVisit>(`/me/visit-requests/${id.slice(VISIT.length)}/withdraw`, { method: "POST" }));
  return fromAppt(await fmd<MyAppt>(`/me/appointments/${id}/cancel`, { method: "POST" }));
}
