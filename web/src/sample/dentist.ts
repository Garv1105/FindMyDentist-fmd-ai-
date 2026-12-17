/**
 * FMD Main dentist public profile and verification document: sample data until the backend has them (plan part 1.4).
 * Shapes are the proposed API:
 *   GET/PUT /me/dentist-profile/public  → PublicProfile (PUT returns 422 with the same messages as checkPublicProfile)
 *   POST    /me/dentist-profile/documents (multipart, one file) → VerificationDoc; moves verification to "pending"
 * Saved in this browser only, per user, so a demo survives a reload.
 */
import { read, write } from "./store.ts";
import { loadPublicLive, savePublicLive } from "../lib/dentistProfileLive.ts";

/** off in the frontend demo: the FastAPI backend keeps the profile */
const live = () => process.env.NEXT_PUBLIC_FMD_DEMO === "0";

export type ClinicLink = { name: string; area: string; city: string };
/** a degree, diploma or fellowship: what, in what, where and when */
export type Education = { degree: string; specialisation: string; college: string; university: string; year: number | null };
/** a past or current job; `to` is null while `current` */
export type Experience = { role: string; place: string; city: string; from: number | null; to: number | null; current: boolean; about: string };

export const DEGREES = ["BDS", "MDS", "PG Diploma", "Fellowship", "Certificate course", "PhD", "Other"] as const;

export type PublicProfile = {
  /** small JPEG data URL here; a storage URL from the backend */
  photo: string | null;
  about: string;
  years_experience: number | null;
  languages: string[];
  services: string[];
  clinics: ClinicLink[];
  fee_min: number | null;
  fee_max: number | null;
  education: Education[];
  experience: Experience[];
  /** professional bodies (e.g. Indian Dental Association), awards, publications */
  memberships: string;
  /** areas of practice (the backend's list); the demo has none */
  areas?: string[];
};

export type VerificationDoc = { name: string; size: number; uploaded_at: string; status: "submitted" };

export const EMPTY_PROFILE: PublicProfile = {
  photo: null, about: "", years_experience: null, languages: [], services: [], clinics: [], fee_min: null, fee_max: null, education: [], experience: [], memberships: "",
};
export const newEducation = (): Education => ({ degree: "BDS", specialisation: "", college: "", university: "", year: null });
export const newExperience = (): Experience => ({ role: "", place: "", city: "", from: null, to: null, current: false, about: "" });

export const LIMITS = { about: 600, clinics: 5, years: 60, fee: 100000, docBytes: 5 * 1024 * 1024, education: 6, experience: 10, memberships: 400, jobAbout: 300 } as const;
const FIRST_YEAR = 1960;
export const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** The first problem with a profile, or null. The backend should enforce the same rules. */
export function checkPublicProfile(p: PublicProfile): string | null {
  if (p.about.length > LIMITS.about) return `Keep "About you" under ${LIMITS.about} characters.`;
  const y = p.years_experience;
  if (y !== null && (!Number.isInteger(y) || y < 0 || y > LIMITS.years)) return `Years of experience must be a whole number from 0 to ${LIMITS.years}.`;
  if (p.clinics.length > LIMITS.clinics) return `Add up to ${LIMITS.clinics} clinics.`;
  if (p.clinics.some((c) => !c.name.trim() || !c.city.trim())) return "Each clinic needs a name and a city.";
  const { fee_min: lo, fee_max: hi } = p;
  if ((lo === null) !== (hi === null)) return "Enter both the lowest and highest consultation fee, or neither.";
  if (lo !== null && hi !== null && (lo < 0 || hi < lo || hi > LIMITS.fee)) return `Fees must run from ₹0 up to ₹${LIMITS.fee.toLocaleString("en-IN")}, lowest first.`;
  const thisYear = new Date().getFullYear();
  const badYear = (y: number | null) => y !== null && (!Number.isInteger(y) || y < FIRST_YEAR || y > thisYear + 1);
  if (p.education.length > LIMITS.education) return `Add up to ${LIMITS.education} qualifications.`;
  if (p.education.some((e) => !e.degree.trim() || !e.college.trim())) return "Each qualification needs a degree and a college.";
  if (p.education.some((e) => badYear(e.year))) return `Year of passing must be between ${FIRST_YEAR} and ${thisYear + 1}.`;
  if (p.experience.length > LIMITS.experience) return `Add up to ${LIMITS.experience} jobs.`;
  if (p.experience.some((x) => !x.role.trim() || !x.place.trim())) return "Each job needs a role and a clinic or hospital.";
  if (p.experience.some((x) => badYear(x.from) || badYear(x.to))) return `Years must be between ${FIRST_YEAR} and ${thisYear + 1}.`;
  if (p.experience.some((x) => !x.current && x.from !== null && x.to !== null && x.to < x.from)) return "A job can't end before it starts.";
  if (p.experience.some((x) => x.about.length > LIMITS.jobAbout)) return `Keep each job's description under ${LIMITS.jobAbout} characters.`;
  if (p.memberships.length > LIMITS.memberships) return `Keep memberships and awards under ${LIMITS.memberships} characters.`;
  return null;
}

export function checkDocument(f: { type: string; size: number }): string | null {
  if (!DOC_TYPES.includes(f.type)) return "Upload a PDF, JPG or PNG.";
  if (f.size > LIMITS.docBytes) return "That file is over 5 MB. Upload a smaller scan or photo.";
  return null;
}

const pKey = (userId: string) => `fmd-demo:dentist-public:${userId}`;
const dKey = (userId: string) => `fmd-demo:dentist-doc:${userId}`;

export async function getPublicProfile(userId: string): Promise<PublicProfile> {
  if (live()) return loadPublicLive();
  return { ...EMPTY_PROFILE, ...read<PublicProfile>(pKey(userId)) };
}

/** `prev` is what was loaded: with the backend, only what changed is sent (the photo, the memberships text) */
export async function savePublicProfile(userId: string, p: PublicProfile, prev?: PublicProfile): Promise<PublicProfile> {
  const problem = checkPublicProfile(p);
  if (problem) throw new Error(problem);
  if (live()) return savePublicLive(prev ?? p, p);
  const clean: PublicProfile = {
    ...p,
    about: p.about.trim(),
    clinics: p.clinics.map((c) => ({ name: c.name.trim(), area: c.area.trim(), city: c.city.trim() })),
    education: p.education.map((e) => ({ ...e, degree: e.degree.trim(), specialisation: e.specialisation.trim(), college: e.college.trim(), university: e.university.trim() })),
    experience: p.experience.map((x) => ({ ...x, role: x.role.trim(), place: x.place.trim(), city: x.city.trim(), about: x.about.trim(), to: x.current ? null : x.to })),
    memberships: p.memberships.trim(),
  };
  write(pKey(userId), clean);
  return clean;
}

export async function getDocument(userId: string): Promise<VerificationDoc | null> {
  return read<VerificationDoc>(dKey(userId));
}

export async function submitDocument(userId: string, f: { name: string; type: string; size: number }): Promise<VerificationDoc> {
  const problem = checkDocument(f);
  if (problem) throw new Error(problem);
  const doc: VerificationDoc = { name: f.name, size: f.size, uploaded_at: new Date().toISOString(), status: "submitted" };
  write(dKey(userId), doc);
  return doc;
}

/** "Priya Sharma" → "Dr. Priya Sharma"; names already starting with Dr stay as they are */
export const drName = (name: string) => (/^dr\.?\s/i.test(name.trim()) ? name.trim() : `Dr. ${name.trim()}`);
