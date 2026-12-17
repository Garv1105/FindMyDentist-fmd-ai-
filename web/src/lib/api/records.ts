/**
 * The clinic's own records on Keshav's backend: the tamper-evident activity log (/audit) and patients' data rights
 * requests the clinic must answer (/data-requests).
 */
import { fmd } from "../fmd.ts";
import type { S } from "./patients";

export type AuditEntry = S["AuditEntry"];
export type DataRequest = S["ClinicDataRequestRead"];
export type AuditQuery = { actor?: string; category?: string; important?: boolean; before?: number };

const c = (id: string) => `/clinics/${id}`;
const qs = (o: Record<string, string | number | boolean | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "" && v !== false) s.set(k, String(v));
  return s.size ? `?${s}` : "";
};

export const records = {
  audit: (id: string, q: AuditQuery = {}) => fmd<S["AuditPage"]>(`${c(id)}/audit${qs({ limit: 50, ...q })}`),
  auditFilters: (id: string) => fmd<S["AuditFilters"]>(`${c(id)}/audit/filters`),
  auditVerify: (id: string) => fmd<S["AuditVerification"]>(`${c(id)}/audit/verify`),
  /** A plain link (cookies go with it): the server sends the file. */
  auditExportUrl: (id: string, q: AuditQuery = {}) => `/api/v1${c(id)}/audit/export${qs({ actor: q.actor, category: q.category, important: q.important })}`,
  dataRequests: (id: string) => fmd<DataRequest[]>(`${c(id)}/data-requests`),
  decide: (id: string, req: string, b: S["ClinicDecision"]) => fmd<DataRequest>(`${c(id)}/data-requests/${req}/decision`, { method: "POST", body: b }),
};
