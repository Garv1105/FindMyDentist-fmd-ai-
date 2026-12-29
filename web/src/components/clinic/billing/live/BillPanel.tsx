"use client";

import { Ban, Link2, Printer, QrCode, ReceiptText, Undo2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, ReasonSheet, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { billing, MODE, toPaise, type Bill, type Mode, type Online } from "@/lib/api/billing";
import { inrPaise, shortDate } from "@/lib/api/patients";

const DISCOUNT: Record<string, string> = { returning: "Returning patient", family: "Family", senior: "Senior citizen", staff: "Staff", camp: "Dental camp", plan_package: "Plan package", goodwill: "Goodwill", other: "Other" };
export const billTag = (b: Bill) => (b.status === "void" ? (["muted", "Void"] as const) : b.balance_paise > 0 ? (["warn", `${inrPaise(b.balance_paise)} due`] as const) : (["ok", "Paid"] as const));
const PAY_MODES: Mode[] = ["upi", "cash", "card", "bank", "insurance", "emi", "advance"];

/** One bill: lines with GST, payments, credit notes, and what can be done next (pay, link, QR, credit, void, receipt). */
export function BillPanel({ clinicId, bill, canVoid, canCollectOnline, onChange, say }: { clinicId: string; bill: Bill; canVoid: boolean; canCollectOnline: boolean; onChange: (b: Bill) => void; say: (m: string) => void }) {
  const [sheet, setSheet] = useState<"pay" | "credit" | "void" | "online" | "receipt" | null>(null);
  const [tone, label] = billTag(bill);
  const open = bill.status === "open" && bill.balance_paise > 0;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span>
          <span className="block text-[13px] text-ink-3">{bill.invoice_number || `Bill #${bill.number}`}</span>
          <span className="block text-[length:calc(19px*var(--hs))] font-medium text-ink">{bill.patient_name}</span>
          <span className="block text-[13px] text-ink-3">
            #{bill.patient_number} · {shortDate(bill.created_at)} · {bill.created_by_name}
          </span>
        </span>
        <Tag tone={tone}>{label}</Tag>
      </div>

      <table className="w-full text-left text-[14.5px]">
        <tbody>
          {bill.lines.map((l, i) => (
            <tr key={i} className="border-b border-line text-ink">
              <td className="py-2 pr-2">
                {l.description}
                {l.tooth ? <span className="text-ink-3"> · {l.tooth}</span> : null}
                {l.qty > 1 ? <span className="text-ink-3"> × {l.qty}</span> : null}
                {l.gst_rate > 0 && <span className="block text-[12px] text-ink-3">GST {l.gst_rate}%</span>}
              </td>
              <td className="py-2 text-right tabular-nums">{inrPaise(l.amount_paise)}</td>
            </tr>
          ))}
          {bill.discount_paise > 0 && (
            <tr className="border-b border-line text-ink-3">
              <td className="py-2">Discount{bill.discount_reason ? ` (${DISCOUNT[bill.discount_reason]?.toLowerCase()})` : ""}</td>
              <td className="py-2 text-right tabular-nums">−{inrPaise(bill.discount_paise)}</td>
            </tr>
          )}
          {bill.gst_paise > 0 && (
            <tr className="border-b border-line text-ink-3">
              <td className="py-2">GST</td>
              <td className="py-2 text-right tabular-nums">{inrPaise(bill.gst_paise)}</td>
            </tr>
          )}
          <tr className="font-semibold text-ink">
            <td className="py-2.5">Total</td>
            <td className="py-2.5 text-right tabular-nums">{inrPaise(bill.total_paise)}</td>
          </tr>
        </tbody>
      </table>

      {(bill.payments.length > 0 || (bill.credit_notes?.length ?? 0) > 0) && (
        <ul className="rounded-2xl border border-line">
          {bill.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 border-t border-line px-3.5 py-2.5 text-[14px] first:border-0">
              <span className="min-w-0">
                <span className="block text-ink">
                  {MODE[p.mode]}
                  {p.reference ? <span className="text-ink-3"> · {p.reference}</span> : null}
                </span>
                <span className="block text-[12.5px] text-ink-3">
                  {shortDate(p.received_at)} · {p.received_by_name}
                  {p.receipt_number ? ` · ${p.receipt_number}` : ""}
                </span>
              </span>
              <span className="tabular-nums text-[var(--tone-ok)]">{inrPaise(p.amount_paise)}</span>
            </li>
          ))}
          {bill.credit_notes?.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 border-t border-line px-3.5 py-2.5 text-[14px] first:border-0">
              <span className="min-w-0">
                <span className="block text-ink">Credit note {c.number}</span>
                <span className="block text-[12.5px] text-ink-3">
                  {shortDate(c.created_at)} · {c.reason}
                  {c.refund_paise ? ` · refunded ${inrPaise(c.refund_paise)}${c.refund_mode ? ` by ${c.refund_mode === "advance" ? "advance" : MODE[c.refund_mode]}` : ""}` : ""}
                </span>
              </span>
              <span className="tabular-nums text-ink-2">−{inrPaise(c.amount_paise)}</span>
            </li>
          ))}
        </ul>
      )}
      {bill.status === "void" && bill.void_reason && <p className="text-[13.5px] text-ink-3">Voided: {bill.void_reason}</p>}

      <div className="flex flex-wrap gap-2">
        {open && (
          <Button size="sm" onClick={() => setSheet("pay")}>
            <Wallet className="size-4" strokeWidth={1.75} /> Take payment
          </Button>
        )}
        {open && canCollectOnline && (
          <Button size="sm" variant="secondary" onClick={() => setSheet("online")}>
            <Link2 className="size-4" strokeWidth={1.75} /> Pay online
          </Button>
        )}
        {bill.status !== "void" && (
          <Button size="sm" variant="secondary" onClick={() => setSheet("receipt")}>
            <Printer className="size-4" strokeWidth={1.75} /> Receipt
          </Button>
        )}
        {bill.status !== "void" && bill.paid_paise > 0 && (
          <Button size="sm" variant="secondary" onClick={() => setSheet("credit")}>
            <Undo2 className="size-4" strokeWidth={1.75} /> Credit note
          </Button>
        )}
        {canVoid && bill.status === "open" && bill.paid_paise === 0 && (
          <Button size="sm" variant="secondary" onClick={() => setSheet("void")}>
            <Ban className="size-4" strokeWidth={1.75} /> Void
          </Button>
        )}
      </div>

      {sheet === "pay" && (
        <PaySheet
          bill={bill}
          onClose={() => setSheet(null)}
          onSave={async (b) => {
            onChange(await billing.pay(clinicId, bill.id, b));
            setSheet(null);
            say(`${inrPaise(b.amount_paise)} received by ${MODE[b.mode]}.`);
          }}
        />
      )}
      {sheet === "credit" && (
        <CreditSheet
          clinicId={clinicId}
          bill={bill}
          onClose={() => setSheet(null)}
          onSave={async (b) => {
            onChange(await billing.creditNote(clinicId, bill.id, b));
            setSheet(null);
            say(`Credit note for ${inrPaise(b.amount_paise)} issued.`);
          }}
        />
      )}
      {sheet === "void" && (
        <ReasonSheet
          title={`Void ${bill.invoice_number || `bill #${bill.number}`}?`}
          label="Reason"
          hint="Kept on record. Voids are for bills raised by mistake; use a credit note for refunds."
          action="Void bill"
          onClose={() => setSheet(null)}
          onSave={async (reason) => {
            onChange(await billing.void(clinicId, bill.id, reason));
            setSheet(null);
            say("Bill voided. The reason is kept on record.");
          }}
        />
      )}
      {sheet === "online" && <OnlineSheet clinicId={clinicId} bill={bill} onClose={() => setSheet(null)} say={say} />}
      {sheet === "receipt" && <ReceiptSheet clinicId={clinicId} billId={bill.id} onClose={() => setSheet(null)} />}
    </div>
  );
}

