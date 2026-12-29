"use client";

import { AlertTriangle, BookmarkPlus, FileSignature, Pill, Plus, Printer, Trash2, X } from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import { Button, Empty, IconButton, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { patients, shortDate, type Conflict, type Rx, type RxItem, type S } from "@/lib/api/patients";
import { useClinic } from "../../Shell";
import { ErrorLine, h3, row, sub, useLoad, useRun } from "./ui";

const TIMING: Record<NonNullable<RxItem["timing"]>, string> = { after_food: "After food", before_food: "Before food", any: "Any time" };
const line = (i: RxItem) => [i.strength, i.form].filter(Boolean).join(" ");

/**
 * Prescriptions: rx-setup (templates, alerts, whether this person may issue), drug search, the allergy check before
 * saving, e-sign, and the NDC-format print (GET ?print=true records the print).
 */
export function RxTab({ clinicId, patientId, say }: { clinicId: string; patientId: string; say: (m: string) => void }) {
  const setup = useLoad(() => patients.rxSetup(clinicId, patientId));
  const list = useLoad(() => patients.rxList(clinicId, patientId));
  const [writing, setWriting] = useState(false);
  const [printing, setPrinting] = useState<Rx | null>(null);
  const act = useRun();

  if (!list.data || !setup.data) return list.err || setup.err ? <ErrorLine>{list.err || setup.err}</ErrorLine> : <Panel className="h-[260px] motion-safe:animate-pulse" />;
  const s = setup.data;
  return (
    <>
      <ErrorLine>{act.err}</ErrorLine>
      {s.alerts.length > 0 && (
        <div role="note" className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--tone-bad)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-bad)_8%,transparent)] px-4 py-3 text-[14.5px] text-ink">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--tone-bad)]" strokeWidth={2} />
          <span>
            <b className="font-semibold">Check before prescribing:</b> {s.alerts.join(" · ")}
          </span>
        </div>
      )}
      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-2`}>
          Prescriptions
          {s.can_issue ? (
            <Button size="sm" onClick={() => setWriting(true)}>
              <Plus className="size-4" strokeWidth={2} /> Write prescription
            </Button>
          ) : (
            <span className={sub}>{s.cannot_issue_reason}</span>
          )}
        </h3>
        {list.data.length === 0 ? (
          <Empty title="No prescriptions yet" />
        ) : (
          <ul>
            {list.data.map((rx) => (
              <li key={rx.id} className={row}>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-[length:calc(15px*var(--ts))] text-ink">
                    Rx #{rx.number}
                    {rx.diagnosis && <span className="text-ink-2">· {rx.diagnosis}</span>}
                    {rx.signature?.status === "signed" && <Tag tone="ok">e-signed</Tag>}
                    {rx.replaced_by_number && <Tag tone="muted">Replaced by #{rx.replaced_by_number}</Tag>}
                    {rx.allergy_override && <Tag tone="warn">Allergy override</Tag>}
                  </span>
                  <span className="block text-[13px] text-ink-3">
                    {shortDate(rx.created_at)} · {rx.author_name} · {rx.items.map((i) => i.brand || i.generic).join(", ")}
                  </span>
                </span>
                <span className="flex gap-2">
                  {s.esign_available && !rx.signature && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={act.busy}
                      onClick={() =>
                        act.run(async () => {
                          const r = await patients.rxSign(clinicId, patientId, rx.id);
                          if (r.redirect_url) return window.location.assign(r.redirect_url);
                          say(r.status === "signed" ? "Prescription e-signed." : "E-sign started.");
                          void list.reload();
                        })
                      }
                    >
                      <FileSignature className="size-4" strokeWidth={1.75} /> E-sign
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => act.run(async () => setPrinting(await patients.rxGet(clinicId, patientId, rx.id, true)))}>
                    <Printer className="size-4" strokeWidth={1.75} /> Print
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {writing && (
        <WriteRx
          clinicId={clinicId}
          patientId={patientId}
          templates={s.templates}
          doses={s.dose_patterns}
          onClose={() => setWriting(false)}
          onSaved={(rx) => {
            setWriting(false);
            list.setData((l) => [rx, ...(l ?? [])]);
            say(`Prescription #${rx.number} saved.`);
            setPrinting(rx);
          }}
        />
      )}
      {printing && <PrintRx rx={printing} onClose={() => setPrinting(null)} />}
    </>
  );
}

