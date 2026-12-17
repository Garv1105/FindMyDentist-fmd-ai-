/**
 * FMD Admin on Keshav's backend, past dentist verification: clinic verification cases, reports about clinic listings,
 * and content moderation (posts in review, reports on posts and comments). Same admin session as adminApi.ts.
 */
import { call } from "./adminApi.ts";
import type { components } from "./api/schema";

type S = components["schemas"];
export type ClinicCase = S["ClinicCaseSummary"];
export type ClinicCaseDetail = S["ClinicCaseDetail"];
export type ClinicTab = "submitted" | "needs_info" | "approved" | "rejected" | "revoked";
export type ClinicReport = S["ReportSummary"];
export type ClinicReportDetail = S["ReportDetail"];
export type Post = S["AdminPost"];
export type ContentReport = S["ReportRead"];

const qs = (o: Record<string, string | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) s.set(k, v);
  return s.size ? `?${s}` : "";
};
const CV = "/clinic-verifications";
const CR = "/clinic-reports";

export const clinicCases = {
  list: (status: ClinicTab, q?: string) => call<ClinicCase[]>(`${CV}${qs({ status, q })}`),
  counts: () => call<S["ClinicQueueCounts"]>(`${CV}/counts`),
  reasons: () => call<S["ReasonOption"][]>(`${CV}/reasons`),
  get: (id: string) => call<ClinicCaseDetail>(`${CV}/${id}`),
  decide: (id: string, b: S["ClinicDecisionRequest"]) => call<ClinicCaseDetail>(`${CV}/${id}/decision`, { body: b }),
  revoke: (id: string, b: S["ClinicRevokeRequest"]) => call<ClinicCaseDetail>(`${CV}/${id}/revoke`, { body: b }),
  documentUrl: (id: string, doc: string, preview = false) => `/api/v1/admin${CV}/${id}/documents/${doc}${preview ? "?preview=true" : ""}`,
  photoUrl: (id: string, photo: string) => `/api/v1/admin${CV}/${id}/photos/${photo}`,
};

export const clinicReports = {
  list: (status: "open" | "resolved", q?: string) => call<ClinicReport[]>(`${CR}${qs({ status, q })}`),
  counts: () => call<S["ReportCounts"]>(`${CR}/counts`),
  get: (id: string) => call<ClinicReportDetail>(`${CR}/${id}`),
  resolve: (id: string, b: S["app__schemas__clinic_report__ReportResolve"]) => call<ClinicReportDetail>(`${CR}/${id}/resolve`, { body: b }),
  documentUrl: (id: string, doc: string) => `/api/v1/admin${CR}/${id}/documents/${doc}`,
};

export const moderation = {
  counts: () => call<S["ModerationCounts"]>(`/content/counts`),
  review: () => call<Post[]>(`/content/review`),
  post: (id: string) => call<Post>(`/content/posts/${id}`),
  decide: (id: string, b: S["Decision"]) => call<Post>(`/content/posts/${id}/decision`, { body: b }),
  reports: (status: "open" | "resolved") => call<ContentReport[]>(`/content/reports${qs({ status })}`),
  resolve: (id: string, b: S["app__schemas__content__ReportResolve"]) => call<ContentReport>(`/content/reports/${id}/resolve`, { body: b }),
  removeComment: (id: string, reason: string) => call<void>(`/content/comments/${id}/remove`, { body: { action: "remove", reason } }),
  mediaUrl: (post: string, media: string, size: "small" | "large" = "small") => `/api/v1/admin/content/posts/${post}/media/${media}/${size}`,
};
