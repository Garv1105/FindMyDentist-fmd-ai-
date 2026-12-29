/**
 * FMD Admin on the FastAPI backend (main-websie /admin/*): its own staff accounts and session, separate from FMD user
 * accounts. Sign-in is email + password, then a code emailed to the admin; the session is an httpOnly cookie on this
 * site (through the /api/v1 rewrite). No frontend demo: these calls always go to the backend.
 */
import { ApiError, errorMessage } from "./fmd.ts";
import type { OwnProfile, Qualification, VDocument } from "./dentistApi.ts";

const BASE = "/api/v1/admin";

export async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: init.body === undefined ? undefined : { "content-type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError("Can't reach FMD right now. Check your connection and try again.", 0, "network");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(errorMessage(res.status, data), res.status, (data as { error?: { code?: string } } | null)?.error?.code ?? "error");
  return data as T;
}

export type AdminMe = { id: string; email: string; full_name: string };
export type CaseStatus = "draft" | "submitted" | "in_review" | "needs_info" | "approved" | "rejected";
export type QueueTab = "submitted" | "needs_info" | "approved" | "rejected";
export type Counts = { to_review: number; overdue: number; needs_info: number; approved: number; rejected: number };
export type CaseSummary = {
  id: string;
  status: CaseStatus;
  dentist_name: string;
  council_name: string;
  registration_no: string | null;
  submitted_at: string | null;
  decided_at: string | null;
  reviewer_name: string | null;
  resubmitted: boolean;
  overdue: boolean;
  /** plain sentences for the reviewer to weigh, never blocks */
  flags: string[];
};
export type StaffCheck = {
  provider: string;
  status: string;
  liveness_score: number | null;
  face_match_score: number | null;
  document_type: string | null;
  name_on_id: string | null;
  name_match: number | null;
  created_at: string;
};
export type HistoryItem = { event: string; at: string; by: string | null; note: string | null };
export type CaseDetail = {
  id: string;
  status: CaseStatus;
  council: string | null;
  registration_no: string | null;
  registration_year?: number | null;
  registration_type: "permanent" | "provisional";
  registration_valid_until: string | null;
  hpr_id: string | null;
  dci_id: string | null;
  name_differs: boolean;
  name_on_documents: string | null;
  submitted_at: string | null;
  decided_at: string | null;
  decision_code: string | null;
  decision_note: string | null;
  qualifications: Qualification[];
  documents: VDocument[];
  staff_checks: StaffCheck[];
  checklist: Record<string, unknown> | null;
  dentist_id: string | null;
  dentist_public_id: string | null;
  dentist_name: string;
  dentist_phone: string;
  dentist_email: string | null;
  dentist_email_verified: boolean;
  dentist_since: string | null;
  council_name: string;
  flags: string[];
  history: HistoryItem[];
  reviewer_name: string | null;
  reason_label: string | null;
  resubmitted: boolean;
  previous_request: string | null;
  other_cases: { id: string; status: CaseStatus; submitted_at: string | null; decided_at: string | null }[];
  /** their clinics waiting for a decision */
  clinic_cases: { id: string; clinic_name: string; status: string }[];
  can_revoke: boolean;
  can_reopen: boolean;
};
export type Evidence = "register_site" | "certificate_qr" | "good_standing_letter" | "council_call";
export type Checklist = {
  registration_confirmed: true;
  evidence: Evidence;
  evidence_note: string | null;
  identity_confirmed: true;
  bds_confirmed: boolean;
  verified_specialties: string[];
  registration_valid_until: string | null;
};
export type Decision =
  | { decision: "approve"; checklist: Checklist; note?: string | null; corrections?: { qualification_id: string; university?: string | null; year?: number | null }[] }
  | { decision: "needs_info"; note: string; reason_code?: string | null }
  | { decision: "reject"; reason_code: string; note?: string | null };
export type DentistSummary = {
  user_id: string;
  public_id: string;
  name: string;
  phone: string;
  email: string | null;
  council_name: string | null;
  registration_no: string | null;
  verification_status: string;
  suspended: boolean;
  active: boolean;
  joined_at: string;
};
export type DentistDetail = DentistSummary & {
  email_verified: boolean;
  city: string | null;
  has_photo: boolean;
  suspended_at: string | null;
  suspended_reason: string | null;
  profile: OwnProfile;
  public_view: unknown | null;
  cases: { id: string; status: CaseStatus; submitted_at: string | null; decided_at: string | null }[];
  moderation: HistoryItem[];
};
export type Moderation = "suspend" | "reinstate" | "deactivate" | "reactivate";

export const admin = {
  login: (email: string, password: string) => call<{ challenge: string; email_hint: string }>("/auth/login", { body: { email, password } }),
  resend: (challenge: string) => call<void>("/auth/resend", { body: { challenge } }),
  verify: (challenge: string, code: string) => call<AdminMe>("/auth/verify", { body: { challenge, code } }),
  logout: () => call<void>("/auth/logout", { method: "POST" }),
  /** null when this browser has no admin session */
  me: () => call<AdminMe>("/me").catch((e) => ((e as ApiError).status === 401 ? null : Promise.reject(e))),

  queue: (status: QueueTab, q?: string) => call<CaseSummary[]>(`/verifications?status=${status}${q ? `&q=${encodeURIComponent(q)}` : ""}`),
  counts: () => call<Counts>("/verifications/counts"),
  reasons: () => call<{ code: string; label: string }[]>("/verifications/reasons"),
  /** opening a case is recorded (admin.case_viewed) */
  case: (id: string) => call<CaseDetail>(`/verifications/${id}`),
  /** every view is recorded; `preview` is the small picture on the case page */
  documentUrl: (caseId: string, docId: string, preview = false) => `${BASE}/verifications/${caseId}/documents/${docId}${preview ? "?preview=1" : ""}`,
  decide: (id: string, d: Decision) => call<CaseDetail>(`/verifications/${id}/decision`, { body: d }),
  revoke: (id: string, reason_code: string, note: string) => call<CaseDetail>(`/verifications/${id}/revoke`, { body: { reason_code, note } }),
  reopen: (id: string, note: string) => call<CaseDetail>(`/verifications/${id}/reopen`, { body: { note } }),

  dentists: (q?: string) => call<DentistSummary[]>(`/dentists${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  dentist: (userId: string) => call<DentistDetail>(`/dentists/${userId}`),
  hideItem: (userId: string, itemId: string, reason: string) => call<DentistDetail>(`/dentists/${userId}/items/${itemId}/hide`, { body: { reason } }),
  unhideItem: (userId: string, itemId: string) => call<DentistDetail>(`/dentists/${userId}/items/${itemId}/unhide`, { method: "POST" }),
  hidePart: (userId: string, part: "about" | "photo", reason: string) => call<DentistDetail>(`/dentists/${userId}/${part}/hide`, { body: { reason } }),
  unhidePart: (userId: string, part: "about" | "photo") => call<DentistDetail>(`/dentists/${userId}/${part}/unhide`, { method: "POST" }),
  moderate: (userId: string, action: Moderation, reason: string) => call<DentistDetail>(`/dentists/${userId}/${action}`, { body: { reason } }),
};
