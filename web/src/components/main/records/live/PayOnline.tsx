"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { ErrorLine } from "@/components/clinic/patients/live/ui";
import { money, myRecords, type PayStatus } from "@/lib/api/myRecords";

const CHECKOUT_JS = "https://checkout.razorpay.com/v1/checkout.js";
type RzpResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type Rzp = { open: () => void; on: (event: string, cb: (e: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => Rzp;
  }
}

const loadCheckout = () =>
  window.Razorpay
    ? Promise.resolve()
    : new Promise<void>((resolve, reject) => {
        const s = document.createElement("script");
        s.src = CHECKOUT_JS;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error("Couldn't load the payment window. Check your connection and try again."));
        document.body.appendChild(s);
      });

/**
 * Pay a bill, in full or in part, by UPI, card or netbanking. The checkout is the clinic's own Razorpay account, so the
 * money goes to the clinic; the bill marks itself paid once Razorpay confirms (the webhook also records it).
 */
export function PayOnline({ billId, balancePaise, clinicName, onPaid }: { billId: string; balancePaise: number; clinicName: string; onPaid: (s: PayStatus) => void }) {
  const [open, setOpen] = useState(false);
  const [part, setPart] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const amount = part ? Math.round(Number(part) * 100) : balancePaise;

  const pay = async () => {
    setErr("");
    if (!(amount > 0 && amount <= balancePaise)) return setErr(`Enter an amount up to ${money(balancePaise)}.`);
    setBusy(true);
    try {
      const co = await myRecords.pay(billId, part ? amount : undefined);
      // the backend's log provider: no real payment window in local and test setups
      if (co.key === "rzp_test_log") throw new Error("Online payments are in test mode here, so there's no real payment window.");
      await loadCheckout();
      if (!window.Razorpay) throw new Error("Couldn't open the payment window.");
      const rzp = new window.Razorpay({
        key: co.key,
        account_id: co.account_id,
        order_id: co.order_id,
        amount: co.amount_paise,
        currency: co.currency,
        name: co.clinic_name,
        description: co.description,
        prefill: co.prefill_contact ? { contact: co.prefill_contact } : {},
        handler: async (r: RzpResponse) => {
          try {
            onPaid(await myRecords.confirm(co.online_payment_id, { order_id: r.razorpay_order_id, payment_id: r.razorpay_payment_id, signature: r.razorpay_signature }));
            setOpen(false);
          } catch (e) {
            setErr(`${(e as Error).message} If money left your account, the bill updates within a few minutes.`);
          } finally {
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", (e) => setErr(e.error?.description ?? "The payment didn't go through. Try again."));
      rzp.open();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  if (!open)
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        Pay {money(balancePaise)}
      </Button>
    );
  return (
    <div className="flex w-full flex-col gap-3 rounded-2xl border border-line p-4">
      <p className="text-[14px] text-ink-2">Pay {clinicName} by UPI, card or netbanking. The money goes to the clinic, and the receipt appears here.</p>
      <div className="max-w-[16rem]">
        <Field label="Amount (₹)" hint="Leave it empty to pay everything due">
          <input inputMode="decimal" value={part} placeholder={`${balancePaise / 100}`} onChange={(e) => setPart(e.target.value.replace(/[^\d.]/g, ""))} className={`${fieldCls} tabular-nums`} />
        </Field>
      </div>
      <ErrorLine>{err}</ErrorLine>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => void pay()}>
          {busy ? "Opening…" : `Pay ${money(amount > 0 ? amount : balancePaise)}`}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      <p className="flex items-center gap-1.5 text-[12.5px] text-ink-3">
        <Lock aria-hidden className="size-3.5" strokeWidth={2} /> Secured by Razorpay. FMD never sees your card details or UPI PIN.
      </p>
    </div>
  );
}
