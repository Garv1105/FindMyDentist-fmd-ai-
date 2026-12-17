/**
 * The dentist's own profile and verification on the FastAPI backend (main-websie): /me/dentist-profile/*,
 * /me/verification/*, and the fixed lists they use. Kept free of React, like fmd.ts.
 */
import { fmd, upload, type Me } from "./fmd.ts";

/* ---------------- fixed lists: /reference/* (public, except colleges) ---------------- */

export type Option = { code: string; name: string; group?: string | null };

const cache = new Map<string, Promise<Option[]>>();
/** Each list once per visit; a failed load is retried next time. */
export const referenceList = (path: "treatments" | "practice-areas" | "languages" | "mds-specialties") => {
  let p = cache.get(path);
  if (!p) {
    p = fmd<Option[]>(`/reference/${path}`).catch((e) => (cache.delete(path), Promise.reject(e)));
    cache.set(path, p);
  }
  return p;
};
/** Colleges already on verified degrees matching `q` (2+ characters), so dentists pick the spelling others used. */
export const colleges = (q: string) => fmd<string[]>(`/reference/colleges?q=${encodeURIComponent(q)}`);

/* ---------------- the profile the dentist edits ---------------- */

export type ItemKind = "practice_area" | "treatment" | "award" | "membership" | "experience";
/** ProfileItemRead */
export type Item = {
  id: string;
  kind: ItemKind;
  code: string | null;
  label: string;
  title: string | null;
  organisation: string | null;
  city: string | null;
  start_year: number | null;
  end_year: number | null;
  hidden_reason: string | null;
};
/** ProfileItemWrite: send an existing entry's id to keep it (and any decision FMD made about it) */
export type ItemWrite = { id?: string; code?: string | null; title?: string | null; organisation?: string | null; city?: string | null; start_year?: number | null; end_year?: number | null };

/** DentistProfileRead, as the dentist sees it (the fields this site uses) */
export type OwnProfile = {
  public_id: string;
  council: string | null;
  registration_no: string | null;
  registration_year: number | null;
  verification_status: "unverified" | "pending" | "verified" | "rejected";
  degrees: { degree: "BDS" | "MDS"; specialty: string | null; institute: string; year: number }[];
  specialties: string[];
  experience_years: number | null;
  specialist_years: number | null;
  about: string | null;
  about_hidden_reason: string | null;
  /** language codes */
  languages: string[];
  photo_hidden_reason: string | null;
  practice_areas: Item[];
  treatments: Item[];
  awards: Item[];
  memberships: Item[];
  experience: Item[];
  suspended_reason: string | null;
  completeness: { percent: number; missing: string[] };
};

export const dentistProfile = {
  /** null before the dentist has saved a registration */
  get: () => fmd<OwnProfile>("/me/dentist-profile").catch((e) => ((e as { status?: number }).status === 404 ? null : Promise.reject(e))),
  details: (about: string | null, languages: string[]) => fmd<OwnProfile>("/me/dentist-profile/details", { method: "PATCH", body: { about, languages } }),
  items: (kind: ItemKind, items: ItemWrite[]) => fmd<OwnProfile>(`/me/dentist-profile/items/${kind}`, { method: "PUT", body: { items } }),
};

/* ---------------- verification: /me/verification ---------------- */

export type CaseStatus = "draft" | "submitted" | "in_review" | "needs_info" | "approved" | "rejected";
export type DocumentKind = "registration_certificate" | "degree_certificate" | "name_change_proof" | "renewal_receipt" | "other";
export type Qualification = { id: string; degree: "BDS" | "MDS"; specialty: string | null; specialty_name?: string | null; university: string; year: number; verified: boolean; carried_over: boolean };
export type VDocument = { id: string; kind: DocumentKind; qualification_id: string | null; filename: string; content_type: string; size_bytes: number; created_at: string };
export type VCase = {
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
  checks: { status: "pending" | "approved" | "declined" | "in_review" | "expired"; created_at: string }[];
};
export type Requirement = { key: string; label: string; done: boolean };
export type VState = {
  case: VCase | null;
  requirements: Requirement[];
  can_edit: boolean;
  can_submit: boolean;
  identity_attempts_left: number;
  /** the simulated dev identity check; never in production */
  identity_test_mode: boolean;
  /** no automatic identity check: FMD's team confirms identity while reviewing */
  identity_manual: boolean;
};
export type CaseUpdate = {
  registration_type: "permanent" | "provisional";
  registration_valid_until: string | null;
  hpr_id: string | null;
  dci_id: string | null;
  name_differs: boolean;
  name_on_documents: string | null;
};
export type QualificationWrite = { degree: "BDS" | "MDS"; specialty: string | null; university: string; year: number };

export const verification = {
  state: () => fmd<VState>("/me/verification"),
  /** opens a draft case (or returns the open one); needs a saved registration */
  start: () => fmd<VState>("/me/verification", { method: "POST" }),
  update: (c: CaseUpdate) => fmd<VState>("/me/verification", { method: "PATCH", body: c }),
  addQualification: (q: QualificationWrite) => fmd<VState>("/me/verification/qualifications", { body: q }),
  updateQualification: (id: string, q: Omit<QualificationWrite, "degree">) => fmd<VState>(`/me/verification/qualifications/${id}`, { method: "PATCH", body: q }),
  removeQualification: (id: string) => fmd<VState>(`/me/verification/qualifications/${id}`, { method: "DELETE" }),
  addDocument: (kind: DocumentKind, file: File, qualificationId?: string) =>
    upload<VState>("/me/verification/documents", "POST", { kind, file, ...(qualificationId ? { qualification_id: qualificationId } : {}) }),
  removeDocument: (id: string) => fmd<VState>(`/me/verification/documents/${id}`, { method: "DELETE" }),
  /** opens the dentist's own copy (served by the API through this site's rewrite) */
  documentUrl: (id: string) => `/api/v1/me/verification/documents/${id}/file`,
  submit: () => fmd<VState>("/me/verification/submit", { body: { consent: true } }),
  /** the identity provider's page; it sends the dentist back with ?kyc=done */
  identity: () => fmd<{ url: string }>("/me/verification/identity", { method: "POST" }),
  refreshIdentity: () => fmd<VState>("/me/verification/identity/refresh", { method: "POST" }),
};

/** Where the dentist stands, in a word the UI can switch on. */
export const caseStage = (s: VState | null): "none" | "draft" | "review" | "needs_info" | "approved" | "rejected" =>
  !s?.case ? "none" : s.case.status === "draft" ? "draft" : s.case.status === "needs_info" ? "needs_info" : s.case.status === "approved" ? "approved" : s.case.status === "rejected" ? "rejected" : "review";

/** For the profile photo (data URL from the picker) */
export async function dataUrlToFile(dataUrl: string, name = "photo.jpg") {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type || "image/jpeg" });
}

export type { Me };
