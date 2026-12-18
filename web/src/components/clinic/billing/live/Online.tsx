"use client";

import { BadgeCheck, Landmark, PauseCircle, PlayCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Button, Empty, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, h3, row, sub, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { billing, type Account } from "@/lib/api/billing";
import { inrPaise, shortDate, type S } from "@/lib/api/patients";

const STATE: Record<NonNullable<Account["status"]>, [string, Tone, string]> = {
  none: ["Not set up", "muted", "Collect payments by link, QR or the FMD app, straight into the clinic's bank account."],
  created: ["Starting", "accent", "Your account is being created with Razorpay."],
  kyc_pending: ["KYC needed", "warn", "Razorpay needs a few documents before money can be paid out to you."],
  under_review: ["Under review", "accent", "Razorpay is checking your details. This usually takes 1 to 3 working days."],
  needs_clarification: ["Action needed", "bad", "Razorpay asked for more details. Refresh to see what's needed."],
  active: ["Active", "ok", "Payments go straight to the clinic's bank account."],
  suspended: ["Suspended", "bad", "Razorpay has paused this account. Contact FMD support."],
  rejected: ["Rejected", "bad", "Razorpay couldn't approve this account. Contact FMD support."],
};
const PAID: Record<S["OnlinePaymentRead"]["status"], [string, Tone]> = { created: ["Waiting", "warn"], paid: ["Paid", "ok"], failed: ["Failed", "bad"], cancelled: ["Cancelled", "muted"], expired: ["Expired", "muted"] };

/** Online payments as a Razorpay partner: the clinic's account, what patients paid online, and payouts to the bank. */
export function OnlinePayments({ clinicId, say }: { clinicId: string; say: (m: string) => void }) {
  const acct = useLoad(() => billing.account(clinicId));
  const paid = useLoad(() => billing.onlineList(clinicId, { days: 30 }));
  const payouts = useLoad(() => billing.payouts(clinicId));
  const [setup, setSetup] = useState(false);
  const act = useRun();

  if (!acct.data) return acct.err ? <ErrorLine>{acct.err}</ErrorLine> : <Panel className="h-[260px] motion-safe:animate-pulse" />;
  const a = acct.data;
  if (!a.enabled)
    return (
      <Panel className="p-5">
        <Empty title="Online payments aren't switched on yet" hint="FMD turns them on once its Razorpay partnership is live. Bills can still be paid in the clinic." />
      </Panel>
    );
  const [label, tone, line] = STATE[a.status ?? "none"];
  return (
    <>
      <ErrorLine>{act.err}</ErrorLine>
      <Panel as="section" className="fmd-jewel p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <span className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--accent-soft)]">
              <ShieldCheck className="size-5 text-[var(--accent)]" strokeWidth={1.75} />
            </span>
            <span>
              <span className="flex flex-wrap items-center gap-2 text-[length:calc(17px*var(--ts))] font-medium text-ink">
                Online payments <Tag tone={tone}>{a.paused ? "Paused" : label}</Tag>
              </span>
              <span className="mt-0.5 block max-w-[52ch] text-[14px] text-ink-2">{line}</span>
              {a.legal_name && (
                <span className="mt-1 block text-[13px] text-ink-3">
                  {a.legal_name}
                  {a.bank_last4 ? ` · bank ••${a.bank_last4}` : ""}
                  {a.ifsc ? ` · ${a.ifsc}` : ""}
                  {a.activated_at ? ` · active since ${shortDate(a.activated_at)}` : ""}
                </span>
              )}
            </span>
          </span>
          <span className="flex flex-wrap gap-2">
            {a.status === "none" && a.can_manage && <Button onClick={() => setSetup(true)}>Set up</Button>}
            {a.status && a.status !== "none" && a.status !== "active" && (
              <Button variant="secondary" size="sm" disabled={act.busy} onClick={() => act.run(async () => acct.setData(await billing.refreshAccount(clinicId)))}>
                <RefreshCw className="size-4" strokeWidth={1.75} /> Refresh
              </Button>
            )}
            {a.status === "active" && a.can_manage && (
              <Button
                variant="secondary"
                size="sm"
                disabled={act.busy}
                onClick={() => act.run(async () => (acct.setData(await billing.pauseAccount(clinicId, !a.paused)), say(a.paused ? "Online payments switched back on." : "Online payments paused.")))}
              >
                {a.paused ? <PlayCircle className="size-4" strokeWidth={1.75} /> : <PauseCircle className="size-4" strokeWidth={1.75} />} {a.paused ? "Resume" : "Pause"}
              </Button>
            )}
          </span>
        </div>
        {a.status !== "active" && a.pre_kyc_limit_paise ? (
          <p className="mt-3 text-[13.5px] text-ink-3">
            Before KYC you can collect up to {inrPaise(a.pre_kyc_limit_paise)} ({inrPaise(a.collected_before_kyc_paise ?? 0)} so far).
          </p>
        ) : null}
      </Panel>

      {paid.data && (
        <div className="grid grid-cols-2 gap-3">
          <Panel className="p-4 sm:p-5">
            <span className="block text-[13.5px] text-ink-3">Paid online, last 30 days</span>
            <span className="mt-1 block text-[length:calc(28px*var(--hs))] font-light tracking-[-0.03em] text-ink">{inrPaise(paid.data.paid_paise)}</span>
          </Panel>
          <Panel className="p-4 sm:p-5">
            <span className="block text-[13.5px] text-ink-3">Razorpay fees</span>
            <span className="mt-1 block text-[length:calc(28px*var(--hs))] font-light tracking-[-0.03em] text-ink">{inrPaise(paid.data.fees_paise)}</span>
          </Panel>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel as="section" className="p-4 sm:p-5">
          <h2 className={`${h3} mb-1`}>
            Payments <span className={sub}>Links, QR and the FMD app</span>
          </h2>
          {!paid.data || paid.data.items.length === 0 ? (
            <Empty title="No online payments yet" />
          ) : (
            <ul>
              {paid.data.items.map((o) => (
                <li key={o.id} className={row}>
                  <span className="min-w-0">
                    <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                      {o.patient_name ?? "Patient"} · {inrPaise(o.amount_paise)}
                    </span>
                    <span className="block text-[13px] text-ink-3">
                      {shortDate(o.paid_at ?? o.created_at)} · {o.channel === "qr" ? "QR" : o.channel === "link" ? "Link" : "FMD app"}
                      {o.bill_number ? ` · ${o.bill_number}` : ""}
                      {o.method ? ` · ${o.method}` : ""}
                      {o.failure_reason ? ` · ${o.failure_reason}` : ""}
                    </span>
                  </span>
                  <Tag tone={PAID[o.status][1]}>{PAID[o.status][0]}</Tag>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel as="section" className="self-start p-4 sm:p-5">
          <h2 className={`${h3} mb-1`}>
            Payouts <span className={sub}>To your bank</span>
          </h2>
          {!payouts.data || payouts.data.length === 0 ? (
            <Empty title="No payouts yet" />
          ) : (
            <ul>
              {payouts.data.map((p) => (
                <li key={p.id} className={row}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Landmark className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block text-[length:calc(15px*var(--ts))] tabular-nums text-ink">{inrPaise(p.amount_paise)}</span>
                      <span className="block truncate text-[12.5px] text-ink-3">
                        {shortDate(p.settled_at)}
                        {p.utr ? ` · UTR ${p.utr}` : ""}
                      </span>
                    </span>
                  </span>
                  <Tag tone={p.status === "processed" ? "ok" : "muted"}>{p.status}</Tag>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {setup && (
        <SetupSheet
          prefill={a.prefill ?? null}
          onClose={() => setSetup(false)}
          onSave={async (b) => {
            acct.setData(await billing.createAccount(clinicId, b));
            setSetup(false);
            say("Account created. Razorpay will check your details.");
          }}
        />
      )}
    </>
  );
}

const BUSINESS: [S["PaymentAccountCreate"]["business_type"], string][] = [
  ["individual", "Individual dentist"],
  ["proprietorship", "Proprietorship"],
  ["partnership", "Partnership"],
  ["llp", "LLP"],
  ["private_limited", "Private limited company"],
  ["public_limited", "Public limited company"],
  ["trust", "Trust"],
  ["society", "Society"],
];

function SetupSheet({ prefill, onClose, onSave }: { prefill: S["AccountPrefill"] | null; onClose: () => void; onSave: (b: S["PaymentAccountCreate"]) => Promise<void> }) {
  const [f, setF] = useState({ business_type: "proprietorship" as S["PaymentAccountCreate"]["business_type"], legal_name: prefill?.legal_name ?? "", pan: "", bank_account: "", bank_account_confirm: "", ifsc: "", beneficiary_name: prefill?.legal_name ?? "", contact_email: prefill?.contact_email ?? "", accept_terms: false });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const { busy, err, setErr, run } = useRun();
  return (
    <Sheet title="Set up online payments" onClose={onClose} wide>
      <form
        className="grid gap-3.5 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.bank_account !== f.bank_account_confirm) return setErr("The two account numbers don't match.");
          if (!f.accept_terms) return setErr("Accept the terms to continue.");
          void run(() => onSave({ ...f, accept_terms: true, pan: f.pan.toUpperCase(), ifsc: f.ifsc.toUpperCase() }));
        }}
      >
        <p className="flex items-start gap-2 text-[14px] text-ink-2 sm:col-span-2">
          <BadgeCheck className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
          FMD sets up a Razorpay account in the clinic&apos;s name. Money from patients goes to this bank account, not to FMD.
        </p>
        <Field label="Business type">
          <select className={fieldCls} value={f.business_type} onChange={set("business_type")}>
            {BUSINESS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Legal name" hint="As on PAN">
          <input className={fieldCls} required value={f.legal_name} onChange={set("legal_name")} />
        </Field>
        <Field label="PAN">
          <input className={`${fieldCls} uppercase`} required maxLength={10} pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]" value={f.pan} onChange={set("pan")} placeholder="ABCDE1234F" />
        </Field>
        <Field label="Email for Razorpay">
          <input className={fieldCls} required type="email" value={f.contact_email} onChange={set("contact_email")} />
        </Field>
        <Field label="Bank account number">
          <input className={fieldCls} required inputMode="numeric" autoComplete="off" value={f.bank_account} onChange={set("bank_account")} />
        </Field>
        <Field label="Account number again">
          <input className={fieldCls} required inputMode="numeric" autoComplete="off" value={f.bank_account_confirm} onChange={set("bank_account_confirm")} onPaste={(e) => e.preventDefault()} />
        </Field>
        <Field label="IFSC">
          <input className={`${fieldCls} uppercase`} required maxLength={11} pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" value={f.ifsc} onChange={set("ifsc")} placeholder="HDFC0001234" />
        </Field>
        <Field label="Account holder's name">
          <input className={fieldCls} required value={f.beneficiary_name} onChange={set("beneficiary_name")} />
        </Field>
        <label className="flex items-start gap-2.5 text-[14px] text-ink sm:col-span-2">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={f.accept_terms} onChange={(e) => setF({ ...f, accept_terms: e.target.checked })} />I agree to Razorpay&apos;s terms and to FMD sharing these details with Razorpay to set up the account.
        </label>
        <div className="sm:col-span-2">
          <ErrorLine>{err}</ErrorLine>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Sending…" : "Create account"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
