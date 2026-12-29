/**
 * Clinic OS patient record on Keshav's FastAPI backend (main-websie staging: /clinics/{id}/patients/*).
 * Types come from his OpenAPI schema (`npm run api:types`), so a renamed field fails `tsc` here, not in the browser.
 * Money: plan fees are whole rupees; anything billed is paise (`*_paise`).
 */
import { fmd, upload } from "../fmd.ts";
import type { components } from "./schema";

export type S = components["schemas"];
export type PatientListItem = S["PatientListItem"];
export type PatientDetail = S["PatientDetail"];
export type PatientFilter = "all" | "upcoming" | "incomplete" | "alerts" | "in_treatment";
export type Note = S["NoteRead"];
export type Doc = S["app__schemas__patient__DocumentRead"];
export type DocKind = Doc["kind"];
export type Plan = S["PlanRead"];
export type PlanItem = S["PlanItemRead"];
export type Medical = S["MedicalRecord"];
export type Chart = S["ChartRead"];
export type ChartCondition = S["ChartEntryCreate"]["condition"];
export type Perio = S["PerioRead"];
export type PerioTooth = S["PerioTooth"];
export type RxSetup = S["RxSetup"];
export type Rx = S["RxRead"];
export type RxItem = S["RxItemWrite"];
export type Conflict = S["AllergyConflict"];
export type Test = S["TestRead"];
export type Advance = S["AdvanceRead"];
export type PayMode = S["AdvanceDeposit"]["mode"];

const base = (c: string, p?: string) => `/clinics/${c}/patients${p ? `/${p}` : ""}`;