function WriteRx({ clinicId, patientId, templates: initial, doses, onClose, onSaved }: { clinicId: string; patientId: string; templates: S["RxTemplateRead"][]; doses: string[]; onClose: () => void; onSaved: (rx: Rx) => void }) {
  const isOwner = useClinic().user.role === "clinic_owner";
  const [templates, setTemplates] = useState(initial);
  const [saving, setSaving] = useState<{ name: string; shared: boolean } | null>(null);
  const [items, setItems] = useState<RxItem[]>([]);
  const [diagnosis, setDiagnosis] = useState("");
  const [advice, setAdvice] = useState("");
  const [next, setNext] = useState("");
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [override, setOverride] = useState("");
  const { busy, err, setErr, run } = useRun();
  const set = (i: number, patch: Partial<RxItem>) => (setItems((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x))), setConflicts(null));

  const save = () =>
    run(async () => {
      if (!items.length) return setErr("Add at least one medicine.");
      if (items.some((i) => !i.generic.trim() || !i.dose.trim())) return setErr("Each medicine needs a name and a dose.");
      // the allergy check first: the backend refuses a conflicting Rx without a reason
      if (conflicts === null) {
        const c = await patients.rxCheck(clinicId, patientId, items);
        if (c.length) return setConflicts(c);
      }
      if (conflicts?.length && override.trim().length < 3) return setErr("Give a reason to prescribe despite the alert.");
      onSaved(
        await patients.rxCreate(clinicId, patientId, {
          items,
          diagnosis: diagnosis.trim() || null,
          advice: advice.trim() || null,
          next_visit: next || null,
          allergy_override: conflicts?.length ? override.trim() : null,
        }),
      );
    });

  return (
    <Sheet title="Write prescription" onClose={onClose} wide>
      <div className="flex flex-col gap-3.5">
        {templates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] text-ink-3">Templates</span>
            {templates.map((t) => (
              <span key={t.id} className="inline-flex items-center rounded-full border border-line text-[13.5px] text-ink-2 hover:border-[var(--accent)]">
                <button type="button" title={t.shared ? "Clinic-wide template" : "Your template"} onClick={() => (setItems(t.items.map((x) => ({ ...x }))), t.advice && setAdvice(t.advice), setConflicts(null))} className="py-1 pl-3 pr-2 hover:text-ink">
                  {t.name}
                </button>
                {(t.mine || (t.shared && isOwner)) && (
                  <button
                    type="button"
                    aria-label={`Remove template ${t.name}`}
                    onClick={() => void run(async () => (await patients.rxTemplateRemove(clinicId, t.id), setTemplates((l) => l.filter((x) => x.id !== t.id))))}
                    className="grid size-6 place-items-center rounded-full pr-1 text-ink-3 hover:text-ink"
                  >
                    <X className="size-3.5" strokeWidth={2} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
        <Field label="Diagnosis (optional)">
          <input className={fieldCls} maxLength={300} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="e.g. Acute apical periodontitis, 36" />
        </Field>
        <DrugSearch clinicId={clinicId} onPick={(d) => (setItems((l) => [...l, { drug_ref: d.ref, generic: d.generic, brand: d.brand, strength: d.strength, form: d.form, dose: d.dose ?? "", days: d.days ?? 3, timing: d.timing ?? "after_food", instructions: d.instructions }]), setConflicts(null))} />
        {items.map((it, i) => (
          <div key={i} className="grid gap-2 rounded-2xl border border-line p-3">
            <div className="flex items-center gap-2">
              <Pill className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
              <input aria-label="Medicine" className={`${fieldCls} h-9`} value={it.brand ? `${it.brand} (${it.generic})` : it.generic} onChange={(e) => set(i, { generic: e.target.value, brand: null, drug_ref: null })} placeholder="Generic name" />
              <span className="hidden shrink-0 text-[13px] text-ink-3 sm:inline">{line(it)}</span>
              <IconButton label="Remove medicine" onClick={() => (setItems((l) => l.filter((_, j) => j !== i)), setConflicts(null))}>
                <Trash2 className="size-4" strokeWidth={1.75} />
              </IconButton>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_80px_minmax(0,1fr)] gap-2">
              <input aria-label="Dose" list="rx-doses" className={`${fieldCls} h-9`} value={it.dose} onChange={(e) => set(i, { dose: e.target.value })} placeholder="1-0-1" />
              <input aria-label="Days" type="number" min={1} max={365} className={`${fieldCls} h-9`} value={it.days ?? ""} onChange={(e) => set(i, { days: Number(e.target.value) || null })} />
              <select aria-label="When" className={`${fieldCls} h-9`} value={it.timing ?? "any"} onChange={(e) => set(i, { timing: e.target.value as RxItem["timing"] })}>
                {Object.entries(TIMING).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        <datalist id="rx-doses">
          {doses.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
        <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_180px]">
          <Field label="Advice (optional)">
            <input className={fieldCls} maxLength={500} value={advice} onChange={(e) => setAdvice(e.target.value)} placeholder="e.g. Warm saline rinses, soft diet for 2 days" />
          </Field>
          <Field label="Next visit (optional)">
            <input className={fieldCls} type="date" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
        </div>
        {conflicts && conflicts.length > 0 && (
          <div role="alert" className="grid gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--tone-bad)_45%,transparent)] bg-[color-mix(in_srgb,var(--tone-bad)_8%,transparent)] p-3.5 text-[14.5px] text-ink">
            <p className="flex items-center gap-2 font-semibold text-[var(--tone-bad)]">
              <AlertTriangle className="size-4" strokeWidth={2} /> Allergy check
            </p>
            {conflicts.map((c) => (
              <p key={c.generic + c.alert}>
                <b className="font-medium">{c.generic}</b>: {c.alert}
                {c.why ? ` (${c.why})` : ""}
              </p>
            ))}
            <Field label="Reason to prescribe anyway" hint="Recorded on the prescription">
              <input className={fieldCls} value={override} onChange={(e) => setOverride(e.target.value)} maxLength={300} />
            </Field>
          </div>
        )}
        {saving && (
          <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-line p-3">
            <div className="min-w-48 flex-1">
              <Field label="Template name">
                <input className={`${fieldCls} h-9`} maxLength={80} value={saving.name} onChange={(e) => setSaving({ ...saving, name: e.target.value })} placeholder="e.g. After extraction" />
              </Field>
            </div>
            {isOwner && (
              <label className="flex h-9 items-center gap-2 text-[14px] text-ink-2">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={saving.shared} onChange={(e) => setSaving({ ...saving, shared: e.target.checked })} /> Whole clinic
              </label>
            )}
            <Button
              size="sm"
              disabled={busy || saving.name.trim().length < 2}
              onClick={() =>
                void run(async () => {
                  const t = await patients.rxTemplateSave(clinicId, { name: saving.name.trim(), items, advice: advice.trim() || null, shared: saving.shared });
                  setTemplates((l) => [...l, t]);
                  setSaving(null);
                })
              }
            >
              Save template
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setSaving(null)}>
              Cancel
            </Button>
          </div>
        )}
        <ErrorLine>{err}</ErrorLine>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Checking…" : conflicts?.length ? "Prescribe anyway" : "Check and save"}
          </Button>
          {items.length > 0 && !saving && (
            <Button variant="secondary" onClick={() => setSaving({ name: "", shared: false })}>
              <BookmarkPlus className="size-4" strokeWidth={1.75} /> Save as template
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function DrugSearch({ clinicId, onPick }: { clinicId: string; onPick: (d: S["DrugRead"]) => void }) {
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q.trim());
  const [hits, setHits] = useState<S["DrugRead"][]>([]);
  useEffect(() => {
    if (dq.length < 2) return;
    let live = true;
    patients.drugs(clinicId, dq).then((r) => live && setHits(r.slice(0, 8)), () => live && setHits([]));
    return () => void (live = false);
  }, [clinicId, dq]);
  const shown = dq.length < 2 ? [] : hits;
  return (
    <div className="relative">
      <Field label="Add a medicine">
        <input className={fieldCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by generic or brand" role="combobox" aria-expanded={shown.length > 0} aria-controls="rx-hits" aria-autocomplete="list" />
      </Field>
      {shown.length > 0 && (
        <ul id="rx-hits" role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl border border-line-strong bg-[var(--surface-elevated)] shadow-xl">
          {shown.map((d) => (
            <li key={d.ref} role="option" aria-selected={false}>
              <button type="button" onClick={() => (onPick(d), setQ(""), setHits([]))} className="flex w-full items-baseline justify-between gap-3 px-4 py-2.5 text-left text-[14.5px] hover:bg-[var(--surface-glass)]">
                <span className="text-ink">
                  {d.brand ? `${d.brand} ` : ""}
                  <span className="text-ink-2">{d.generic}</span>
                </span>
                <span className="shrink-0 text-[13px] text-ink-3">
                  {d.strength} {d.form}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The printed Rx, laid out the way Indian prescriptions are expected to look (NDC): prescriber, patient, Rx, advice. */
function PrintRx({ rx, onClose }: { rx: Rx; onClose: () => void }) {
  useEffect(() => {
    document.body.classList.add("printing-rx");
    return () => document.body.classList.remove("printing-rx");
  }, []);
  const p = rx.prescriber;
  return (
    <Sheet title={`Prescription #${rx.number}`} onClose={onClose} wide>
      <div id="rx-print" className="rounded-2xl bg-white p-6 text-[13.5px] leading-relaxed text-slate-900">
        <header className="grid grid-cols-2 gap-4 border-b-2 border-slate-800 pb-3">
          <div>
            <p className="text-[length:calc(17px*var(--ts))] font-bold">{p.name}</p>
            <p>{p.qualifications.join(", ")}</p>
            {p.registration_no && (
              <p>
                Reg. no. {p.registration_no}
                {p.council ? `, ${p.council}` : ""}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-[length:calc(15px*var(--ts))] font-semibold">{p.clinic_name}</p>
            <p>{p.address}</p>
            <p>Phone {p.phone}</p>
            <p>Emergency {p.emergency_phone}</p>
          </div>
        </header>
        <div className="flex flex-wrap justify-between gap-2 border-b border-slate-300 py-2">
          <span>
            <b>{rx.patient.name}</b> · #{rx.patient.number}
            {rx.patient.age != null ? ` · ${rx.patient.age} y` : ""}
            {rx.patient.sex ? ` · ${rx.patient.sex}` : ""}
          </span>
          <span>{shortDate(rx.created_at)}</span>
        </div>
        {rx.diagnosis && (
          <p className="pt-2">
            <b>Diagnosis:</b> {rx.diagnosis}
          </p>
        )}
        <p className="pt-3 text-[length:calc(22px*var(--hs))] font-bold italic">℞</p>
        <ol className="list-decimal pl-5">
          {rx.items.map((i) => (
            <li key={i.id} className="py-1">
              <b>{i.generic.toUpperCase()}</b>
              {i.brand ? ` (${i.brand})` : ""} {[i.strength, i.form].filter(Boolean).join(" ")}
              <br />
              {i.dose}
              {i.days ? ` × ${i.days} days` : ""}
              {i.timing ? ` · ${TIMING[i.timing]}` : ""}
              {i.instructions ? ` · ${i.instructions}` : ""}
            </li>
          ))}
        </ol>
        {rx.advice && (
          <p className="pt-3">
            <b>Advice:</b> {rx.advice}
          </p>
        )}
        {rx.next_visit && (
          <p>
            <b>Next visit:</b> {shortDate(rx.next_visit)}
          </p>
        )}
        <p className="pt-10 text-right">
          {rx.signature?.status === "signed" ? `Digitally signed by ${rx.signature.signer_name ?? p.name}` : "Signature"}
          <br />
          <b>{p.name}</b>
        </p>
      </div>
      <div className="mt-4 flex gap-2">
        <Button onClick={() => window.print()}>
          <Printer className="size-4" strokeWidth={1.75} /> Print
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Sheet>
  );
}
