"use client";

import { Check, PenLine, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Empty, IconButton, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { inr, patients, shortDate, type Plan, type PlanItem, type S } from "@/lib/api/patients";
import { ErrorLine, h3, sub, useLoad, useRun } from "./ui";

const STATUS: Record<Plan["status"], [string, Tone]> = {
  draft: ["Draft", "muted"],
  proposed: ["Waiting for the patient", "warn"],
  accepted: ["Accepted", "ok"],
  partially_accepted: ["Partly accepted", "ok"],
  declined: ["Declined", "bad"],
  deferred: ["Deferred", "muted"],
  superseded: ["Replaced", "muted"],
  completed: ["Completed", "accent"],
};
const ITEM: Record<NonNullable<PlanItem["status"]>, [string, Tone]> = {
  proposed: ["Proposed", "muted"],
  planned: ["Planned", "accent"],
  in_progress: ["In progress", "warn"],
  done: ["Done", "ok"],
  cancelled: ["Cancelled", "muted"],
};
const REASONS: [NonNullable<S["PlanDecision"]["reason"]>, string][] = [
  ["cost", "Cost"],
  ["second_opinion", "Wants a second opinion"],
  ["not_urgent", "Doesn't feel urgent"],
  ["fear", "Anxious about treatment"],
  ["time", "No time now"],
  ["other", "Other"],
];

/** Treatment plans: GET/POST /plans, present, decision, item done, and consent signed on the clinic's tablet. */
export function PlansTab({ clinicId, patientId, patientName, say }: { clinicId: string; patientId: string; patientName: string; say: (m: string) => void }) {
  const plans = useLoad(() => patients.plans(clinicId, patientId));
  const [creating, setCreating] = useState(false);
  const [deciding, setDeciding] = useState<{ plan: Plan; how: "decline" | "defer" } | null>(null);
  const [signing, setSigning] = useState<Plan | null>(null);
  const [done, setDone] = useState<{ plan: Plan; item: PlanItem } | null>(null);
  const act = useRun();
  const swap = (p: Plan) => plans.setData((list) => list?.map((x) => (x.id === p.id ? p : x)) ?? [p]);

  if (!plans.data) return plans.err ? <ErrorLine>{plans.err}</ErrorLine> : <Panel className="h-[300px] motion-safe:animate-pulse" />;
  const live = plans.data.filter((p) => p.status !== "superseded");
  return (
    <>
      <ErrorLine>{act.err}</ErrorLine>
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="size-4" strokeWidth={2} /> New plan
        </Button>
      </div>
      {live.length === 0 ? (
        <Panel className="p-5">
          <Empty title="No treatment plans" hint="Plan the work, present it, and the patient accepts here or in their FMD app." />
        </Panel>
      ) : (
        live.map((p) => (
          <Panel as="section" key={p.id} className="p-4 sm:p-5">
            <h3 className={`${h3} mb-3`}>
              <span className="flex flex-wrap items-center gap-2">
                {p.name || `Treatment plan`} <span className={sub}>{p.code || `#${p.number}`}</span>
                <Tag tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Tag>
              </span>
              {p.replaces_number && <span className={sub}>Replaces plan #{p.replaces_number}</span>}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-[14.5px]">
                <thead>
                  <tr className="border-b border-line text-[13px] text-ink-3">
                    <th className="py-2 pr-3 font-medium">Procedure</th>
                    <th className="py-2 pr-3 font-medium">Tooth</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 text-right font-medium">Fee</th>
                    <th className="w-10 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {p.items.map((it) => {
                    const st = ITEM[it.status ?? "proposed"];
                    const canDo = (p.status === "accepted" || p.status === "partially_accepted") && (it.status === "planned" || it.status === "in_progress");
                    return (
                      <tr key={it.id} className={`border-b border-line text-ink ${it.status === "cancelled" ? "opacity-50" : ""}`}>
                        <td className="py-2.5 pr-3">
                          {it.treatment}
                          {it.qty > 1 ? ` × ${it.qty}` : ""}
                          {it.option && <span className="ml-1.5 text-[12.5px] text-ink-3">Option {it.option}</span>}
                          {it.done_at && <span className="block text-[12.5px] text-ink-3">Done {shortDate(it.done_at)}{it.done_by_name ? ` · ${it.done_by_name}` : ""}</span>}
                        </td>
                        <td className="py-2.5 pr-3">
                          {it.tooth ?? "—"}
                          {it.surfaces?.length ? <span className="text-ink-3"> {it.surfaces.join("")}</span> : null}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Tag tone={st[1]}>{st[0]}</Tag>
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{inr(it.price ?? it.qty * it.fee - (it.discount ?? 0))}</td>
                        <td className="py-1.5 text-right">
                          {canDo && (
                            <IconButton label={`Mark ${it.treatment} done`} onClick={() => setDone({ plan: p, item: it })}>
                              <Check className="size-4" strokeWidth={2} />
                            </IconButton>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {p.discount > 0 && (
                    <tr className="border-b border-line text-ink-3">
                      <td className="py-2.5 pr-3" colSpan={3}>
                        Discount
                      </td>
                      <td className="py-2.5 pr-3 text-right">−{inr(p.discount)}</td>
                      <td />
                    </tr>
                  )}
                  <tr className="font-semibold text-ink">
                    <td className="py-2.5 pr-3" colSpan={3}>
                      Total{p.totals && p.totals.insurer > 0 ? <span className="ml-2 text-[13px] font-normal text-ink-3">insurer {inr(p.totals.insurer)} · patient {inr(p.totals.patient)}</span> : null}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{inr(p.total)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
            {p.totals && p.totals.done > 0 && (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-glass)]" role="progressbar" aria-valuemin={0} aria-valuemax={p.totals.price} aria-valuenow={p.totals.done} aria-label="Work done">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.min(100, (p.totals.done / Math.max(1, p.totals.price)) * 100)}%` }} />
                </div>
                <p className="mt-1 text-[13px] text-ink-3">
                  {inr(p.totals.done)} done · {inr(p.totals.open)} still to do
                </p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {p.consent ? (
                <span className="text-[13.5px] text-ink-3">
                  Consent signed by {p.consent.signed_name} on {shortDate(p.consent.signed_at)} ({p.consent.channel === "app" ? "FMD app" : "clinic tablet"})
                </span>
              ) : p.decided_name ? (
                <span className="text-[13.5px] text-ink-3">
                  {STATUS[p.status][0]} by {p.decided_name}
                  {p.decided_at ? ` on ${shortDate(p.decided_at)}` : ""}
                  {p.decline_reason ? ` · ${REASONS.find((r) => r[0] === p.decline_reason)?.[1]}` : ""}
                </span>
              ) : (
                <span className="text-[13.5px] text-ink-3">An estimate, not a final bill</span>
              )}
              <span className="ml-auto flex flex-wrap gap-2">
                {p.status === "draft" && (
                  <Button size="sm" disabled={act.busy} onClick={() => act.run(async () => (swap(await patients.present(clinicId, patientId, p.id)), say("Plan sent to the patient's FMD app.")))}>
                    Present to patient
                  </Button>
                )}
                {(p.status === "accepted" || p.status === "partially_accepted") && !p.consent && (
                  <Button size="sm" onClick={() => setSigning(p)}>
                    <PenLine className="size-4" strokeWidth={1.75} /> Sign consent
                  </Button>
                )}
                {p.status === "proposed" && (
                  <>
                    <Button size="sm" onClick={() => setSigning(p)}>
                      <PenLine className="size-4" strokeWidth={1.75} /> Accept and sign
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setDeciding({ plan: p, how: "defer" })}>
                      Later
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setDeciding({ plan: p, how: "decline" })}>
                      Declined
                    </Button>
                  </>
                )}
              </span>
            </div>
            {p.notice && <p className="mt-2 text-[13.5px] text-[var(--accent)]">{p.notice}</p>}
          </Panel>
        ))
      )}

      {creating && (
        <NewPlanSheet
          clinicId={clinicId}
          onClose={() => setCreating(false)}
          onSave={async (body) => {
            const p = await patients.addPlan(clinicId, patientId, body);
            setCreating(false);
            plans.setData((l) => [p, ...(l ?? [])]);
            say(body.draft ? "Plan saved as a draft." : "Plan saved and presented.");
          }}
        />
      )}
      {deciding && (
        <DecideSheet
          how={deciding.how}
          onClose={() => setDeciding(null)}
          onSave={async (reason) => {
            swap(await patients.decide(clinicId, patientId, deciding.plan.id, { decision: deciding.how, reason }));
            setDeciding(null);
            say(deciding.how === "defer" ? "Plan marked for later. A follow-up reminder can be set from Billing." : "Plan marked as declined.");
          }}
        />
      )}
      {signing && (
        <ConsentSheet
          clinicId={clinicId}
          patientId={patientId}
          plan={signing}
          name={patientName}
          onClose={() => setSigning(null)}
          onSigned={(p) => {
            swap(p);
            setSigning(null);
            say("Plan accepted. The signed consent is saved in Files.");
          }}
        />
      )}
      {done && (
        <DoneSheet
          item={done.item}
          onClose={() => setDone(null)}
          onSave={async (b) => {
            swap(await patients.itemDone(clinicId, patientId, done.plan.id, done.item.id, b));
            setDone(null);
            say(b.add_to_bill ? `${done.item.treatment} done and added to today's bill.` : `${done.item.treatment} marked done.`);
          }}
        />
      )}
    </>
  );
}

type Line = { treatment: string; treatment_code: string | null; tooth: string; qty: number; fee: number };

function NewPlanSheet({ clinicId, onClose, onSave }: { clinicId: string; onClose: () => void; onSave: (b: S["PlanCreate"]) => Promise<void> }) {
  const catalog = useLoad(() => patients.catalog(clinicId));
  const [name, setName] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [pick, setPick] = useState("");
  const [discount, setDiscount] = useState("");
  const { busy, err, setErr, run } = useRun();
  const total = lines.reduce((n, l) => n + l.qty * l.fee, 0) - (Number(discount) || 0);
  const add = () => {
    const t = catalog.data?.find((c) => c.name === pick);
    if (!t) return;
    setLines((l) => [...l, { treatment: t.name, treatment_code: t.code, tooth: "", qty: 1, fee: t.last_fee ?? t.fee_min ?? 0 }]);
    setPick("");
  };
  const set = (i: number, patch: Partial<Line>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const submit = (draft: boolean) => (e?: FormEvent) => {
    e?.preventDefault();
    if (!lines.length) return setErr("Add at least one procedure.");
    void run(() =>
      onSave({
        name: name.trim() || null,
        draft,
        discount: Number(discount) || 0,
        items: lines.map((l) => ({ treatment: l.treatment, treatment_code: l.treatment_code, tooth: l.tooth.trim() || null, qty: l.qty, fee: l.fee, discount: 0, phase: 1 })),
      }),
    );
  };
  return (
    <Sheet title="New treatment plan" onClose={onClose} wide>
      <form onSubmit={submit(false)} className="flex flex-col gap-3.5">
        <Field label="Plan name (optional)">
          <input className={fieldCls} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Root canal and crown, lower left" />
        </Field>
        <div className="flex gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Procedure</span>
            <input list="tx-catalog" className={fieldCls} value={pick} onChange={(e) => setPick(e.target.value)} placeholder={catalog.data ? "Search your treatments" : "Loading treatments…"} />
            <datalist id="tx-catalog">
              {catalog.data?.toSorted((a, b) => Number(b.offered) - Number(a.offered)).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.fee_min != null ? inr(c.fee_min) : ""}
                </option>
              ))}
            </datalist>
          </label>
          <Button type="button" variant="secondary" onClick={add} disabled={!pick}>
            Add
          </Button>
        </div>
        {lines.length > 0 && (
          <ul className="flex flex-col gap-2">
            {lines.map((l, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_64px_52px_96px_36px] items-center gap-2 rounded-2xl border border-line p-2.5 text-[14px]">
                <span className="truncate pl-1 text-ink">{l.treatment}</span>
                <input aria-label="Tooth" placeholder="Tooth" className={`${fieldCls} h-9 px-2`} value={l.tooth} onChange={(e) => set(i, { tooth: e.target.value.replace(/[^\d]/g, "").slice(0, 2) })} />
                <input aria-label="Quantity" type="number" min={1} max={32} className={`${fieldCls} h-9 px-2`} value={l.qty} onChange={(e) => set(i, { qty: Math.max(1, Number(e.target.value) || 1) })} />
                <input aria-label="Fee in rupees" type="number" min={0} className={`${fieldCls} h-9 px-2`} value={l.fee} onChange={(e) => set(i, { fee: Math.max(0, Number(e.target.value) || 0) })} />
                <IconButton label={`Remove ${l.treatment}`} onClick={() => setLines((x) => x.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" strokeWidth={1.75} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Discount (₹, optional)">
            <input className={fieldCls} type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </Field>
          <div className="flex items-end justify-end text-[length:calc(17px*var(--ts))] font-semibold text-ink">Total {inr(Math.max(0, total))}</div>
        </div>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save and present"}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => submit(true)()}>
            Save as draft
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function DecideSheet({ how, onClose, onSave }: { how: "decline" | "defer"; onClose: () => void; onSave: (r: S["PlanDecision"]["reason"]) => Promise<void> }) {
  const [reason, setReason] = useState<S["PlanDecision"]["reason"]>("cost");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={how === "defer" ? "Patient wants to wait" : "Patient declined"} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave(reason));
        }}
      >
        <Field label="Main reason">
          <select className={fieldCls} value={reason ?? ""} onChange={(e) => setReason(e.target.value as typeof reason)}>
            {REASONS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <p className="text-[13px] text-ink-3">The reason helps your follow-ups and reports. The patient doesn&apos;t see it.</p>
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

function DoneSheet({ item, onClose, onSave }: { item: PlanItem; onClose: () => void; onSave: (b: S["ItemDone"]) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [materials, setMaterials] = useState("");
  const [chart, setChart] = useState(true);
  const [bill, setBill] = useState(true);
  const { busy, err, run } = useRun();
  return (
    <Sheet title={`Done: ${item.treatment}${item.tooth ? ` · ${item.tooth}` : ""}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave({ note: note.trim() || null, materials: materials.trim() || null, chart, add_to_bill: bill }));
        }}
      >
        <Field label="What was done (optional)">
          <textarea className={`${fieldCls} h-auto min-h-[90px] py-3`} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Field label="Materials (optional)" hint="Brand, shade or batch, for the record">
          <input className={fieldCls} value={materials} onChange={(e) => setMaterials(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2.5 text-[14.5px] text-ink">
          <input type="checkbox" checked={chart} onChange={(e) => setChart(e.target.checked)} className="size-4 accent-[var(--accent)]" /> Update the chart
        </label>
        <label className="flex items-center gap-2.5 text-[14.5px] text-ink">
          <input type="checkbox" checked={bill} onChange={(e) => setBill(e.target.checked)} className="size-4 accent-[var(--accent)]" /> Add to today&apos;s bill
        </label>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Mark done"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/** The consent text from the backend, the patient's name, and a signature drawn on the clinic's tablet. */
function ConsentSheet({ clinicId, patientId, plan, name: initial, onClose, onSigned }: { clinicId: string; patientId: string; plan: Plan; name: string; onClose: () => void; onSigned: (p: Plan) => void }) {
  const text = useLoad(() => patients.consentText(clinicId, patientId, plan.id));
  const [name, setName] = useState(initial);
  const [sig, setSig] = useState<string | null>(null);
  const accepted = useRef(plan.status !== "proposed");
  const { busy, err, setErr, run } = useRun();
  return (
    <Sheet title={`Consent · ${plan.name || `plan #${plan.number}`}`} onClose={onClose} wide>
      <div className="flex flex-col gap-3.5">
        <div className="max-h-[38vh] overflow-y-auto whitespace-pre-line rounded-2xl border border-line bg-[var(--surface-glass)] p-4 text-[14.5px] leading-relaxed text-ink-2">
          {text.data ?? (text.err || "Loading the consent…")}
        </div>
        <p className="text-[13.5px] text-ink-3">Hand the tablet to the patient. They read the consent, type their name and sign below.</p>
        <Field label="Patient's full name">
          <input className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={200} />
        </Field>
        <SignaturePad onChange={setSig} />
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button
            disabled={busy || !text.data}
            onClick={() => {
              if (!sig) return setErr("Ask the patient to sign in the box.");
              if (name.trim().length < 2) return setErr("Type the patient's full name.");
              void run(async () => {
                // the backend takes consent only on an accepted plan: accept first (once), then sign
                if (!accepted.current) {
                  await patients.decide(clinicId, patientId, plan.id, { decision: "accept", by_name: name.trim() });
                  accepted.current = true;
                }
                onSigned(await patients.signConsent(clinicId, patientId, plan.id, { signed_name: name.trim(), signature: sig }));
              });
            }}
          >
            {busy ? "Saving…" : "Accept plan and save consent"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

/** Draw with a finger, pen or mouse. Exports a PNG data URL, which is what the backend checks. */
export function SignaturePad({ onChange }: { onChange: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = ref.current!;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const g = c.getContext("2d")!;
    g.scale(ratio, ratio);
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#111827"; // ink on the white pad in both themes
  }, []);
  /** Pointer → canvas units. The sheet may still be scaling in, so map from the drawn box to the layout box. */
  const at = (e: React.PointerEvent) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.offsetWidth) / r.width, ((e.clientY - r.top) * c.offsetHeight) / r.height] as const;
  };
  const clear = () => {
    const c = ref.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
    onChange(null);
  };
  return (
    <div>
      <div className="relative">
        <canvas
          ref={ref}
          aria-label="Signature box: sign here"
          role="img"
          className="h-[160px] w-full touch-none rounded-2xl border border-line-strong bg-white"
          onPointerDown={(e) => {
            drawing.current = true;
            ref.current!.setPointerCapture(e.pointerId);
            const g = ref.current!.getContext("2d")!;
            g.beginPath();
            g.moveTo(...at(e));
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const g = ref.current!.getContext("2d")!;
            g.lineTo(...at(e));
            g.stroke();
            if (empty) setEmpty(false);
          }}
          onPointerUp={() => {
            drawing.current = false;
            if (!empty) onChange(ref.current!.toDataURL("image/png"));
          }}
        />
        {empty && <span className="pointer-events-none absolute inset-0 grid place-items-center text-[14px] text-slate-400">Sign here</span>}
      </div>
      <button type="button" onClick={clear} className="mt-1.5 text-[13.5px] text-ink-2 hover:text-ink">
        Clear signature
      </button>
    </div>
  );
}
