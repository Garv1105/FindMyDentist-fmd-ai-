"use client";

import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import Link from "@/components/Link";
import { useState } from "react";
import { NewBill } from "@/components/clinic/billing/live/NewBill";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { billing, MODE, toPaise } from "@/lib/api/billing";
import { inrPaise, patients, shortDate, type Advance, type PayMode } from "@/lib/api/patients";
import { ErrorLine, h3, row, sub, useLoad, useRun } from "./ui";

const ENTRY: Record<Advance["entries"][number]["kind"], string> = { deposit: "Deposit", applied: "Used on a bill", from_credit: "From a credit note", refunded: "Refunded" };
const MODES: PayMode[] = ["upi", "cash", "card", "bank"];

/** The patient's money: their bills (GET /bills?patient_id), and their advance (deposit, use, refund). */
export function MoneyTab({ clinicId, patientId, patientName, base, say }: { clinicId: string; patientId: string; patientName: string; base: string; say: (m: string) => void }) {
  const bills = useLoad(() => billing.bills(clinicId, { patient_id: patientId }));
  const adv = useLoad(() => patients.advance(clinicId, patientId));
  const [sheet, setSheet] = useState<"deposit" | "refund" | "bill" | null>(null);

  return (
    <>
      <ErrorLine>{bills.err || adv.err}</ErrorLine>
      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-2`}>
          Bills
          {bills.data && (
            <span className={`${sub} ml-auto`}>
              {bills.data.items.filter((b) => b.balance_paise > 0 && b.status === "open").length
                ? `${inrPaise(bills.data.items.reduce((n, b) => n + (b.status === "open" ? b.balance_paise : 0), 0))} due`
                : "Nothing due"}
            </span>
          )}
          <Button size="sm" onClick={() => setSheet("bill")}>
            New bill
          </Button>
        </h3>
        {!bills.data ? (
          <div className="h-[120px] motion-safe:animate-pulse" />
        ) : bills.data.items.length === 0 ? (
          <Empty title="No bills yet" />
        ) : (
          <ul>
            {bills.data.items.map((b) => (
              <li key={b.id}>
                <Link href={`${base}/billing?bill=${b.id}`} className={`${row} hover:bg-[var(--surface-glass)]`}>
                  <span className="min-w-0">
                    <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                      {b.invoice_number || `Bill #${b.number}`} · {inrPaise(b.total_paise)}
                    </span>
                    <span className="block text-[13px] text-ink-3">
                      {shortDate(b.created_at)} · {b.lines.map((l) => l.description).join(", ")}
                    </span>
                  </span>
                  <Tag tone={b.status === "void" ? "muted" : b.balance_paise > 0 ? "warn" : "ok"}>{b.status === "void" ? "Void" : b.balance_paise > 0 ? `${inrPaise(b.balance_paise)} due` : "Paid"}</Tag>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-3`}>
          Advance
          <span className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={!adv.data?.balance_paise} onClick={() => setSheet("refund")}>
              Refund
            </Button>
            <Button size="sm" onClick={() => setSheet("deposit")}>
              Take advance
            </Button>
          </span>
        </h3>
        {!adv.data ? (
          <div className="h-[120px] motion-safe:animate-pulse" />
        ) : (
          <>
            <div className="mb-3 flex items-center gap-3 rounded-2xl border border-line bg-[var(--surface-glass)] px-4 py-3.5">
              <Wallet className="size-5 text-[var(--accent)]" strokeWidth={1.75} />
              <span className="text-[13.5px] text-ink-3">Balance</span>
              <span className="ml-auto text-[length:calc(22px*var(--hs))] font-semibold tabular-nums text-ink">{inrPaise(adv.data.balance_paise)}</span>
            </div>
            {adv.data.entries.length === 0 ? (
              <p className="text-[14px] text-ink-3">No advance taken. An advance is used automatically on this patient&apos;s next bills.</p>
            ) : (
              <ul>
                {adv.data.entries.map((e) => {
                  const out = e.kind === "applied" || e.kind === "refunded";
                  return (
                    <li key={e.id} className={row}>
                      <span className="flex min-w-0 items-center gap-3">
                        {out ? <ArrowUpRight className="size-4 shrink-0 text-ink-3" strokeWidth={2} /> : <ArrowDownLeft className="size-4 shrink-0 text-[var(--tone-ok)]" strokeWidth={2} />}
                        <span className="min-w-0">
                          <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                            {ENTRY[e.kind]}
                            {e.mode ? ` · ${MODE[e.mode]}` : ""}
                            {e.bill_invoice_number ? ` · ${e.bill_invoice_number}` : ""}
                          </span>
                          <span className="block text-[13px] text-ink-3">
                            {shortDate(e.created_at)} · {e.created_by_name}
                            {e.receipt_number ? ` · receipt ${e.receipt_number}` : ""}
                            {e.note ? ` · ${e.note}` : ""}
                          </span>
                        </span>
                      </span>
                      <span className={`tabular-nums text-[length:calc(15px*var(--ts))] ${out ? "text-ink-2" : "text-[var(--tone-ok)]"}`}>
                        {out ? "−" : "+"}
                        {inrPaise(e.amount_paise)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </Panel>
      {sheet === "bill" && (
        <NewBill
          clinicId={clinicId}
          patient={{ id: patientId, full_name: patientName }}
          canOneOff={false}
          onClose={() => setSheet(null)}
          onSaved={(b) => {
            setSheet(null);
            void bills.reload();
            void adv.reload();
            say(`${b.invoice_number || `Bill #${b.number}`} created: ${inrPaise(b.total_paise)}${b.balance_paise ? `, ${inrPaise(b.balance_paise)} due` : ", paid in full"}.`);
          }}
        />
      )}
      {(sheet === "deposit" || sheet === "refund") && adv.data && (
        <AdvanceSheet
          refund={sheet === "refund"}
          max={adv.data.balance_paise}
          onClose={() => setSheet(null)}
          onSave={async (b) => {
            adv.setData(sheet === "refund" ? await patients.refund(clinicId, patientId, b) : await patients.deposit(clinicId, patientId, b));
            setSheet(null);
            say(sheet === "refund" ? `Refunded ${inrPaise(b.amount_paise)}.` : `Advance of ${inrPaise(b.amount_paise)} taken. Receipt saved.`);
          }}
        />
      )}
    </>
  );
}

function AdvanceSheet({ refund, max, onClose, onSave }: { refund: boolean; max: number; onClose: () => void; onSave: (b: { amount_paise: number; mode: "upi" | "cash" | "card" | "bank"; reference: string | null; note: string | null }) => Promise<void> }) {
  const [amount, setAmount] = useState(refund ? String(max / 100) : "");
  const [mode, setMode] = useState<"upi" | "cash" | "card" | "bank" | null>(null);
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const { busy, err, setErr, run } = useRun();
  return (
    <Sheet title={refund ? "Refund advance" : "Take an advance"} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          const p = toPaise(amount);
          if (!p) return setErr("Enter an amount in rupees.");
          if (refund && p > max) return setErr(`The most you can refund is ${inrPaise(max)}.`);
          if (!mode) return setErr(refund ? "Choose how the refund is paid." : "Choose how the patient paid.");
          void run(() => onSave({ amount_paise: p, mode, reference: ref.trim() || null, note: note.trim() || null }));
        }}
      >
        <Field label="Amount (₹)" hint={refund ? `Balance ${inrPaise(max)}` : "Used first on this patient's next bills"}>
          <input className={`${fieldCls} text-[length:calc(17px*var(--ts))] tabular-nums`} inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={refund ? "Refund by" : "Paid by"}>
          {MODES.map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m as typeof mode)} className={`rounded-full border px-3.5 py-1.5 text-[14px] ${mode === m ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {MODE[m]}
            </button>
          ))}
        </div>
        {mode !== "cash" && (
          <Field label="Reference (optional)" hint="UPI or card transaction ID">
            <input className={fieldCls} value={ref} onChange={(e) => setRef(e.target.value)} />
          </Field>
        )}
        <Field label="Note (optional)">
          <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={refund ? "e.g. Treatment not taken" : "e.g. For the crown"} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : refund ? "Refund" : "Take advance"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