export const patients = {
  list: (c: string, q: { q?: string; filter?: PatientFilter; limit?: number; offset?: number } = {}) => {
    const s = new URLSearchParams();
    if (q.q) s.set("q", q.q);
    if (q.filter && q.filter !== "all") s.set("filter", q.filter);
    s.set("limit", String(q.limit ?? 50));
    if (q.offset) s.set("offset", String(q.offset));
    return fmd<S["PatientPage"]>(`${base(c)}?${s}`);
  },
  create: (c: string, body: S["PatientCreate"]) => fmd<PatientDetail>(base(c), { body }),
  get: (c: string, p: string) => fmd<PatientDetail>(base(c, p)),
  invite: (c: string, p: string) => fmd<S["PatientInviteRead"]>(`/clinics/${c}/patients/${p}/fmd-invite`),
  sendInvite: (c: string, p: string) => fmd<S["PatientInviteRead"]>(`/clinics/${c}/patients/${p}/fmd-invite`, { body: {} }),
  update: (c: string, p: string, body: S["PatientUpdate"]) => fmd<PatientDetail>(base(c, p), { method: "PATCH", body }),

  notes: (c: string, p: string) => fmd<Note[]>(`${base(c, p)}/notes`),
  addNote: (c: string, p: string, body: string) => fmd<Note>(`${base(c, p)}/notes`, { body: { body } }),
  amendNote: (c: string, p: string, n: string, body: string, reason: string) => fmd<Note>(`${base(c, p)}/notes/${n}/amendments`, { body: { body, reason } }),

  docs: (c: string, p: string) => fmd<Doc[]>(`${base(c, p)}/documents`),
  docUrl: (c: string, p: string, d: string) => `/api/v1${base(c, p)}/documents/${d}`,
  /** a photo's view, stage, pairing and sharing with the patient (only the fields sent change) */
  updatePhoto: (c: string, p: string, d: string, body: S["PhotoUpdate"]) => fmd<Doc>(`${base(c, p)}/documents/${d}/photo`, { method: "PATCH", body }),
  /** the drawing layer over an X-ray or photo */
  annotationsPath: (c: string, p: string, d: string) => `${base(c, p)}/documents/${d}/annotations`,
  addDoc: (c: string, p: string, f: { kind: DocKind; file: File; title?: string; teeth?: string }) =>
    upload<Doc>(`${base(c, p)}/documents`, "POST", { kind: f.kind, file: f.file, ...(f.title ? { title: f.title } : {}), ...(f.teeth ? { teeth: f.teeth } : {}) }),
  removeDoc: (c: string, p: string, d: string, reason: string) => fmd<void>(`${base(c, p)}/documents/${d}/remove`, { body: { reason } }),

  medical: (c: string, p: string) => fmd<Medical>(`${base(c, p)}/medical`),
  addMedical: (c: string, p: string, body: S["MedicalItemCreate"]) => fmd<Medical>(`${base(c, p)}/medical/items`, { body }),
  removeMedical: (c: string, p: string, i: string, reason: string) => fmd<Medical>(`${base(c, p)}/medical/items/${i}/remove`, { body: { reason } }),
  habits: (c: string, p: string, habits: S["HabitsWrite"]["habits"]) => fmd<Medical>(`${base(c, p)}/medical/habits`, { method: "PUT", body: { habits } }),
  vitals: (c: string, p: string, body: S["VitalsCreate"]) => fmd<Medical>(`${base(c, p)}/vitals`, { body }),

  chart: (c: string, p: string) => fmd<Chart>(`${base(c, p)}/chart`),
  addChart: (c: string, p: string, body: S["ChartEntryCreate"]) => fmd<Chart>(`${base(c, p)}/chart`, { body }),
  perio: (c: string, p: string) => fmd<Perio[]>(`${base(c, p)}/perio`),
  addPerio: (c: string, p: string, body: S["PerioCreate"]) => fmd<Perio>(`${base(c, p)}/perio`, { body }),

  catalog: (c: string) => fmd<S["CatalogTreatment"][]>(`${base(c)}/treatment-catalog`),
  plans: (c: string, p: string) => fmd<Plan[]>(`${base(c, p)}/plans`),
  addPlan: (c: string, p: string, body: S["PlanCreate"]) => fmd<Plan>(`${base(c, p)}/plans`, { body }),
  present: (c: string, p: string, plan: string) => fmd<Plan>(`${base(c, p)}/plans/${plan}/present`, { body: {} }),
  decide: (c: string, p: string, plan: string, body: S["PlanDecision"]) => fmd<Plan>(`${base(c, p)}/plans/${plan}/decision`, { body }),
  itemDone: (c: string, p: string, plan: string, item: string, body: S["ItemDone"]) => fmd<Plan>(`${base(c, p)}/plans/${plan}/items/${item}/done`, { body }),
  consentText: (c: string, p: string, plan: string) => fmd<string>(`${base(c, p)}/plans/${plan}/consent`),
  signConsent: (c: string, p: string, plan: string, body: S["ConsentSign"]) => fmd<Plan>(`${base(c, p)}/plans/${plan}/consent`, { body }),

  rxSetup: (c: string, p: string) => fmd<RxSetup>(`/clinics/${c}/patients/${p}/rx-setup`),
  rxCheck: (c: string, p: string, items: RxItem[]) => fmd<Conflict[]>(`/clinics/${c}/patients/${p}/rx-check`, { body: items }),
  rxList: (c: string, p: string) => fmd<Rx[]>(`/clinics/${c}/patients/${p}/prescriptions`),
  rxGet: (c: string, p: string, rx: string, print = false) => fmd<Rx>(`/clinics/${c}/patients/${p}/prescriptions/${rx}${print ? "?print=true" : ""}`),
  rxCreate: (c: string, p: string, body: S["RxCreate"]) => fmd<Rx>(`/clinics/${c}/patients/${p}/prescriptions`, { body }),
  rxTemplateSave: (c: string, body: S["RxTemplateWrite"], id?: string) => fmd<S["RxTemplateRead"]>(`/clinics/${c}/rx-templates${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body }),
  rxTemplateRemove: (c: string, id: string) => fmd<void>(`/clinics/${c}/rx-templates/${id}`, { method: "DELETE" }),
  rxSign: (c: string, p: string, rx: string) => fmd<S["RxSignStart"]>(`/clinics/${c}/patients/${p}/prescriptions/${rx}/sign`, { body: {} }),
  drugs: (c: string, q: string) => fmd<S["DrugRead"][]>(`/clinics/${c}/drugs?q=${encodeURIComponent(q)}`),

  testCatalog: (c: string) => fmd<S["TestCatalogEntry"][]>(`/clinics/${c}/tests/catalog`),
  tests: (c: string, p: string) => fmd<Test[]>(`${base(c, p)}/tests`),
  orderTest: (c: string, p: string, body: S["TestOrder"]) => fmd<Test>(`${base(c, p)}/tests`, { body }),
  testProgress: (c: string, p: string, t: string, lab_name?: string) => fmd<Test>(`${base(c, p)}/tests/${t}/progress`, { body: { lab_name: lab_name || null } }),
  testResult: (c: string, p: string, t: string, file: File) => upload<Test>(`${base(c, p)}/tests/${t}/result`, "POST", { file }),
  testReview: (c: string, p: string, t: string, review_note: string) => fmd<Test>(`${base(c, p)}/tests/${t}/review`, { body: { review_note: review_note || null } }),
  testCancel: (c: string, p: string, t: string, reason: string) => fmd<Test>(`${base(c, p)}/tests/${t}/cancel`, { body: { reason } }),

  advance: (c: string, p: string) => fmd<Advance>(`${base(c, p)}/advance`),
  deposit: (c: string, p: string, body: S["AdvanceDeposit"]) => fmd<Advance>(`${base(c, p)}/advance`, { body }),
  refund: (c: string, p: string, body: S["AdvanceRefund"]) => fmd<Advance>(`${base(c, p)}/advance/refund`, { body }),
};

/** ₹ from paise (bills, payments, advance) or whole rupees (plans, price list). */
export const inrPaise = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const inr = (r: number) => `₹${r.toLocaleString("en-IN")}`;
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
