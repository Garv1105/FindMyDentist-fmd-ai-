"use client";

import { FlaskConical, Plus, ScanLine, Upload } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink, Empty, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { patients, shortDate, type S, type Test } from "@/lib/api/patients";
import { ErrorLine, h3, row, useLoad, useRun } from "./ui";

export const TEST_STATUS: Record<Test["status"], [string, Tone]> = {
  ordered: ["Ordered", "accent"],
  in_progress: ["In progress", "warn"],
  result_in: ["Result in, to review", "bad"],
  reviewed: ["Reviewed", "ok"],
  cancelled: ["Cancelled", "muted"],
};
const STEPS: Test["status"][] = ["ordered", "in_progress", "result_in", "reviewed"];

/** Investigations: order an X-ray or lab test, follow it, attach the result and review it (/patients/{id}/tests). */
export function TestsTab({ clinicId, patientId, say }: { clinicId: string; patientId: string; say: (m: string) => void }) {
  const tests = useLoad(() => patients.tests(clinicId, patientId));
  const [ordering, setOrdering] = useState(false);
  const [open, setOpen] = useState<Test | null>(null);
  const swap = (t: Test) => (tests.setData((l) => l?.map((x) => (x.id === t.id ? t : x)) ?? [t]), setOpen(t));

  if (!tests.data) return tests.err ? <ErrorLine>{tests.err}</ErrorLine> : <Panel className="h-[220px] motion-safe:animate-pulse" />;
  return (
    <>
      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-2`}>
          Tests and X-rays
          <Button size="sm" onClick={() => setOrdering(true)}>
            <Plus className="size-4" strokeWidth={2} /> Order
          </Button>
        </h3>
        {tests.data.length === 0 ? (
          <Empty title="No tests ordered" hint="Order an OPG, IOPA, CBCT or a lab test; its result lands here and in Files." />
        ) : (
          <ul>
            {tests.data.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setOpen(t)} className={`${row} w-full text-left hover:bg-[var(--surface-glass)]`}>
                  <span className="flex min-w-0 items-center gap-3">
                    {t.category === "imaging" ? <ScanLine className="size-5 shrink-0 text-ink-3" strokeWidth={1.5} /> : <FlaskConical className="size-5 shrink-0 text-ink-3" strokeWidth={1.5} />}
                    <span className="min-w-0">
                      <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                        {t.name}
                        {t.teeth.length ? <span className="text-ink-3"> · {t.teeth.join(", ")}</span> : null}
                      </span>
                      <span className="block text-[13px] text-ink-3">
                        {shortDate(t.created_at)} · {t.ordered_by_name} · {t.place === "outside" ? (t.lab_name ? `at ${t.lab_name}` : "outside lab") : "in clinic"}
                      </span>
                    </span>
                  </span>
                  <Tag tone={TEST_STATUS[t.status][1]}>{TEST_STATUS[t.status][0]}</Tag>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {ordering && (
        <OrderSheet
          clinicId={clinicId}
          onClose={() => setOrdering(false)}
          onSave={async (b) => {
            const t = await patients.orderTest(clinicId, patientId, b);
            tests.setData((l) => [t, ...(l ?? [])]);
            setOrdering(false);
            say(`${t.name} ordered.`);
          }}
        />
      )}
      {open && <TestSheet clinicId={clinicId} patientId={patientId} test={open} onClose={() => setOpen(null)} onChange={swap} say={say} />}
    </>
  );
}

function OrderSheet({ clinicId, onClose, onSave }: { clinicId: string; onClose: () => void; onSave: (b: S["TestOrder"]) => Promise<void> }) {
  const catalog = useLoad(() => patients.testCatalog(clinicId));
  const [code, setCode] = useState("");
  const [teeth, setTeeth] = useState("");
  const [place, setPlace] = useState<"in_clinic" | "outside">("in_clinic");
  const [lab, setLab] = useState("");
  const [question, setQuestion] = useState("");
  const [instructions, setInstructions] = useState("");
  const { busy, err, setErr, run } = useRun();
  const pick = catalog.data?.find((c) => c.code === code);
  return (
    <Sheet title="Order a test" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pick) return setErr("Choose a test.");
          const list = teeth.split(/[\s,]+/).filter(Boolean);
          if (pick.teeth === "needed" && !list.length) return setErr(`${pick.name} needs the teeth it's for.`);
          void run(() => onSave({ code, teeth: list, place, lab_name: place === "outside" ? lab.trim() || null : null, clinical_question: question.trim() || null, patient_instructions: instructions.trim() || null }));
        }}
      >
        <Field label="Test">
          <select className={fieldCls} value={code} onChange={(e) => (setCode(e.target.value), setPlace(catalog.data?.find((c) => c.code === e.target.value)?.in_clinic ? "in_clinic" : "outside"))}>
            <option value="">{catalog.data ? "Choose" : "Loading…"}</option>
            {(["imaging", "lab", "chairside", "other"] as const).map((cat) => {
              const list = catalog.data?.filter((c) => c.category === cat) ?? [];
              return list.length ? (
                <optgroup key={cat} label={{ imaging: "Imaging", lab: "Lab", chairside: "Chairside", other: "Other" }[cat]}>
                  {list.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </Field>
        {pick && pick.teeth !== "none" && (
          <Field label={pick.teeth === "needed" ? "Teeth" : "Teeth (optional)"} hint="FDI numbers, for example 36 37">
            <input className={fieldCls} inputMode="numeric" value={teeth} onChange={(e) => setTeeth(e.target.value)} />
          </Field>
        )}
        <fieldset className="flex gap-2">
          <legend className="mb-1.5 text-[14px] text-ink-2">Where</legend>
          {(
            [
              ["in_clinic", "In the clinic"],
              ["outside", "Outside lab or centre"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={place === k} onClick={() => setPlace(k)} className={`rounded-full border px-3.5 py-1.5 text-[14px] ${place === k ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {l}
            </button>
          ))}
        </fieldset>
        {place === "outside" && (
          <Field label="Lab or centre (optional)">
            <input className={fieldCls} value={lab} onChange={(e) => setLab(e.target.value)} />
          </Field>
        )}
        <Field label="Clinical question (optional)" hint="What you want the test to answer">
          <input className={fieldCls} value={question} onChange={(e) => setQuestion(e.target.value)} />
        </Field>
        <Field label="For the patient (optional)" hint="Shown in their FMD app, e.g. fasting needed">
          <input className={fieldCls} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Ordering…" : "Order test"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function TestSheet({ clinicId, patientId, test: t, onClose, onChange, say }: { clinicId: string; patientId: string; test: Test; onClose: () => void; onChange: (t: Test) => void; say: (m: string) => void }) {
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const { busy, err, run } = useRun();
  const at = STEPS.indexOf(t.status);
  const go = (fn: () => Promise<Test>, msg: string) => run(async () => (onChange(await fn()), say(msg)));
  return (
    <Sheet title={t.name} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {t.status !== "cancelled" && (
          <ol className="grid grid-cols-4 gap-1.5" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} className="grid gap-1.5">
                <span className={`h-1.5 rounded-full ${i <= at ? "bg-[var(--accent)]" : "bg-[var(--surface-glass)]"}`} />
                <span className={`text-[12px] ${i <= at ? "text-ink" : "text-ink-3"}`} aria-current={i === at ? "step" : undefined}>
                  {TEST_STATUS[s][0].replace(", to review", "")}
                </span>
              </li>
            ))}
          </ol>
        )}
        <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[14.5px]">
          {(
            [
              ["Ordered", `${shortDate(t.created_at)} by ${t.ordered_by_name}`],
              ["Teeth", t.teeth.join(", ")],
              ["Where", t.place === "outside" ? t.lab_name || "Outside lab" : "In the clinic"],
              ["Question", t.clinical_question],
              ["For patient", t.patient_instructions],
              ["Result", t.result_at && shortDate(t.result_at)],
              ["Reviewed", t.reviewed_at && `${shortDate(t.reviewed_at)} by ${t.reviewed_by_name}`],
              ["Review note", t.review_note],
              ["Cancelled", t.cancelled_at && shortDate(t.cancelled_at)],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ink-3">{k}</dt>
                <dd className="text-ink">{v}</dd>
              </div>
            ))}
        </dl>
        {t.result_document_id && (
          <ButtonLink href={patients.docUrl(clinicId, patientId, t.result_document_id)} target="_blank" variant="secondary" size="sm" className="self-start">
            Open result
          </ButtonLink>
        )}
        <ErrorLine>{err}</ErrorLine>
        {t.status === "ordered" && (
          <Button variant="secondary" disabled={busy} onClick={() => go(() => patients.testProgress(clinicId, patientId, t.id, t.lab_name ?? undefined), "Marked in progress.")}>
            Mark in progress
          </Button>
        )}
        {(t.status === "ordered" || t.status === "in_progress") && (
          <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-full bg-[var(--button-primary)] px-4 py-2 text-[14px] font-semibold text-[var(--button-primary-fg)]">
            <Upload className="size-4" strokeWidth={2} /> {busy ? "Uploading…" : "Attach result"}
            <input
              type="file"
              accept="image/*,application/pdf,.dcm"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void go(() => patients.testResult(clinicId, patientId, t.id, f), "Result attached. Review it to close the test.");
              }}
            />
          </label>
        )}
        {t.status === "result_in" && (
          <div className="grid gap-2.5">
            <Field label="Review note (optional)">
              <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Periapical radiolucency 36, RCT advised" />
            </Field>
            <Button disabled={busy} onClick={() => go(() => patients.testReview(clinicId, patientId, t.id, note.trim()), "Result reviewed.")}>
              Mark reviewed
            </Button>
          </div>
        )}
        {(t.status === "ordered" || t.status === "in_progress") &&
          (cancelling ? (
            <div className="grid gap-2.5">
              <Field label="Why cancel?">
                <input className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <Button variant="secondary" disabled={busy || reason.trim().length < 3} onClick={() => go(() => patients.testCancel(clinicId, patientId, t.id, reason.trim()), "Test cancelled.")}>
                Cancel the test
              </Button>
            </div>
          ) : (
            <button type="button" className="w-fit text-[13.5px] text-ink-2 hover:text-ink" onClick={() => setCancelling(true)}>
              Cancel this test
            </button>
          ))}
      </div>
    </Sheet>
  );
}
