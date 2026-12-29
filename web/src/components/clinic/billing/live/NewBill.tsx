"use client";

import { Search, Trash2 } from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import { Button, IconButton } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { billing, lineGstPaise, MODE, toPaise, type Bill, type Mode } from "@/lib/api/billing";
import { inr, inrPaise, patients, shortDate, type PatientListItem, type S } from "@/lib/api/patients";

type Line = { key: string; label: string; fee: number; qty: number; discount: number; gst: number; write: S["BillLineWrite"] };
const DISCOUNTS = ["returning", "family", "senior", "staff", "camp", "plan_package", "goodwill", "other"] as const;
const DISCOUNT_LABEL: Record<(typeof DISCOUNTS)[number], string> = { returning: "Returning patient", family: "Family", senior: "Senior citizen", staff: "Staff", camp: "Dental camp", plan_package: "Plan package", goodwill: "Goodwill", other: "Other" };

/**
 * A new bill (POST /bills): pick the patient, add work that's done on their plans (billable) or items from the price
 * list, an optional discount with its reason, and take the first payment at the same time if they pay now.
 */
export function NewBill({ clinicId, patient: fixed, canOneOff, onClose, onSaved }: { clinicId: string; patient?: { id: string; full_name: string }; canOneOff: boolean; onClose: () => void; onSaved: (b: Bill) => void }) {
  const [patient, setPatient] = useState(fixed ?? null);
  const setup = useLoad(() => billing.setup(clinicId));
  const [billable, setBillable] = useState<S["Billable"][]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [price, setPrice] = useState("");
  const [reason, setReason] = useState<(typeof DISCOUNTS)[number] | "">("");
  const [payNow, setPayNow] = useState(true);
  const [mode, setMode] = useState<Mode | null>(null); // tapped every time, so cash is never filed as UPI
  const [paid, setPaid] = useState("");
  const { busy, err, setErr, run } = useRun();

  useEffect(() => {
    if (!patient) return;
    let live = true;
    billing.billable(clinicId, patient.id).then((b) => live && setBillable(b), () => live && setBillable([]));
    return () => void (live = false);
  }, [clinicId, patient]);

  const gross = lines.reduce((n, l) => n + l.fee * l.qty, 0);
  const discount = lines.reduce((n, l) => n + l.discount, 0);
  const gst = lines.reduce((n, l) => n + lineGstPaise(l.fee, l.qty, l.discount, l.gst), 0);
  const total = (gross - discount) * 100 + gst;
  // ponytail: plan work takes the GST rate of the price-list item with the same name; his server matches by treatment code
  const rateFor = (name: string) => setup.data?.prices.find((p) => p.name.toLowerCase() === name.toLowerCase())?.gst_rate ?? 0;
  const add = (l: Line) => setLines((x) => (x.some((y) => y.key === l.key) ? x : [...x, l]));
  const set = (k: string, patch: Partial<Line>) => setLines((x) => x.map((l) => (l.key === k ? { ...l, ...patch } : l)));

  const save = () => {
    if (!patient) return setErr("Choose the patient.");
    if (!lines.length) return setErr("Add at least one item.");
    if (discount > 0 && !reason) return setErr("Choose why there's a discount.");
    // an amount typed in: taken with the bill; left empty: the whole bill, GST included, once the backend has priced it
    const payment = payNow && paid.trim() ? toPaise(paid) : null;
    if (payNow && paid.trim() && !payment) return setErr("Enter the amount paid now in rupees.");
    if (payNow && !mode) return setErr("Choose how the patient paid.");
    void run(async () => {
      let bill = await billing.create(clinicId, {
        patient_id: patient.id,
        lines: lines.map((l) => ({ ...l.write, qty: l.qty, discount: l.discount })),
        discount_reason: discount > 0 ? (reason as (typeof DISCOUNTS)[number]) : null,
        payment: payment && mode ? { amount_paise: payment, mode } : null,
      });
      if (payNow && mode && !payment && bill.balance_paise > 0) bill = await billing.pay(clinicId, bill.id, { amount_paise: bill.balance_paise, mode });
      onSaved(bill);
    });
  };

  return (
    <Sheet title={patient ? `New bill · ${patient.full_name}` : "New bill"} onClose={onClose} wide dirty={lines.length > 0 || !!paid}>
      <div className="flex flex-col gap-3.5">
        {!fixed && <PatientPick clinicId={clinicId} value={patient} onChange={(p) => (setPatient(p), setLines([]))} />}

        {patient && billable.length > 0 && (
          <div>
            <p className="mb-1.5 text-[14px] text-ink-2">Done and not billed yet</p>
            <div className="flex flex-wrap gap-1.5">
              {billable.map((b) => (
                <button
                  key={b.plan_item_id}
                  type="button"
                  onClick={() => add({ key: `plan-${b.plan_item_id}`, label: `${b.treatment}${b.tooth ? ` · ${b.tooth}` : ""}`, fee: b.fee, qty: b.qty, discount: b.discount ?? 0, gst: rateFor(b.treatment), write: { plan_item_id: b.plan_item_id, qty: b.qty, discount: 0 } })}
                  disabled={lines.some((l) => l.key === `plan-${b.plan_item_id}`)}
                  className="rounded-full border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent-soft)] px-3 py-1.5 text-[13.5px] text-ink disabled:opacity-40"
                >
                  + {b.treatment}
                  {b.tooth ? ` ${b.tooth}` : ""} · {inr(b.fee)} <span className="text-ink-3">({shortDate(b.done_at)})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {patient && (
          <div className="flex gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">From the price list</span>
              <select className={fieldCls} value={price} onChange={(e) => setPrice(e.target.value)}>
                <option value="">{!setup.data ? "Loading prices…" : setup.data.prices.some((p) => p.active) ? "Add from the price list" : "No price list yet: the owner adds it under Billing › Price list"}</option>
                {setup.data?.prices
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {inr(p.fee)}
                      {p.gst_rate ? ` + GST ${p.gst_rate}%` : ""}
                    </option>
                  ))}
              </select>
            </label>
            <Button
              variant="secondary"
              disabled={!price}
              onClick={() => {
                const p = setup.data?.prices.find((x) => x.id === price);
                if (p) add({ key: `price-${p.id}-${Date.now()}`, label: p.name, fee: p.fee, qty: 1, discount: 0, gst: p.gst_rate ?? 0, write: { price_id: p.id, qty: 1, discount: 0 } });
                setPrice("");
              }}
            >
              Add
            </Button>
          </div>
        )}
        {patient && canOneOff && <OneOff onAdd={(label, fee) => add({ key: `one-${Date.now()}`, label, fee, qty: 1, discount: 0, gst: 0, write: { description: label, fee, qty: 1, discount: 0 } })} />}

        {lines.length > 0 && (
          <ul className="flex flex-col gap-2">
            {lines.map((l) => (
              <li key={l.key} className="grid grid-cols-[minmax(0,1fr)_56px_96px_36px] items-center gap-2 rounded-2xl border border-line p-2.5 text-[14px]">
                <span className="min-w-0 pl-1">
                  <span className="block truncate text-ink">{l.label}</span>
                  <span className="block text-[12.5px] text-ink-3">{inr(l.fee)} each</span>
                </span>
                <input aria-label={`Quantity of ${l.label}`} type="number" min={1} max={32} className={`${fieldCls} h-9 px-2`} value={l.qty} onChange={(e) => set(l.key, { qty: Math.max(1, Number(e.target.value) || 1) })} />
                <input aria-label={`Discount on ${l.label} in rupees`} placeholder="Discount" type="number" min={0} className={`${fieldCls} h-9 px-2`} value={l.discount || ""} onChange={(e) => set(l.key, { discount: Math.min(l.fee * l.qty, Math.max(0, Number(e.target.value) || 0)) })} />
                <IconButton label={`Remove ${l.label}`} onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))}>
                  <Trash2 className="size-4" strokeWidth={1.75} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}

        {discount > 0 && (
          <Field label="Why the discount" hint={setup.data && !setup.data.can_manage ? `The front desk can give up to ${setup.data.settings.desk_discount_cap}% of a bill` : undefined}>
            <select className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
              <option value="">Choose</option>
              {DISCOUNTS.map((d) => (
                <option key={d} value={d}>
                  {DISCOUNT_LABEL[d]}
                </option>
              ))}
            </select>
          </Field>
        )}

        {lines.length > 0 && (
          <div className="flex items-baseline justify-between gap-3 rounded-2xl border border-line bg-[var(--surface-glass)] px-4 py-3">
            <span className="min-w-0">
              <span className="block text-[14.5px] font-medium text-ink">Patient pays</span>
              {(gst > 0 || discount > 0) && (
                <span className="block text-[13px] tabular-nums text-ink-3">
                  {inr(gross - discount)}
                  {gst ? ` + ${inrPaise(gst)} GST` : ""}
                  {discount ? ` · after ${inr(discount)} off` : ""}
                </span>
              )}
            </span>
            <span className="text-[length:calc(22px*var(--hs))] font-semibold tabular-nums text-ink">{inrPaise(total)}</span>
          </div>
        )}

        {lines.length > 0 && (
          <fieldset className="grid gap-2.5">
            <label className="flex items-center gap-2.5 text-[14.5px] text-ink">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={payNow} onChange={(e) => setPayNow(e.target.checked)} /> Patient is paying now
            </label>
            {payNow && (
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Amount (₹)" hint={`Leave empty to take the full ${inrPaise(total)}`}>
                  <input className={`${fieldCls} w-40 tabular-nums`} inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="Full amount" />
                </Field>
                <div className="flex flex-wrap gap-1.5 pb-1" role="group" aria-label="Paid by">
                  {(["upi", "cash", "card", "advance"] as Mode[]).map((m) => (
                    <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-full border px-3 py-1.5 text-[13.5px] ${mode === m ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
                      {MODE[m]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </fieldset>
        )}

        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Create bill"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function OneOff({ onAdd }: { onAdd: (label: string, fee: number) => void }) {
  const [label, setLabel] = useState("");
  const [fee, setFee] = useState("");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_7rem_auto] gap-2">
      <input aria-label="One-off charge" className={fieldCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Or a one-off charge" />
      <input aria-label="Its fee in rupees" className={fieldCls} type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} placeholder="₹" />
      <Button
        variant="secondary"
        disabled={!label.trim() || !fee}
        onClick={() => {
          onAdd(label.trim(), Math.round(Number(fee)));
          setLabel("");
          setFee("");
        }}
      >
        Add
      </Button>
    </div>
  );
}

export function PatientPick({ clinicId, value, onChange }: { clinicId: string; value: { id: string; full_name: string } | null; onChange: (p: { id: string; full_name: string } | null) => void }) {
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q.trim());
  const [hits, setHits] = useState<PatientListItem[]>([]);
  useEffect(() => {
    if (dq.length < 2) return;
    let live = true;
    patients.list(clinicId, { q: dq, limit: 6 }).then((r) => live && setHits(r.items), () => live && setHits([]));
    return () => void (live = false);
  }, [clinicId, dq]);
  if (value)
    return (
      <div className="flex items-center justify-between rounded-2xl border border-line px-4 py-3 text-[length:calc(15px*var(--ts))]">
        <span className="text-ink">{value.full_name}</span>
        <button type="button" className="text-[13.5px] text-ink-3 hover:text-ink" onClick={() => onChange(null)}>
          Change
        </button>
      </div>
    );
  const shown = dq.length < 2 ? [] : hits;
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-[22px] size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
      <input aria-label="Patient" autoFocus className={`${fieldCls} pl-11`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient name, phone or number" />
      {shown.length > 0 && (
        <ul className="mt-1.5 overflow-hidden rounded-2xl border border-line-strong bg-[var(--surface-elevated)]">
          {shown.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onChange(p)} className="flex w-full justify-between gap-3 px-4 py-2.5 text-left text-[14.5px] hover:bg-[var(--surface-glass)]">
                <span className="text-ink">{p.full_name}</span>
                <span className="text-[13px] text-ink-3">
                  #{p.number} · {p.phone}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
