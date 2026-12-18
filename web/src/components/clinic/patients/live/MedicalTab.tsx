"use client";

import { HeartPulse, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button, Empty, IconButton, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { patients, shortDate, type Medical, type S } from "@/lib/api/patients";
import { ErrorLine, h3, ReasonSheet, row, sub, useRun } from "./ui";

type Kind = "allergy" | "condition" | "medication";
type Habit = S["HabitsWrite"]["habits"][number];
const HABITS: [Habit, string][] = [
  ["smoking", "Smoking"],
  ["chewing_tobacco", "Chewing tobacco"],
  ["gutkha_paan", "Gutkha or paan"],
  ["alcohol", "Alcohol"],
  ["bruxism", "Grinds teeth"],
];
const CONDITIONS: [string, string][] = [
  ["diabetes", "Diabetes"],
  ["hypertension", "High blood pressure"],
  ["cardiac", "Heart condition"],
  ["pacemaker", "Pacemaker"],
  ["bleeding_disorder", "Bleeding disorder"],
  ["anticoagulants", "On blood thinners"],
  ["pregnancy", "Pregnant"],
  ["asthma", "Asthma"],
  ["epilepsy", "Epilepsy"],
  ["hepatitis", "Hepatitis"],
  ["hiv", "HIV"],
  ["bisphosphonates", "Bisphosphonates"],
  ["other", "Other"],
];
const ALLERGY: [string, string][] = [
  ["drug", "A medicine"],
  ["material", "A dental material, e.g. latex"],
  ["food", "A food"],
  ["other", "Other"],
];
const SEV = { mild: "Mild", moderate: "Moderate", severe: "Severe", unknown: "Not known" } as const;
const TITLE: Record<Kind, string> = { allergy: "Allergies", condition: "Conditions", medication: "Medicines" };

/** Medical history, habits and vitals (GET /medical, POST /medical/items, /remove, PUT /habits, POST /vitals). */
export function MedicalTab({ clinicId, patientId, medical, onChange, say }: { clinicId: string; patientId: string; medical: Medical; onChange: (m: Medical) => void; say: (m: string) => void }) {
  const [adding, setAdding] = useState<Kind | null>(null);
  const [vitals, setVitals] = useState(false);
  const [removing, setRemoving] = useState<Medical["allergies"][number] | null>(null);
  const act = useRun();
  const lists: [Kind, Medical["allergies"]][] = [
    ["allergy", medical.allergies],
    ["condition", medical.conditions],
    ["medication", medical.medications],
  ];
  const v = medical.vitals[0];
  return (
    <>
      <ErrorLine>{act.err}</ErrorLine>
      <div className="grid gap-4 xl:grid-cols-3">
        {lists.map(([k, items]) => (
          <Panel as="section" key={k} className="p-4 sm:p-5">
            <h3 className={`${h3} mb-1`}>
              {TITLE[k]}
              <IconButton label={`Add ${k}`} onClick={() => setAdding(k)}>
                <Plus className="size-4" strokeWidth={2} />
              </IconButton>
            </h3>
            {items.length === 0 ? (
              <p className="text-[14px] text-ink-3">None recorded</p>
            ) : (
              <ul>
                {items.map((i) => (
                  <li key={i.id} className={`${row} py-2.5`}>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5 text-[14.5px] text-ink">
                        {i.name}
                        {i.severity && i.severity !== "unknown" && <Tag tone={i.severity === "severe" ? "bad" : "warn"}>{SEV[i.severity]}</Tag>}
                      </span>
                      <span className="block text-[12.5px] text-ink-3">
                        {i.detail ? `${i.detail} · ` : ""}
                        {i.created_by_name}, {shortDate(i.created_at)}
                      </span>
                    </span>
                    <IconButton
                      label={`Remove ${i.name}`}
                      onClick={() => setRemoving(i)}
                    >
                      <X className="size-4" strokeWidth={1.75} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel as="section" className="p-4 sm:p-5">
          <h3 className={`${h3} mb-3`}>
            Habits <span className={sub}>Tap to change</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            {HABITS.map(([h, l]) => {
              const on = medical.habits.includes(h);
              return (
                <button
                  key={h}
                  type="button"
                  aria-pressed={on}
                  disabled={act.busy}
                  onClick={() => act.run(async () => onChange(await patients.habits(clinicId, patientId, on ? medical.habits.filter((x) => x !== h) : [...medical.habits, h])))}
                  className={`rounded-full border px-3.5 py-1.5 text-[14px] ${on ? "border-[var(--tone-warn)] bg-[color-mix(in_srgb,var(--tone-warn)_14%,transparent)] text-ink" : "border-line text-ink-2 hover:text-ink"}`}
                >
                  {l}
                </button>
              );
            })}
          </div>
        </Panel>
        <Panel as="section" className="p-4 sm:p-5">
          <h3 className={`${h3} mb-3`}>
            Vitals
            <Button size="sm" variant="secondary" onClick={() => setVitals(true)}>
              <HeartPulse className="size-4" strokeWidth={1.75} /> Record
            </Button>
          </h3>
          {!v ? (
            <Empty title="No vitals yet" hint="Record blood pressure and sugar before procedures that need them." />
          ) : (
            <>
              <dl className="grid grid-cols-3 gap-3">
                {(
                  [
                    ["BP", v.bp_systolic && v.bp_diastolic ? `${v.bp_systolic}/${v.bp_diastolic}` : "—", "mmHg"],
                    ["Pulse", v.pulse ?? "—", "bpm"],
                    ["Sugar", v.blood_sugar ?? "—", v.sugar_kind ? `mg/dL, ${v.sugar_kind.replace("_", " ")}` : "mg/dL"],
                  ] as const
                ).map(([k, val, unit]) => (
                  <div key={k} className="rounded-2xl border border-line bg-[var(--surface-glass)] p-3">
                    <dt className="text-[12.5px] text-ink-3">{k}</dt>
                    <dd className="text-[length:calc(20px*var(--hs))] font-semibold tabular-nums text-ink">{val}</dd>
                    <dd className="text-[11.5px] text-ink-3">{unit}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[13px] text-ink-3">
                {shortDate(v.created_at)} · {v.recorded_by_name}
                {v.chief_complaint ? ` · ${v.chief_complaint}` : ""}
              </p>
            </>
          )}
        </Panel>
      </div>

      {adding && (
        <ItemSheet
          kind={adding}
          onClose={() => setAdding(null)}
          onSave={async (b) => {
            onChange(await patients.addMedical(clinicId, patientId, b));
            setAdding(null);
            say("Added to the medical history.");
          }}
        />
      )}
      {removing && (
        <ReasonSheet
          title={`Remove ${removing.name}?`}
          label="Reason"
          hint="Kept with the record, e.g. entered by mistake"
          action="Remove"
          onClose={() => setRemoving(null)}
          onSave={async (reason) => {
            onChange(await patients.removeMedical(clinicId, patientId, removing.id, reason));
            say(`${removing.name} removed.`);
            setRemoving(null);
          }}
        />
      )}
      {vitals && (
        <VitalsSheet
          onClose={() => setVitals(false)}
          onSave={async (b) => {
            onChange(await patients.vitals(clinicId, patientId, b));
            setVitals(false);
            say("Vitals recorded.");
          }}
        />
      )}
    </>
  );
}

function ItemSheet({ kind, onClose, onSave }: { kind: Kind; onClose: () => void; onSave: (b: S["MedicalItemCreate"]) => Promise<void> }) {
  const [code, setCode] = useState(kind === "condition" ? "diabetes" : kind === "allergy" ? "drug" : "");
  const [name, setName] = useState("");
  const [severity, setSeverity] = useState<keyof typeof SEV>("unknown");
  const [detail, setDetail] = useState("");
  const { busy, err, setErr, run } = useRun();
  const needsName = kind !== "condition" || code === "other";
  return (
    <Sheet title={`Add ${kind === "medication" ? "a medicine" : `an ${kind === "allergy" ? "allergy" : "condition"}`}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (needsName && !name.trim()) return setErr("Add a name.");
          void run(() =>
            onSave({
              kind,
              code: (code || null) as S["MedicalItemCreate"]["code"],
              name: needsName ? name.trim() : null,
              severity: kind === "medication" ? null : severity,
              detail: detail.trim() || null,
            }),
          );
        }}
      >
        {kind !== "medication" && (
          <Field label={kind === "allergy" ? "Allergic to" : "Condition"}>
            <select className={fieldCls} value={code} onChange={(e) => setCode(e.target.value)}>
              {(kind === "allergy" ? ALLERGY : CONDITIONS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        )}
        {needsName && (
          <Field label={kind === "allergy" ? "What exactly" : "Name"}>
            <input className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "allergy" ? "e.g. Penicillin" : kind === "medication" ? "e.g. Metformin 500 mg" : ""} />
          </Field>
        )}
        {kind !== "medication" && (
          <Field label="Severity">
            <select className={fieldCls} value={severity} onChange={(e) => setSeverity(e.target.value as keyof typeof SEV)}>
              {Object.entries(SEV).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Details (optional)">
          <input className={fieldCls} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder={kind === "allergy" ? "e.g. Rash in 2019" : ""} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            Add
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function VitalsSheet({ onClose, onSave }: { onClose: () => void; onSave: (b: S["VitalsCreate"]) => Promise<void> }) {
  const [f, setF] = useState({ complaint: "", sys: "", dia: "", pulse: "", sugar: "", kind: "random" });
  const { busy, err, run } = useRun();
  const n = (s: string) => (s.trim() ? Number(s) : null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Sheet title="Record vitals" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() =>
            onSave({
              chief_complaint: f.complaint.trim() || null,
              bp_systolic: n(f.sys),
              bp_diastolic: n(f.dia),
              pulse: n(f.pulse),
              blood_sugar: n(f.sugar),
              sugar_kind: f.sugar.trim() ? (f.kind as "fasting" | "random" | "post_meal") : null,
            }),
          );
        }}
      >
        <Field label="Chief complaint (optional)">
          <input className={fieldCls} value={f.complaint} onChange={set("complaint")} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="BP high">
            <input className={fieldCls} inputMode="numeric" value={f.sys} onChange={set("sys")} placeholder="120" />
          </Field>
          <Field label="BP low">
            <input className={fieldCls} inputMode="numeric" value={f.dia} onChange={set("dia")} placeholder="80" />
          </Field>
          <Field label="Pulse">
            <input className={fieldCls} inputMode="numeric" value={f.pulse} onChange={set("pulse")} placeholder="72" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Blood sugar">
            <input className={fieldCls} inputMode="numeric" value={f.sugar} onChange={set("sugar")} placeholder="mg/dL" />
          </Field>
          <Field label="Taken">
            <select className={fieldCls} value={f.kind} onChange={set("kind")}>
              <option value="random">Random</option>
              <option value="fasting">Fasting</option>
              <option value="post_meal">After a meal</option>
            </select>
          </Field>
        </div>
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
