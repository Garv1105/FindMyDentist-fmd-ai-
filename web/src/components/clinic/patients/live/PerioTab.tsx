"use client";

import { useMemo, useState } from "react";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { patients, shortDate, type Perio, type PerioTooth } from "@/lib/api/patients";
import { LOWER, UPPER } from "./ChartTab";
import { ErrorLine, h3, sub, Tabs, useLoad, useRun } from "./ui";

/** Sites, in the backend's order: buccal distal, mid, mesial; lingual distal, mid, mesial. */
const SITES = ["DB", "B", "MB", "DL", "L", "ML"] as const;
const deep = (mm: number) => mm >= 4;
const QUADS = [
  ["ur", "Upper right", UPPER.slice(0, 8)],
  ["ul", "Upper left", UPPER.slice(8)],
  ["ll", "Lower left", LOWER.slice(8)],
  ["lr", "Lower right", LOWER.slice(0, 8)],
] as const;
type Quad = (typeof QUADS)[number][0];

/** Periodontal charting: GET/POST /perio. Pocket depths at six sites, bleeding on probing and mobility per tooth. */
export function PerioTab({ clinicId, patientId, say }: { clinicId: string; patientId: string; say: (m: string) => void }) {
  const exams = useLoad(() => patients.perio(clinicId, patientId));
  const [pick, setPick] = useState(0);
  const [recording, setRecording] = useState(false);
  const list = exams.data;
  const exam = list?.[pick];
  const prev = list?.[pick + 1];

  return (
    <>
      <ErrorLine>{exams.err}</ErrorLine>
      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-3`}>
          Gum chart
          <span className="flex items-center gap-3">
            <span className={sub}>Pocket depth in mm · 4 mm and deeper in red · dot = bleeding</span>
            <Button size="sm" onClick={() => setRecording(true)}>
              New exam
            </Button>
          </span>
        </h3>
        {!list ? (
          <div className="h-[220px] motion-safe:animate-pulse" aria-busy />
        ) : !exam ? (
          <Empty title="No gum exams yet" hint="Record pocket depths and bleeding to track gum health between visits." />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="perio-pick">
                Exam
              </label>
              <select id="perio-pick" className={`${fieldCls} h-9 w-auto rounded-full`} value={pick} onChange={(e) => setPick(Number(e.target.value))}>
                {list.map((x, i) => (
                  <option key={x.id} value={i}>
                    {shortDate(x.created_at)} · {x.recorded_by_name}
                  </option>
                ))}
              </select>
              <Tag tone={exam.deep_sites ? "bad" : "ok"}>{exam.deep_sites} deep sites</Tag>
              <Tag tone={exam.bleeding_sites ? "warn" : "ok"}>{exam.bleeding_sites} bleeding</Tag>
              {prev && <Trend now={exam} before={prev} />}
            </div>
            <PerioGrid exam={exam} />
            {exam.note && <p className="mt-3 text-[14px] text-ink-2">{exam.note}</p>}
          </>
        )}
      </Panel>
      {recording && (
        <RecordSheet
          onClose={() => setRecording(false)}
          onSave={async (readings, note) => {
            await patients.addPerio(clinicId, patientId, { readings, note });
            setRecording(false);
            setPick(0);
            await exams.reload();
            say("Gum exam saved.");
          }}
        />
      )}
    </>
  );
}

function Trend({ now, before }: { now: Perio; before: Perio }) {
  const d = now.deep_sites - before.deep_sites;
  if (d === 0) return <span className="text-[13px] text-ink-3">Same as {shortDate(before.created_at)}</span>;
  return (
    <span className={`text-[13px] ${d < 0 ? "text-[var(--tone-ok)]" : "text-[var(--tone-bad)]"}`}>
      {d < 0 ? `${-d} fewer` : `${d} more`} deep sites than {shortDate(before.created_at)}
    </span>
  );
}

function PerioGrid({ exam }: { exam: Perio }) {
  const jaw = (teeth: string[], label: string) => (
    <div>
      <p className="mb-1.5 text-[12.5px] uppercase tracking-[0.12em] text-ink-3">{label}</p>
      <div className="overflow-x-auto [scrollbar-width:thin]">
        <div className="grid min-w-[720px] grid-cols-16 gap-1">
          {teeth.map((t) => {
            const r = exam.readings[t] as PerioTooth | undefined;
            const cell = (from: number) => (
              <span className="flex justify-center gap-[3px] tabular-nums">
                {[0, 1, 2].map((i) => {
                  const k = from + i;
                  return (
                    <span key={k} className={`relative text-[12px] ${r && deep(r.pd[k]!) ? "font-semibold text-[var(--tone-bad)]" : "text-ink-2"}`}>
                      {r ? r.pd[k] : "·"}
                      {r?.bop[k] && <i className="absolute -bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-[var(--tone-bad)]" aria-hidden />}
                    </span>
                  );
                })}
              </span>
            );
            return (
              <div
                key={t}
                className={`flex flex-col items-center gap-1 rounded-xl border px-0.5 py-1.5 ${r ? "border-line bg-[var(--surface-glass)]" : "border-dashed border-line opacity-50"}`}
                aria-label={r ? `Tooth ${t}: buccal ${r.pd.slice(0, 3).join(", ")}; lingual ${r.pd.slice(3).join(", ")}; mobility ${r.mobility}` : `Tooth ${t}: not recorded`}
              >
                {cell(0)}
                <span className="text-[11.5px] font-medium text-ink">{t}</span>
                {cell(3)}
                {r && r.mobility > 0 && <span className="text-[10.5px] text-[var(--tone-warn)]">M{r.mobility}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      {jaw(UPPER, "Upper · buccal above, palatal below")}
      {jaw(LOWER, "Lower · lingual above, buccal below")}
    </div>
  );
}

type Draft = Record<string, { pd: string[]; bop: boolean[]; mobility: number }>;
const blank = () => ({ pd: ["", "", "", "", "", ""], bop: [false, false, false, false, false, false], mobility: 0 });

function RecordSheet({ onClose, onSave }: { onClose: () => void; onSave: (r: Record<string, PerioTooth>, note: string | null) => Promise<void> }) {
  const [quad, setQuad] = useState<Quad>("ur");
  const [draft, setDraft] = useState<Draft>({});
  const [note, setNote] = useState("");
  const { busy, err, setErr, run } = useRun();
  const teeth = QUADS.find((q) => q[0] === quad)![2];
  const done = useMemo(() => Object.entries(draft).filter(([, v]) => v.pd.every((x) => x !== "")), [draft]);
  const edit = (t: string, f: (v: Draft[string]) => Draft[string]) => setDraft((d) => ({ ...d, [t]: f(d[t] ?? blank()) }));

  const save = () => {
    const half = Object.entries(draft).filter(([, v]) => v.pd.some((x) => x !== "") && v.pd.some((x) => x === ""));
    if (half.length) return setErr(`Fill all six sites for tooth ${half.map(([t]) => t).join(", ")}, or clear it.`);
    if (!done.length) return setErr("Record at least one tooth.");
    const readings = Object.fromEntries(done.map(([t, v]) => [t, { pd: v.pd.map(Number), bop: v.bop, mobility: v.mobility }]));
    void run(() => onSave(readings, note.trim() || null));
  };

  return (
    <Sheet title="New gum exam" onClose={onClose} wide>
      <div className="flex flex-col gap-3.5">
        <p className="text-[14px] text-ink-2">Enter pocket depths in mm for each site. Tick the sites that bled. Skip teeth you didn&apos;t probe.</p>
        <Tabs label="Quadrant" tabs={QUADS.map(([k, l]) => [k, l] as const)} value={quad} onChange={setQuad} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13.5px]">
            <thead>
              <tr className="text-[12px] text-ink-3">
                <th className="py-1.5 pr-2 text-left font-medium">Tooth</th>
                {SITES.map((s) => (
                  <th key={s} className="px-0.5 font-medium">
                    {s}
                  </th>
                ))}
                <th className="pl-2 font-medium">Mobility</th>
              </tr>
            </thead>
            <tbody>
              {teeth.map((t) => {
                const v = draft[t] ?? blank();
                return (
                  <tr key={t} className="border-t border-line">
                    <td className="py-1.5 pr-2 font-medium text-ink">{t}</td>
                    {SITES.map((s, i) => (
                      <td key={s} className="px-0.5 py-1.5 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <input
                            aria-label={`Tooth ${t} ${s} depth`}
                            inputMode="numeric"
                            maxLength={2}
                            value={v.pd[i]}
                            onChange={(e) => {
                              const x = e.target.value.replace(/\D/g, "").slice(0, 2);
                              if (x && Number(x) > 15) return;
                              edit(t, (o) => ({ ...o, pd: o.pd.map((p, j) => (j === i ? x : p)) }));
                            }}
                            className={`h-9 w-10 rounded-lg border bg-[var(--surface-glass)] text-center tabular-nums text-ink outline-none focus:border-[var(--accent)] ${v.pd[i] && deep(Number(v.pd[i])) ? "border-[var(--tone-bad)]" : "border-line"}`}
                          />
                          <label className="inline-flex items-center gap-1 text-[11px] text-ink-3">
                            <input type="checkbox" aria-label={`Tooth ${t} ${s} bled`} checked={v.bop[i]} onChange={(e) => edit(t, (o) => ({ ...o, bop: o.bop.map((b, j) => (j === i ? e.target.checked : b)) }))} className="size-3.5 accent-[var(--tone-bad)]" />
                            <span aria-hidden>bled</span>
                          </label>
                        </div>
                      </td>
                    ))}
                    <td className="pl-2 text-center">
                      <select aria-label={`Tooth ${t} mobility`} value={v.mobility} onChange={(e) => edit(t, (o) => ({ ...o, mobility: Number(e.target.value) }))} className="h-9 rounded-lg border border-line bg-[var(--surface-glass)] px-2 text-ink">
                        {[0, 1, 2, 3].map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Field label="Note (optional)">
          <input className={fieldCls} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={busy}>
            {busy ? "Saving…" : `Save exam${done.length ? ` · ${done.length} teeth` : ""}`}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