function PaySheet({ bill, onClose, onSave }: { bill: Bill; onClose: () => void; onSave: (b: { amount_paise: number; mode: Mode; reference: string | null }) => Promise<void> }) {
  const [amount, setAmount] = useState(String(bill.balance_paise / 100));
  const [mode, setMode] = useState<Mode | null>(null); // tapped every time, so cash is never filed as UPI
  const [ref, setRef] = useState("");
  const { busy, err, setErr, run } = useRun();
  return (
    <Sheet title={`Take payment · ${bill.patient_name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          const p = toPaise(amount);
          if (!p) return setErr("Enter an amount in rupees.");
          if (p > bill.balance_paise) return setErr(`The balance is ${inrPaise(bill.balance_paise)}.`);
          if (!mode) return setErr("Choose how the patient paid.");
          void run(() => onSave({ amount_paise: p, mode, reference: ref.trim() || null }));
        }}
      >
        <Field label="Amount (₹)" hint={`Balance ${inrPaise(bill.balance_paise)}`}>
          <input className={`${fieldCls} text-[length:calc(17px*var(--ts))] tabular-nums`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Paid by">
          {PAY_MODES.map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-full border px-3.5 py-1.5 text-[14px] ${mode === m ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {MODE[m]}
            </button>
          ))}
        </div>
        {mode && mode !== "cash" && mode !== "advance" && (
          <Field label="Reference (optional)" hint="UPI, card or bank transaction ID">
            <input className={fieldCls} value={ref} onChange={(e) => setRef(e.target.value)} />
          </Field>
        )}
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save payment"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function CreditSheet({ clinicId, bill, onClose, onSave }: { clinicId: string; bill: Bill; onClose: () => void; onSave: (b: { amount_paise: number; reason: string; refund_mode: "cash" | "upi" | "bank" | "card" | "advance" | null; refund_reference: string | null; refund_to_original: boolean }) => Promise<void> }) {
  const most = bill.paid_paise - (bill.credited_paise ?? 0);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState<"none" | "original" | "cash" | "upi" | "bank" | "card" | "advance">("advance");
  const online = useLoad(() => billing.online(clinicId, bill.id).catch(() => []));
  const paidOnline = !!online.data?.some((o) => o.status === "paid");
  const [ref, setRef] = useState("");
  const { busy, err, setErr, run } = useRun();
  return (
    <Sheet title="Credit note" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          const p = toPaise(amount);
          if (!p) return setErr("Enter an amount in rupees.");
          if (p > most) return setErr(`At most ${inrPaise(most)} can be credited on this bill.`);
          void run(() => onSave({ amount_paise: p, reason: reason.trim(), refund_mode: refund === "none" || refund === "original" ? null : refund, refund_reference: ref.trim() || null, refund_to_original: refund === "original" }));
        }}
      >
        <p className="text-[14px] text-ink-2">A credit note reduces a paid bill, with GST adjusted. The original bill stays as it was.</p>
        <Field label="Amount (₹)" hint={`Up to ${inrPaise(most)}`}>
          <input className={`${fieldCls} tabular-nums`} inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Reason">
          <input className={fieldCls} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Crown not fitted, procedure cancelled" />
        </Field>
        <Field label="Give the money back">
          <select className={fieldCls} value={refund} onChange={(e) => setRefund(e.target.value as typeof refund)}>
            <option value="advance">Keep as advance for later visits</option>
            {paidOnline && <option value="original">Back to the card or UPI they paid online with</option>}
            <option value="upi">Refund by UPI</option>
            <option value="cash">Refund in cash</option>
            <option value="card">Refund to card</option>
            <option value="bank">Refund by bank transfer</option>
            <option value="none">No refund</option>
          </select>
        </Field>
        {refund !== "none" && refund !== "advance" && refund !== "cash" && refund !== "original" && (
          <Field label="Refund reference (optional)">
            <input className={fieldCls} value={ref} onChange={(e) => setRef(e.target.value)} />
          </Field>
        )}
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Issue credit note"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

const ONLINE: Record<Online["status"], [string, "ok" | "warn" | "bad" | "muted"]> = { created: ["Waiting", "warn"], paid: ["Paid", "ok"], failed: ["Failed", "bad"], cancelled: ["Cancelled", "muted"], expired: ["Expired", "muted"] };

/** Payment link by SMS and email, or a UPI QR for the counter (Razorpay, the clinic's own account). */
function OnlineSheet({ clinicId, bill, onClose, say }: { clinicId: string; bill: Bill; onClose: () => void; say: (m: string) => void }) {
  const list = useLoad(() => billing.online(clinicId, bill.id));
  const [qr, setQr] = useState<Online | null>(null);
  const { busy, err, run } = useRun();
  // while the patient scans, check every few seconds so "Paid" shows on screen
  const waiting = qr?.status === "created" ? qr.id : null;
  const reload = list.reload;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      billing.onlineStatus(clinicId, waiting).then((o) => {
        if (o.status === "created") return;
        setQr(o);
        void reload();
        if (o.status === "paid") say(`Received ${inrPaise(o.amount_paise)} by UPI.`);
      }, () => {});
    }, 4000);
    return () => clearInterval(t);
  }, [waiting, clinicId, reload, say]);
  return (
    <Sheet title={`Pay online · ${inrPaise(bill.balance_paise)}`} onClose={onClose}>
      <div className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={busy} onClick={() => run(async () => (list.setData(await billing.link(clinicId, bill.id, { channels: ["sms", "email"], expire_hours: 48 })), say("Payment link sent to the patient.")))}>
            <Link2 className="size-4" strokeWidth={1.75} /> Send link
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => run(async () => setQr(await billing.qr(clinicId, bill.id)))}>
            <QrCode className="size-4" strokeWidth={1.75} /> Show QR
          </Button>
        </div>
        {qr && qr.status !== "created" && (
          <p role="status" className="rounded-2xl border border-line px-4 py-3 text-center text-[14.5px] text-ink">
            {qr.status === "paid" ? `Paid ${inrPaise(qr.amount_paise)}. The bill is updated.` : `This QR is ${ONLINE[qr.status][0].toLowerCase()}. Show a new one to try again.`}
          </p>
        )}
        {qr?.url && qr.status === "created" && (
          <div className="grid place-items-center gap-2 rounded-2xl border border-line bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- Razorpay's QR image, shown as is */}
            <img src={qr.url} alt={`UPI QR for ${inrPaise(qr.amount_paise)}`} className="size-56" />
            <span className="text-[13px] text-slate-600">Scan with any UPI app · {inrPaise(qr.amount_paise)}</span>
          </div>
        )}
        <ErrorLine>{err || list.err}</ErrorLine>
        {list.data && list.data.length > 0 && (
          <ul className="rounded-2xl border border-line">
            {list.data.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 border-t border-line px-3.5 py-2.5 text-[14px] first:border-0">
                <span className="min-w-0">
                  <span className="block text-ink">
                    {o.channel === "qr" ? "QR" : o.channel === "link" ? "Link" : "FMD app"} · {inrPaise(o.amount_paise)}
                  </span>
                  <span className="block text-[12.5px] text-ink-3">
                    {shortDate(o.created_at)}
                    {o.sent_via.length ? ` · sent by ${o.sent_via.join(" and ")}` : ""}
                    {o.status === "created" ? ` · until ${shortDate(o.expires_at)}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <Tag tone={ONLINE[o.status][1]}>{ONLINE[o.status][0]}</Tag>
                  {o.status === "created" && (
                    <button type="button" className="text-[13px] text-ink-3 hover:text-ink" onClick={() => run(async () => list.setData(await billing.cancelOnline(clinicId, bill.id, o.id)))}>
                      Cancel
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-[13px] text-ink-3">The money goes to the clinic&apos;s own account. The bill updates by itself once the patient pays.</p>
      </div>
    </Sheet>
  );
}

function ReceiptSheet({ clinicId, billId, onClose }: { clinicId: string; billId: string; onClose: () => void }) {
  const r = useLoad(() => billing.receipt(clinicId, billId));
  return (
    <Sheet title="Receipt" onClose={onClose} wide>
      {!r.data ? (
        r.err ? <ErrorLine>{r.err}</ErrorLine> : <Panel className="h-[300px] motion-safe:animate-pulse" />
      ) : (
        <>
          <div id="rx-print" className="rounded-2xl bg-white p-6 text-[13.5px] leading-relaxed text-slate-900">
            <header className="flex flex-wrap justify-between gap-3 border-b-2 border-slate-800 pb-3">
              <div>
                <p className="text-[length:calc(17px*var(--ts))] font-bold">{r.data.clinic.name}</p>
                <p>{r.data.clinic.address}</p>
                {r.data.clinic.phone && <p>Phone {r.data.clinic.phone}</p>}
                {r.data.clinic.gstin && <p>GSTIN {r.data.clinic.gstin}</p>}
              </div>
              <div className="text-right">
                <p className="flex items-center justify-end gap-1.5 text-[length:calc(15px*var(--ts))] font-semibold">
                  <ReceiptText className="size-4" /> {r.data.bill.invoice_number || `Bill #${r.data.bill.number}`}
                </p>
                <p>{shortDate(r.data.bill.created_at)}</p>
                <p>
                  {r.data.bill.patient_name} · #{r.data.bill.patient_number}
                </p>
              </div>
            </header>
            <table className="mt-3 w-full">
              <tbody>
                {r.data.bill.lines.map((l, i) => (
                  <tr key={i} className="border-b border-slate-200">
                    <td className="py-1.5">
                      {l.description}
                      {l.tooth ? ` (${l.tooth})` : ""}
                      {l.qty > 1 ? ` × ${l.qty}` : ""}
                      {l.gst_rate ? ` · GST ${l.gst_rate}%` : ""}
                    </td>
                    <td className="py-1.5 text-right">{inrPaise(l.amount_paise)}</td>
                  </tr>
                ))}
                {r.data.bill.discount_paise > 0 && (
                  <tr>
                    <td className="py-1.5">Discount</td>
                    <td className="py-1.5 text-right">−{inrPaise(r.data.bill.discount_paise)}</td>
                  </tr>
                )}
                <tr className="font-bold">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right">{inrPaise(r.data.bill.total_paise)}</td>
                </tr>
                <tr>
                  <td>Paid</td>
                  <td className="text-right">{inrPaise(r.data.bill.paid_paise)}</td>
                </tr>
                {r.data.bill.balance_paise > 0 && (
                  <tr className="font-semibold">
                    <td>Balance due</td>
                    <td className="text-right">{inrPaise(r.data.bill.balance_paise)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PrintButtons onClose={onClose} />
        </>
      )}
    </Sheet>
  );
}

/** Prints only #rx-print (globals.css), the same way as a prescription. */
function PrintButtons({ onClose }: { onClose: () => void }) {
  return (
    <div className="mt-4 flex gap-2">
      <Button
        onClick={() => {
          document.body.classList.add("printing-rx");
          window.print();
          document.body.classList.remove("printing-rx");
        }}
      >
        <Printer className="size-4" strokeWidth={1.75} /> Print
      </Button>
      <Button variant="secondary" onClick={onClose}>
        Close
      </Button>
    </div>
  );
}
