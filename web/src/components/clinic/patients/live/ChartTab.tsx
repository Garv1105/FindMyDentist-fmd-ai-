"use client";

import { useState, type FormEvent } from "react";
import { Button, Empty, Panel } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { patients, shortDate, type Chart, type ChartCondition, type Note } from "@/lib/api/patients";
import { ErrorLine, h3, sub, useLoad, useRun } from "./ui";

export const UPPER = ["18", "17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27", "28"];
export const LOWER = ["48", "47", "46", "45", "44", "43", "42", "41", "31", "32", "33", "34", "35", "36", "37", "38"];

const BLUE = "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_22%,transparent)] text-ink";
const GOLD = "border-[var(--tone-warn)] bg-[color-mix(in_srgb,var(--tone-warn)_18%,transparent)] text-ink";
const RED = "border-[var(--tone-bad)] bg-[color-mix(in_srgb,var(--tone-bad)_16%,transparent)] text-ink";
const GREEN = "border-[var(--tone-ok)] bg-[color-mix(in_srgb,var(--tone-ok)_14%,transparent)] text-ink";
const GONE = "border-dashed border-line-strong bg-transparent text-ink-3 opacity-50";
/** His conditions, grouped into the chart's five looks so the legend stays short. */
export const CONDITION: Record<ChartCondition, [label: string, cls: string]> = {
  healthy: ["Healthy", GREEN],
  caries: ["Caries", RED],
  extraction_needed: ["Extraction needed", RED],
  filling: ["Filling", BLUE],
  sealant: ["Sealant", BLUE],
  root_canal: ["Root canal", BLUE],
  crown: ["Crown", GOLD],
  bridge: ["Bridge", GOLD],
  veneer: ["Veneer", GOLD],
  implant: ["Implant", GOLD],
  missing: ["Missing", GONE],
};
const LEGEND: [string, string][] = [
  ["Needs work", RED],
  ["Restored", BLUE],
  ["Crown, bridge, implant", GOLD],
  ["Healthy", GREEN],
  ["Missing", GONE],
];
const SURFACES = ["M", "O", "D", "B", "L"] as const;

