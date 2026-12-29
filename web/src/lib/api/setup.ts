/**
 * Clinic setup and listing on Keshav's backend: the profile wizard (/profile, /setup, /location, /hours, /treatments,
 * /photos, /logo) and FMD verification (/verification, documents, the clinic video). Owners and front desk edit the
 * profile; only owners send documents.
 */
import { fmd, upload } from "../fmd.ts";
import type { S } from "./patients";

export type Profile = S["ClinicProfileRead"];
export type ClinicFull = S["ClinicRead"];
export type Setup = S["SetupRead"];
export type StepKey = S["SetupStep"]["key"];
export type Photo = S["PhotoRead"];
export type Verification = S["ClinicVerificationRead"];
export type DocKind = S["DocumentKindOption"]["code"];

const c = (id: string) => `/clinics/${id}`;

export const setup = {
  profile: (id: string) => fmd<Profile>(`${c(id)}/profile`),
  status: (id: string) => fmd<Setup>(`${c(id)}/setup`),
  complete: (id: string) => fmd<Setup>(`${c(id)}/setup/complete`, { method: "POST" }),
  details: (id: string, b: S["ClinicUpdate"]) => fmd<ClinicFull>(c(id), { method: "PATCH", body: b }),
  location: (id: string, b: S["ClinicLocation"]) => fmd<ClinicFull>(`${c(id)}/location`, { method: "PUT", body: b }),
  hours: (id: string, sessions: S["HoursRead"][]) => fmd<S["HoursRead"][]>(`${c(id)}/hours`, { method: "PUT", body: { sessions } }),
  treatments: (id: string, b: S["TreatmentsWrite"]) => fmd<S["TreatmentRead"][]>(`${c(id)}/treatments`, { method: "PUT", body: b }),
  addPhoto: (id: string, kind: Photo["kind"], file: File) => upload<Photo>(`${c(id)}/photos`, "POST", { kind, file }),
  removePhoto: (id: string, photo: string) => fmd<void>(`${c(id)}/photos/${photo}`, { method: "DELETE" }),
  photos: (id: string) => fmd<Profile>(`${c(id)}/profile`).then((p) => p.photos),
  cover: (id: string, photo: string) => fmd<Photo[]>(`${c(id)}/photos/${photo}/cover`, { method: "POST" }),
  /** members-only image URLs: plain <img>, the session cookie goes with them */
  photoUrl: (id: string, photo: string) => `/api/v1${c(id)}/photos/${photo}`,
  setLogo: (id: string, variant: "light" | "dark", file: File) => upload<ClinicFull>(`${c(id)}/logo/${variant}`, "PUT", { file }),
  removeLogo: (id: string, variant: "light" | "dark") => fmd<ClinicFull>(`${c(id)}/logo/${variant}`, { method: "DELETE" }),

  verification: (id: string) => fmd<Verification>(`${c(id)}/verification`),
  addDocument: (id: string, kind: DocKind, file: File) => upload<Verification>(`${c(id)}/verification/documents`, "POST", { kind, file }),
  removeDocument: (id: string, doc: string) => fmd<Verification>(`${c(id)}/verification/documents/${doc}`, { method: "DELETE" }),
  documentUrl: (id: string, doc: string) => `/api/v1${c(id)}/verification/documents/${doc}`,
  submit: (id: string, b: S["app__schemas__clinic_verification__SubmitRequest"]) => fmd<Verification>(`${c(id)}/verification/submit`, { body: b }),
  videoCode: (id: string) => fmd<Verification>(`${c(id)}/verification/video/code`, { method: "POST" }),
  videoStart: (id: string, b: S["VideoStart"]) => fmd<S["VideoTicket"]>(`${c(id)}/verification/video/start`, { body: b }),
  videoFinish: (id: string, b: S["VideoFinish"]) => fmd<Verification>(`${c(id)}/verification/video/finish`, { body: b }),
};

export const lists = {
  catalog: () => fmd<S["ClinicCatalog"]>("/reference/clinic-catalog"),
  treatments: () => fmd<S["CatalogOption"][]>("/reference/treatments"),
  languages: () => fmd<S["LanguageOption"][]>("/reference/languages"),
};

/** Wizard order; the server's GET /setup lists the same keys. */
export const STEPS: StepKey[] = ["details", "location", "hours", "treatments", "photos", "team", "verification"];

export const STEP_INTRO: Record<StepKey, string> = {
  details: "What kind of clinic you are, and how patients reach you.",
  location: "Where patients find you. FMD checks this address when you ask to be listed.",
  hours: "When you're open. Add a second session if you close for lunch.",
  treatments: "What you offer, and your consultation fee: the only fee patients see.",
  photos: "Show patients your clinic before they visit, and help FMD confirm it's real.",
  team: "Invite your dentists and front desk. You can do this any time.",
  verification: "Send your documents to FMD. Once approved, patients can find you on FMD.",
};

export const firstOpen = (s: Setup): StepKey => s.steps.find((x) => !x.done)?.key ?? "verification";

/**
 * Coordinates from what people paste: "22.7533, 75.8937", or a full Google Maps / OpenStreetMap link
 * (…/@22.75,75.89,17z, ?q=22.75,75.89, !3d22.75!4d75.89, #map=17/22.75/75.89). Short links can't be read.
 */
export function parsePin(text: string): { lat: number; lng: number } | null {
  let t = text.trim();
  try {
    t = decodeURIComponent(t);
  } catch {
    /* keep it as typed */
  }
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/,
    /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}
