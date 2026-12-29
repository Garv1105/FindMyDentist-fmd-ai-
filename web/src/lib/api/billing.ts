/**
 * Clinic OS billing and online payments on Keshav's backend (/clinics/{id}/bills, /billing, /follow-ups, /payments).
 * Bills and payments are paise; the price list is whole rupees.
 */
import { fmd } from "../fmd.ts";
import type { S } from "./patients";

export type Bill = S["BillRead"];
export type Mode = S["PaymentCreate"]["mode"];
export type Online = S["OnlinePaymentRead"];
export type Account = S["PaymentAccountRead"];
export type CashDay = S["CashDay"];
export type FollowUp = S["FollowUpItem"];
export type Summary = S["BillingSummary"];

const c = (id: string) => `/clinics/${id}`;
const qs = (o: Record<string, string | number | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  const t = s.toString();
  return t ? `?${t}` : "";
};

export const billing = {
  bills: (id: string, q: { patient_id?: string; status?: "open" | "paid" | "void"; q?: string; start?: string; end?: string; limit?: number; offset?: number } = {}) =>
    fmd<S["BillPage"]>(`${c(id)}/bills${qs({ limit: 50, ...q })}`),
  bill: (id: string, b: string) => fmd<Bill>(`${c(id)}/bills/${b}`),
  create: (id: string, body: S["BillCreate"]) => fmd<Bill>(`${c(id)}/bills`, { body }),
  receipt: (id: string, b: string) => fmd<S["Receipt"]>(`${c(id)}/bills/${b}/receipt`),
  pay: (id: string, b: string, body: S["PaymentCreate"]) => fmd<Bill>(`${c(id)}/bills/${b}/payments`, { body }),
  void: (id: string, b: string, reason: string) => fmd<Bill>(`${c(id)}/bills/${b}/void`, { body: { reason } }),
  creditNote: (id: string, b: string, body: S["CreditNoteCreate"]) => fmd<Bill>(`${c(id)}/bills/${b}/credit-notes`, { body }),
  billable: (id: string, p: string) => fmd<S["Billable"][]>(`${c(id)}/patients/${p}/billable`),

  setup: (id: string) => fmd<S["BillingSetup"]>(`${c(id)}/billing/setup`),
  /** Replaces the whole list; rows are matched by name, so send every row back. */
  setPrices: (id: string, prices: S["PriceWrite"][]) => fmd<S["BillingSetup"]>(`${c(id)}/billing/prices`, { method: "PUT", body: { prices } }),
  summary: (id: string, start: string, end: string) => fmd<Summary>(`${c(id)}/billing/summary${qs({ start, end })}`),
  cashDay: (id: string, day?: string) => fmd<CashDay>(`${c(id)}/billing/cash-day${qs({ day })}`),
  cashClose: (id: string, body: S["CashCloseCreate"]) => fmd<CashDay>(`${c(id)}/billing/cash-close`, { body }),

  followUps: (id: string) => fmd<FollowUp[]>(`${c(id)}/follow-ups`),
  logFollowUp: (id: string, body: S["FollowUpCreate"]) => fmd<S["FollowUpRead"]>(`${c(id)}/follow-ups`, { body }),
  patientFollowUps: (id: string, p: string) => fmd<S["FollowUpRead"][]>(`${c(id)}/patients/${p}/follow-ups`),

  online: (id: string, b: string) => fmd<Online[]>(`${c(id)}/bills/${b}/online`),
  link: (id: string, b: string, body: S["LinkCreate"]) => fmd<Online[]>(`${c(id)}/bills/${b}/online/link`, { body }),
  qr: (id: string, b: string, amount_paise?: number) => fmd<Online>(`${c(id)}/bills/${b}/online/qr`, { body: { amount_paise: amount_paise ?? null } }),
  cancelOnline: (id: string, b: string, o: string) => fmd<Online[]>(`${c(id)}/bills/${b}/online/${o}/cancel`, { body: {} }),
  account: (id: string) => fmd<Account>(`${c(id)}/payments/account`),
  createAccount: (id: string, body: S["PaymentAccountCreate"]) => fmd<Account>(`${c(id)}/payments/account`, { body }),
  refreshAccount: (id: string) => fmd<Account>(`${c(id)}/payments/account/refresh`, { body: {} }),
  pauseAccount: (id: string, paused: boolean) => fmd<Account>(`${c(id)}/payments/account/paused`, { method: "PUT", body: { paused } }),
  /** one online payment's status: the desk QR polls this to show "paid" */
  onlineStatus: (id: string, o: string) => fmd<Online>(`${c(id)}/payments/online/${o}`),
  /** GSTIN and the front desk's discount cap (owner) */
  setSettings: (id: string, body: S["BillingSettings"]) => fmd<S["BillingSetup"]>(`${c(id)}/billing/settings`, { method: "PUT", body }),
  onlineList: (id: string, q: { status?: string; days?: number } = {}) => fmd<S["OnlinePaymentPage"]>(`${c(id)}/payments/online${qs({ limit: 50, ...q })}`),
  payouts: (id: string) => fmd<S["PayoutRead"][]>(`${c(id)}/payments/payouts${qs({ limit: 30 })}`),
};

export const MODE: Record<Mode, string> = { upi: "UPI", cash: "Cash", card: "Card", bank: "Bank transfer", insurance: "Insurance", emi: "EMI", advance: "From advance" };
/** Rupees typed by a person → paise, refusing anything but a positive amount with at most two decimals. */
export const toPaise = (s: string) => {
  if (!/^\d+(\.\d{1,2})?$/.test(s.trim())) return null;
  const p = Math.round(Number(s) * 100);
  return p > 0 ? p : null;
};

/** GST on one bill line in paise, as his server works it out: discount off first, then GST, rounded half up. */
export const lineGstPaise = (feeRupees: number, qty: number, discountRupees: number, rate: number) => Math.floor(((feeRupees * qty - discountRupees) * 100 * rate + 50) / 100);