/** Chart (GET/POST /chart) and clinical notes (GET/POST /notes, amendments), as on the demo record. */
export function ChartTab({ clinicId, patientId, say }: { clinicId: string; patientId: string; say: (m: string) => void }) {
  const chart = useLoad(() => patients.chart(clinicId, patientId));
  const notes = useLoad(() => patients.notes(clinicId, patientId));
  const [tooth, setTooth] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [noteSheet, setNoteSheet] = useState<{ amend?: Note } | null>(null);

  return (
    <>
      <ErrorLine>{chart.err || notes.err}</ErrorLine>
      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-3`}>
          Chart <span className={sub}>Tap a tooth for its history · FDI numbering</span>
        </h3>
        {!chart.data ? (
          <div className="h-[180px] motion-safe:animate-pulse" aria-busy />
        ) : (
          <ChartGrid chart={chart.data} tooth={tooth} onTooth={setTooth} />
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-ink-3">
          {LEGEND.map(([l, c]) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <i className={`inline-block size-3 rounded-[4px] border ${c}`} />
              {l}
            </span>
          ))}
          <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setAdding(true)}>
            Add finding
          </Button>
        </div>
        {tooth && chart.data && <ToothHistory chart={chart.data} tooth={tooth} />}
      </Panel>

      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-2`}>
          Clinical notes
          <span className="flex items-center gap-3">
            <span className={sub}>Signed notes can&apos;t be edited, only amended</span>
            <Button size="sm" onClick={() => setNoteSheet({})}>
              Add note
            </Button>
          </span>
        </h3>
        {!notes.data ? (
          <div className="h-[120px] motion-safe:animate-pulse" aria-busy />
        ) : notes.data.length === 0 ? (
          <Empty title="No notes yet" />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {notes.data.map((n) => (
              <li key={n.id} className="rounded-2xl border border-line p-3.5">
                <p className="mb-1 flex flex-wrap justify-between gap-2 text-[13px] text-ink-3">
                  <span>
                    {shortDate(n.created_at)} · {n.author_name} · signed{n.visit?.treatment ? ` · ${n.visit.treatment}` : ""}
                  </span>
                  {n.can_amend && (
                    <button type="button" onClick={() => setNoteSheet({ amend: n })} className="font-medium text-ink-2 hover:text-ink">
                      Amend
                    </button>
                  )}
                </p>
                <p className="whitespace-pre-line text-[14.5px] leading-relaxed text-ink-2">{n.body}</p>
                {n.amendments.map((a) => (
                  <div key={a.id} className="mt-2.5 rounded-xl border border-dashed border-line-strong p-3 text-[14px] text-ink-2">
                    <p className="mb-0.5 flex flex-wrap justify-between gap-2 text-[12.5px] text-ink-3">
                      <span>
                        Amendment · {shortDate(a.created_at)} · {a.author_name}
                      </span>
                      <span>Reason: {a.reason}</span>
                    </p>
                    {a.body}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {adding && (
        <FindingSheet
          tooth={tooth}
          onClose={() => setAdding(false)}
          onSave={async (b) => {
            chart.setData(await patients.addChart(clinicId, patientId, b));
            setAdding(false);
            say("Finding added to the chart.");
          }}
        />
      )}
      {noteSheet && (
        <NoteSheet
          amend={noteSheet.amend}
          onClose={() => setNoteSheet(null)}
          onSave={async (body, reason) => {
            if (noteSheet.amend) await patients.amendNote(clinicId, patientId, noteSheet.amend.id, body, reason);
            else await patients.addNote(clinicId, patientId, body);
            setNoteSheet(null);
            await notes.reload();
            say(noteSheet.amend ? "Amendment saved; the original note is unchanged." : "Note signed and saved.");
          }}
        />
      )}
    </>
  );
}

export function ChartGrid({ chart, tooth, onTooth }: { chart: Chart; tooth: string | null; onTooth: (t: string) => void }) {
  const row = (teeth: string[]) => (
    <div className="grid grid-cols-8 gap-1.5 lg:grid-cols-16">
      {teeth.map((t) => {
        const st = chart.teeth[t];
        const top = st?.conditions.at(-1)?.condition;
        const look = top ? CONDITION[top] : null;
        const planned = st?.planned.some((w) => w.status !== "done");
        return (
          <button
            key={t}
            type="button"
            aria-pressed={tooth === t}
            aria-label={`Tooth ${t}${look ? `, ${look[0].toLowerCase()}` : ""}${planned ? ", work planned" : ""}`}
            onClick={() => onTooth(t)}
            className={`relative grid aspect-[3/4] place-items-end justify-center rounded-[8px_8px_11px_11px] border pb-1 text-[12px] font-medium ${
              look ? look[1] : "border-line-strong bg-[var(--surface-glass)] text-ink-3"
            } ${tooth === t ? "ring-2 ring-[var(--text-primary)]" : ""}`}
          >
            {planned && <i className="absolute right-1 top-1 size-1.5 rounded-full bg-[var(--tone-warn)]" aria-hidden />}
            {t}
            {st?.has_history && <i className="absolute -bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-ink-3" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
  return (
    <>
      <p className="mb-1.5 text-[12.5px] uppercase tracking-[0.12em] text-ink-3">Upper</p>
      {row(UPPER)}
      <p className="mb-1.5 mt-4 text-[12.5px] uppercase tracking-[0.12em] text-ink-3">Lower</p>
      {row(LOWER)}
    </>
  );
}

function ToothHistory({ chart, tooth }: { chart: Chart; tooth: string }) {
  const entries = chart.entries.filter((e) => e.teeth.includes(tooth));
  const st = chart.teeth[tooth];
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[length:calc(15px*var(--ts))] font-medium text-ink">Tooth {tooth} · history</p>
      {entries.length === 0 && !st?.planned.length ? (
        <p className="mt-1 text-[14px] text-ink-3">Nothing recorded for this tooth.</p>
      ) : (
        <ul className="mt-1">
          {st?.planned.map((w) => (
            <li key={w.item_id} className="flex flex-wrap justify-between gap-x-3 py-1.5 text-[14.5px] text-ink-2">
              {w.treatment}
              <span className="text-[13px] text-ink-3">
                Plan #{w.plan_number} · {w.status}
              </span>
            </li>
          ))}
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-x-3 py-1.5 text-[14.5px] text-ink-2">
              <span>
                {CONDITION[e.condition][0]}
                {e.surfaces.length ? ` (${e.surfaces.join("")})` : ""}
                {e.note ? ` · ${e.note}` : ""}
              </span>
              <span className="text-[13px] text-ink-3">
                {shortDate(e.created_at)} · {e.author_name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FindingSheet({ tooth, onClose, onSave }: { tooth: string | null; onClose: () => void; onSave: (b: { teeth: string[]; condition: ChartCondition; surfaces: ("M" | "O" | "D" | "B" | "L")[]; note: string | null }) => Promise<void> }) {
  const [teeth, setTeeth] = useState(tooth ?? "");
  const [condition, setCondition] = useState<ChartCondition>("caries");
  const [surfaces, setSurfaces] = useState<("M" | "O" | "D" | "B" | "L")[]>([]);
  const [note, setNote] = useState("");
  const { busy, err, run } = useRun();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const list = teeth.split(/[\s,]+/).filter(Boolean);
    void run(() => onSave({ teeth: list, condition, surfaces, note: note.trim() || null }));
  };
  return (
    <Sheet title="Add a chart finding" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Teeth" hint="FDI numbers, for example 36, or 14 15 16 for a bridge">
          <input className={fieldCls} required value={teeth} onChange={(e) => setTeeth(e.target.value)} pattern="^\s*([1-4][1-8]|[5-8][1-5])([\s,]+([1-4][1-8]|[5-8][1-5]))*\s*$" inputMode="numeric" />
        </Field>
        <Field label="Finding">
          <select className={fieldCls} value={condition} onChange={(e) => setCondition(e.target.value as ChartCondition)}>
            {(Object.keys(CONDITION) as ChartCondition[]).map((c) => (
              <option key={c} value={c}>
                {CONDITION[c][0]}
              </option>
            ))}
          </select>
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[14px] text-ink-2">Surfaces (optional)</legend>
          <div className="flex gap-1.5">
            {SURFACES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={surfaces.includes(s)}
                onClick={() => setSurfaces((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))}
                className={`size-10 rounded-xl border text-[14px] font-medium ${surfaces.includes(s) ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}
              >
                {s}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label="Note (optional)">
          <input className={fieldCls} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Add to chart"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function NoteSheet({ amend, onClose, onSave }: { amend?: Note; onClose: () => void; onSave: (body: string, reason: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={amend ? "Amend note" : "New note"} onClose={onClose} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave(text.trim(), reason.trim()));
        }}
        className="flex flex-col gap-3.5"
      >
        {amend && (
          <div className="rounded-2xl border border-line p-3.5 text-[14.5px] text-ink-2">
            <p className="mb-1 text-[13px] text-ink-3">
              Original · {shortDate(amend.created_at)} · {amend.author_name} · signed
            </p>
            {amend.body}
          </div>
        )}
        <Field label={amend ? "Amendment" : "Note"}>
          <textarea required className={`${fieldCls} h-auto min-h-[120px] py-3 leading-relaxed`} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        {amend && (
          <Field label="Reason for the amendment" hint="Kept with the record; the original note stays as it was">
            <input required className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Measurement correction" />
          </Field>
        )}
        <ErrorLine>{err}</ErrorLine>
        <p className="text-[13px] text-ink-3">{amend ? "Saving adds the amendment beneath the original, with your name and today's date." : "Saving signs the note as you. Signed notes can be amended but never edited."}</p>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : amend ? "Save amendment" : "Sign and save"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
