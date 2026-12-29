"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, useRun } from "@/components/clinic/patients/live/ui";
import { billing } from "@/lib/api/billing";
import type { S } from "@/lib/api/patients";

type Row = S["PriceWrite"] & { key: string };
const GST = [0, 5, 12, 18] as const;

/** The owner's price list (PUT /billing/prices). His API replaces the list by name, so every field read is sent back. */
/** GSTIN on the bills and the largest discount the front desk may give (PUT /billing/settings, owner). */
function BillSettings({ clinicId, settings, onSaved }: { clinicId: string; settings: S["BillingSettings"]; onSaved: (s: S["BillingSetup"]) => void }) {
  const [gstin, setGstin] = useState(settings.gstin ?? "");
  const [cap, setCap] = useState(String(settings.desk_discount_cap));
  const [done, setDone] = useState(false);
  const { busy, err, run } = useRun();
  return (
    <form
      className="flex flex-wrap items-end gap-2 border-b border-line pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        setDone(false);
        void run(async () => (onSaved(await billing.setSettings(clinicId, { gstin: gstin.trim().toUpperCase() || null, desk_discount_cap: Math.min(100, Math.max(0, Math.round(Number(cap) || 0))) })), setDone(true)));
      }}
    >
      <div className="min-w-48 flex-1">
        <Field label="GSTIN on bills (optional)">
          <input className={`${fieldCls} uppercase tabular-nums`} maxLength={15} value={gstin} onChange={(e) => (setGstin(e.target.value), setDone(false))} placeholder="29ABCDE1234F1Z5" />
        </Field>
      </div>
      <div className="w-40">
        <Field label="Desk discount limit">
          <input className={`${fieldCls} tabular-nums`} type="number" min={0} max={100} value={cap} onChange={(e) => (setCap(e.target.value), setDone(false))} aria-describedby="cap-unit" />
        </Field>
      </div>
      <span id="cap-unit" className="pb-3 text-[14px] text-ink-3">% of a bill</span>
      <Button type="submit" variant="secondary" size="sm" disabled={busy} className="mb-1.5">
        {busy ? "Saving…" : done ? "Saved" : "Save"}
      </Button>
      <div className="w-full">
        <ErrorLine>{err}</ErrorLine>
      </div>
    </form>
  );
}

export function PriceList({ clinicId, prices, settings, onClose, onSaved, onSettings }: { clinicId: string; prices: S["PriceRead"][]; settings: S["BillingSettings"]; onClose: () => void; onSaved: (s: S["BillingSetup"]) => void; onSettings: (s: S["BillingSetup"]) => void }) {
  const [rows, setRows] = useState<Row[]>(() => prices.map(({ id, lab_cost, gst_rate, ...p }) => ({ ...p, key: id, lab_cost: lab_cost ?? 0, gst_rate: gst_rate as Row["gst_rate"] })));
  const { busy, err, setErr, run } = useRun();
  const set = (k: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === k ? { ...x, ...patch } : x)));
  return (
    <Sheet title="Price list and bill settings" onClose={onClose} wide>
      <div className="flex flex-col gap-3">
        <BillSettings clinicId={clinicId} settings={settings} onSaved={onSettings} />
        <p className="text-[14px] text-ink-2">Fees in rupees, before GST. Bills already made keep their own fees. A treatment used on a bill is switched off rather than removed.</p>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_5.5rem_3.5rem] gap-2 px-1 text-[12.5px] text-ink-3">
          <span>Treatment</span>
          <span>Fee (₹)</span>
          <span>GST</span>
          <span className="text-center">On</span>
        </div>
        <ul className="flex max-h-[52vh] flex-col gap-2 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.key} className={`grid grid-cols-[minmax(0,1fr)_6.5rem_5.5rem_3.5rem] items-center gap-2 ${r.active ? "" : "opacity-55"}`}>
              <input aria-label="Treatment" className={fieldCls} value={r.name} onChange={(e) => set(r.key, { name: e.target.value })} />
              <input aria-label={`Fee for ${r.name || "this treatment"}`} className={`${fieldCls} tabular-nums`} type="number" min={0} value={r.fee} onChange={(e) => set(r.key, { fee: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
              <select aria-label={`GST on ${r.name || "this treatment"}`} className={fieldCls} value={r.gst_rate} onChange={(e) => set(r.key, { gst_rate: Number(e.target.value) as Row["gst_rate"] })}>
                {GST.map((g) => (
                  <option key={g} value={g}>
                    {g}%
                  </option>
                ))}
              </select>
              <input aria-label={`${r.name || "This treatment"} is on the list`} type="checkbox" className="size-4 justify-self-center accent-[var(--accent)]" checked={r.active} onChange={(e) => set(r.key, { active: e.target.checked })} />
            </li>
          ))}
        </ul>
        <Button variant="secondary" size="sm" className="self-start" onClick={() => setRows((r) => [...r, { key: `new-${Date.now()}`, name: "", fee: 0, gst_rate: 0, active: true, needs_tooth: false, needs_surfaces: false, lab_cost: 0 }])}>
          <Plus className="size-4" strokeWidth={2} /> Add a treatment
        </Button>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button
            disabled={busy}
            onClick={() => {
              const list = rows.filter((r) => r.name.trim());
              const names = list.map((r) => r.name.trim().toLowerCase());
              if (list.some((r) => r.name.trim().length < 2)) return setErr("Each treatment needs a name of at least 2 letters.");
              if (new Set(names).size !== names.length) return setErr("Each treatment can be on the list once.");
              void run(async () => onSaved(await billing.setPrices(clinicId, list.map((r) => { const p: Partial<Row> = { ...r, name: r.name.trim() }; delete p.key; return p as S["PriceWrite"]; }))));
            }}
          >
            {busy ? "Saving…" : "Save price list"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
