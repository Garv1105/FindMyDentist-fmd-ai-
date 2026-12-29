/**
 * The patient's own dental records on Keshav's backend (/me/dental-records): every clinic that has them on their mobile
 * number, with visits, treatment plans, prescriptions, bills, files and tests; and paying a bill online (/me/bills/{id}/pay,
 * /me/payments/{id}). The money goes to the clinic's own Razorpay account.
 */
import { fmd } from "../fmd.ts";
import type { S } from "./patients";

export type MyRecords = S["MyRecords"];
export type MyRecord = S["MyClinicRecord"];
export type Plan = S["PlanRead"];
export type Bill = S["BillRead"];
export type Rx = S["RxRead"];
export type Checkout = S["Checkout"];
export type PayStatus = S["PayStatus"];

export const myRecords = {
  all: () => fmd<MyRecords>("/me/dental-records"),
  timeline: (q: { patient_id?: string; before?: string; limit?: number } = {}) => {
    const s = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
    return fmd<S["Timeline"]>(`/me/dental-records/timeline${s.size ? `?${s}` : ""}`);
  },
  visit: (id: string) => fmd<S["VisitReport"]>(`/me/dental-records/visits/${id}`),
  receipt: (id: string) => fmd<S["Receipt"]>(`/me/dental-records/bills/${id}`),
  rx: (id: string) => fmd<Rx>(`/me/dental-records/prescriptions/${id}`),
  fileUrl: (id: string) => `/api/v1/me/dental-records/documents/${id}`,
  decide: (plan: string, b: S["PatientPlanDecision"]) => fmd<Plan>(`/me/dental-records/plans/${plan}/decision`, { body: b }),
  pay: (bill: string, amount_paise?: number) => fmd<Checkout>(`/me/bills/${bill}/pay`, { body: amount_paise ? { amount_paise } : {} }),
  confirm: (online: string, b: S["PayConfirm"]) => fmd<PayStatus>(`/me/payments/${online}/confirm`, { body: b }),
  payment: (online: string) => fmd<PayStatus>(`/me/payments/${online}`),
};

/** "₹1,250" or "₹1,250.50" from paise */
export const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** "12 Aug 2026", or with the time, in the clinic's time zone */
export const on = (iso: string, timeZone = "Asia/Kolkata", withTime = false) =>
  new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) }).format(new Date(iso));

/** a replaced version of a plan is only history */
export const livePlans = (r: MyRecord) => r.plans.filter((p) => p.status !== "superseded");
/** plans the clinic is waiting on the patient for */
export const waitingPlans = (r: MyRecord) => r.plans.filter((p) => p.status === "proposed" || p.status === "deferred");

const UPCOMING = new Set(["requested", "booked", "confirmed", "checked_in"]);
/** visits still ahead (a visit that started up to 3 hours ago still counts), soonest first */
export const upcoming = (r: MyRecord, now = Date.now()) =>
  r.visits.filter((v) => UPCOMING.has(v.status) && Date.parse(v.starts_at) >= now - 3 * 3_600_000).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
export const lastVisit = (r: MyRecord) => r.visits.filter((v) => v.status === "completed").sort((a, b) => b.starts_at.localeCompare(a.starts_at))[0];

/** the clinic's name, with the patient's when one clinic has two family members on this number */
export const clinicLabel = (r: MyRecord, all: MyRecord[]) => (all.filter((x) => x.clinic_id === r.clinic_id).length > 1 ? `${r.clinic.name} (${r.patient_name})` : r.clinic.name);

export type Todo = { key: string; kind: "plan" | "due"; text: string; href: string; action: string };
/** what the clinics are waiting on the patient for, across every record */
export function todos(records: MyRecord[]): Todo[] {
  const out: Todo[] = [];
  for (const r of records) {
    const name = clinicLabel(r, records);
    for (const p of waitingPlans(r)) out.push({ key: `plan-${p.id}`, kind: "plan", text: `${p.name ?? `Treatment plan ${p.number}`} from ${name} is waiting for your answer (${money(p.total * 100)}).`, href: `/records/${r.patient_id}?tab=plans`, action: "Review" });
    if (r.due_paise > 0) out.push({ key: `due-${r.patient_id}`, kind: "due", text: `${money(r.due_paise)} due at ${name}.`, href: `/records/${r.patient_id}?tab=bills`, action: r.pay_online ? "Pay" : "See bills" });
  }
  return out;
}

export const VISIT_STATUS: Record<string, string> = {
  requested: "Requested",
  booked: "Booked",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  in_chair: "In the chair",
  completed: "Visited",
  cancelled: "Cancelled",
  no_show: "Missed",
  declined: "Declined",
};
export const PLAN_STATUS: Record<Plan["status"], string> = {
  draft: "Draft",
  proposed: "Waiting for you",
  accepted: "Accepted",
  partially_accepted: "Partly accepted",
  declined: "Declined",
  deferred: "Deciding later",
  superseded: "Replaced",
  completed: "Completed",
};
export const DECLINE_REASONS: Record<NonNullable<Plan["decline_reason"]>, string> = {
  cost: "It costs too much",
  second_opinion: "I want a second opinion",
  not_urgent: "It isn't urgent for me",
  fear: "I'm worried about the treatment",
  time: "I don't have time now",
  other: "Something else",
};
export const FILE_KINDS: Record<string, string> = { xray: "X-ray", report: "Report", referral: "Referral", prescription: "Prescription", consent: "Signed consent", photo: "Photo" };
export const TEST_STATUS: Record<S["MyTest"]["status"], string> = { ordered: "Ordered", in_progress: "In progress", result_in: "Result with your dentist", reviewed: "Reviewed", cancelled: "Cancelled" };

/** "Amoxicillin 500 mg (Mox) capsule" and "1-0-1 · 5 days · after food" */
export const rxName = (i: S["RxItemRead"]) => [i.generic, i.strength, i.brand && `(${i.brand})`, i.form].filter(Boolean).join(" ");
export const rxHow = (i: S["RxItemRead"]) =>
  [i.dose, i.days && `${i.days} day${i.days === 1 ? "" : "s"}`, i.timing === "after_food" ? "after food" : i.timing === "before_food" ? "before food" : null, i.instructions].filter(Boolean).join(" · ");
