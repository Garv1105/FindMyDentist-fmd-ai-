"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { PatientPick } from "@/components/clinic/billing/live/NewBill";
import { ErrorLine, useRun } from "@/components/clinic/patients/live/ui";
import { calendar, clock, type Appt, type CalendarData } from "@/lib/api/calendar";
import type { S } from "@/lib/api/patients";

type Patient = { id: string; full_name: string };

/**
 * Book at the desk (POST /appointments): patient, dentist, treatment (sets the length), then a free time from /free-slots.
 * A walk-in skips the time: his API starts it now, on a free chair, already checked in.
 */
export function BookSheet({ clinicId, cal, date, me, patient: given, walkIn, onClose, onBooked }: { clinicId: string; cal: CalendarData; date: string; me: string; patient?: Patient | null; walkIn?: boolean; onClose: () => void; onBooked: (a: Appt) => void }) {
  const [walk, setWalk] = useState(!!walkIn);
  const [patient, setPatient] = useState<Patient | null>(given ?? null);
  const [fresh, setFresh] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [dentist, setDentist] = useState(() => cal.dentists.find((d) => d.user_id === me)?.user_id ?? cal.dentists[0]?.user_id ?? "");
  const [code, setCode] = useState(cal.treatments[0]?.code ?? "");
  const [day, setDay] = useState(date);
  const [slots, setSlots] = useState<S["FreeSlot"][] | null>(null);
  const [slot, setSlot] = useState<S["FreeSlot"] | null>(null);
  const [note, setNote] = useState("");
  const { busy, err, setErr, run } = useRun();
  const tz = cal.timezone;

  useEffect(() => {
    if (walk || !dentist || !code || !day) return;
    let live = true;
    calendar.free(clinicId, { start: day, treatment_code: code, dentist_id: dentist }).then(
      (r) => live && (setSlots(r.slots), setSlot(null)),
      (e: Error) => live && (setSlots([]), setErr(e.message)),
    );
    return () => void (live = false);
  }, [clinicId, dentist, code, day, setErr, walk]);

  return (
    <Sheet title={walk ? "Walk-in: seeing them now" : "Book an appointment"} onClose={onClose} dirty={(!given && !!patient) || !!name.trim() || !!phone.trim() || !!slot || !!note.trim()}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!fresh && !patient) return setErr("Choose the patient.");
          if (fresh && (name.trim().length < 2 || phone.replace(/\D/g, "").length < 10)) return setErr("Enter the new patient's name and a 10-digit mobile number.");
          if (!walk && !slot) return setErr("Pick a free time.");
          void run(async () =>
            onBooked(
              await calendar.book(clinicId, {
                dentist_id: dentist,
                chair_id: slot?.chair_id ?? null,
                ...(fresh ? { patient: { full_name: name.trim(), phone: phone.trim() } } : { patient_id: patient!.id }),
                starts_at: slot?.starts_at ?? null,
                treatment_code: code,
                auto_chair: !slot?.chair_id,
                walk_in: !!walk,
                note: note.trim() || null,
              }),
            ),
          );
        }}
      >
        {fresh ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name">
              <input className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </Field>
            <Field label="Mobile">
              <input className={fieldCls} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98xxxxxxxx" />
            </Field>
          </div>
        ) : (
          <PatientPick clinicId={clinicId} value={patient} onChange={setPatient} />
        )}
        {!given && (
          <button type="button" className="self-start text-[13.5px] text-ink-2 underline-offset-4 hover:text-ink hover:underline" onClick={() => setFresh((f) => !f)}>
            {fresh ? "Choose an existing patient instead" : "New patient? Add name and mobile"}
          </button>
        )}
        <div className={`grid gap-3 ${walk ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          <Field label="Dentist">
            <select className={fieldCls} value={dentist} onChange={(e) => setDentist(e.target.value)}>
              {cal.dentists.map((d) => (
                <option key={d.user_id} value={d.user_id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Treatment">
            <select className={fieldCls} value={code} onChange={(e) => setCode(e.target.value)}>
              {cal.treatments.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.name} · {t.minutes} min
                </option>
              ))}
            </select>
          </Field>
          {!walk && (
            <Field label="Day">
              <input className={fieldCls} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </Field>
          )}
        </div>
        {walk ? (
          <p className="text-[14px] text-ink-2">Starts now on a free chair, and they&apos;re checked in straight away.</p>
        ) : (
        <div>
          <p className="mb-2 text-[14px] text-ink-2">Free times</p>
          {!slots ? (
            <div className="h-10 rounded-2xl border border-line motion-safe:animate-pulse" aria-busy />
          ) : slots.length === 0 ? (
            <p className="text-[14px] text-ink-3">
              No free time that day for this dentist and treatment. Try another day, or if they&apos;re here now,{" "}
              <button type="button" className="text-ink underline underline-offset-4" onClick={() => setWalk(true)}>
                add them as a walk-in
              </button>
              .
            </p>
          ) : (
            <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto" role="group" aria-label="Free times">
              {slots.map((s) => {
                const on = slot?.starts_at === s.starts_at && slot.chair_id === s.chair_id;
                return (
                  <button
                    key={`${s.starts_at}-${s.chair_id}`}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSlot(s)}
                    className={`rounded-full border px-3.5 py-1.5 text-[14px] font-medium ${on ? "border-[var(--button-primary)] bg-[var(--button-primary)] text-[var(--button-primary-fg)]" : "border-[color-mix(in_srgb,var(--tone-ok)_45%,transparent)] text-ink hover:bg-[color-mix(in_srgb,var(--tone-ok)_10%,transparent)]"}`}
                  >
                    {clock(s.starts_at, tz)}
                    {s.chair_id && cal.chairs.length > 1 ? <span className="font-normal opacity-70"> · {cal.chairs.find((c) => c.id === s.chair_id)?.name}</span> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        )}
        <Field label="Note (optional)">
          <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Booking…" : walk ? "Check them in" : "Book"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
