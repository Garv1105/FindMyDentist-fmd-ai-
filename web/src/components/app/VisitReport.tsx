"use client";

import type { ReactNode } from "react";
import { Sheet } from "@/components/app/Sheet";
import { ErrorLine, Loading, useLoad } from "@/components/clinic/patients/live/ui";
import { money, on, rxHow, rxName } from "@/lib/api/myRecords";
import type { S } from "@/lib/api/patients";

function Dl({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-[13px] text-ink-3">{label}</dt>
      <dd className="text-[14px] text-ink">{children}</dd>
    </div>
  );
}

/**
 * What happened at one visit, written up for the patient: the same document on FMD Main (GET /me/dental-records/visits/{id})
 * and in Clinic OS to hand over (GET /clinics/{id}/visits/{appt}/report).
 */
export function VisitReportSheet({ load, onClose }: { load: () => Promise<S["VisitReport"]>; onClose: () => void }) {
  const v = useLoad(load);
  return (
    <Sheet title="Visit report" onClose={onClose} wide>
      {v.err ? (
        <ErrorLine>{v.err}</ErrorLine>
      ) : !v.data ? (
        <Loading />
      ) : (
        <dl className="flex flex-col gap-3">
          <Dl label="When">{on(v.data.starts_at, v.data.timezone, true)}</Dl>
          <Dl label="Dentist">
            {v.data.dentist.name}
            {v.data.dentist.registration_no && <span className="text-ink-3"> · reg. no. {v.data.dentist.registration_no}</span>}
          </Dl>
          {v.data.chief_complaint && <Dl label="You came in for">{v.data.chief_complaint}</Dl>}
          {v.data.diagnosis && <Dl label="Diagnosis">{v.data.diagnosis}</Dl>}
          {v.data.findings.length > 0 && <Dl label="Findings">{v.data.findings.map((f) => `${f.condition.replace(/_/g, " ")}${f.teeth.length ? ` (tooth ${f.teeth.join(", ")})` : ""}`).join("; ")}</Dl>}
          {v.data.treatments_done.length > 0 && <Dl label="Treatment done">{v.data.treatments_done.map((t) => `${t.treatment}${t.tooth ? ` (tooth ${t.tooth})` : ""}`).join("; ")}</Dl>}
          {v.data.vitals && (v.data.vitals.bp || v.data.vitals.pulse) && <Dl label="Vitals">{[v.data.vitals.bp && `BP ${v.data.vitals.bp}`, v.data.vitals.pulse && `pulse ${v.data.vitals.pulse}`, v.data.vitals.blood_sugar && `sugar ${v.data.vitals.blood_sugar}`].filter(Boolean).join(" · ")}</Dl>}
          {v.data.prescriptions.length > 0 && (
            <Dl label="Prescription">
              <ul className="flex flex-col gap-0.5">
                {v.data.prescriptions.flatMap((rx) =>
                  rx.items.map((i) => (
                    <li key={i.id}>
                      {rxName(i)} <span className="text-ink-3">· {rxHow(i)}</span>
                    </li>
                  )),
                )}
              </ul>
            </Dl>
          )}
          {v.data.tests.length > 0 && <Dl label="Tests">{v.data.tests.map((t) => t.name).join("; ")}</Dl>}
          {v.data.bills.length > 0 && <Dl label="Billed">{v.data.bills.map((b) => `${b.invoice_number} · ${money(b.total_paise)}`).join("; ")}</Dl>}
          {v.data.next_visit && <Dl label="Next visit">{`${on(v.data.next_visit.starts_at, v.data.timezone, true)}${v.data.next_visit.treatment ? ` · ${v.data.next_visit.treatment}` : ""}`}</Dl>}
          {v.data.clinic_emergency_phone && (
            <Dl label="If it hurts after hours">
              <a href={`tel:${v.data.clinic_emergency_phone}`} className="tabular-nums underline-offset-4 hover:underline">
                {v.data.clinic_emergency_phone}
              </a>
            </Dl>
          )}
        </dl>
      )}
    </Sheet>
  );
}

