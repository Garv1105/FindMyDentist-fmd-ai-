/**
 * Frontend-only stand-in for the FastAPI backend, on when NEXT_PUBLIC_FMD_DEMO=1 (see fmd()). Five fixed accounts, one
 * password, OTP always 123456; the "session" is the account id in localStorage. Nothing leaves the browser. A dentist's
 * registration is kept per account in localStorage too, so the new dentist can be taken from sign-up to verified.
 */
import type { Council, DentistProfile, Me } from "./fmd";

export const DEMO_PASSWORD = "Demo@1234";
export const DEMO_OTP = "123456";

const base = {
  email_verified: true, mfa_enabled: false, mfa_method: null, mfa_methods: [], year_of_birth: null, gender: null,
  city: "Bengaluru", created_at: "2026-01-15T10:00:00Z", dentist_profile: null, workspaces: [],
};
const verified = (registration_no: string, specialty: string): DentistProfile => ({
  council: "KA", registration_no, registration_year: 2012, verification_status: "verified", specialties: [specialty],
});

/** the backend's list (server/app/core/dental_councils.py), so the demo's council picker matches production */
const COUNCILS: Council[] = ([
  ["AP", "Andhra Pradesh State Dental Council"], ["AR", "Arunachal Pradesh State Dental Council"], ["AS", "Assam Dental Council"],
  ["BR", "Bihar State Dental Council"], ["CH", "Dental Council of Chandigarh"], ["CG", "Chhattisgarh State Dental Council"],
  ["DL", "Delhi Dental Council"], ["GA", "Goa Dental Council"], ["GJ", "Gujarat State Dental Council"], ["HR", "Haryana State Dental Council"],
  ["HP", "Himachal Pradesh State Dental Council"], ["JK", "Jammu & Kashmir Dental Council"], ["JH", "Jharkhand State Dental Council"],
  ["KA", "Karnataka State Dental Council"], ["KL", "Kerala Dental Council"], ["MP", "Madhya Pradesh State Dental Council"],
  ["MH", "Maharashtra State Dental Council"], ["MN", "Manipur Dental Council"], ["ML", "Meghalaya Dental Council"],
  ["MZ", "Mizoram State Registration Tribunal (Dentists)"], ["NL", "Nagaland State Dental Council"], ["OD", "Odisha State Dental Council"],
  ["PB", "Punjab Dental Council"], ["PY", "Puducherry State Dental Council"], ["RJ", "Rajasthan State Dental Council"],
  ["SK", "Sikkim Dental Registration Tribunal"], ["TN", "Tamil Nadu Dental Council"], ["TS", "Telangana Dental Council"],
  ["TR", "Tripura Dental Council"], ["UP", "Uttar Pradesh State Dental Council"], ["UK", "Uttarakhand Dentists Registration Tribunal"],
  ["WB", "West Bengal Dental Council"],
] as const).map(([code, name]) => ({ code, name }));

export const DEMO_ACCOUNTS: Me[] = [
  { ...base, id: "demo-patient", full_name: "Priya Sharma", phone: "+919000000001", email: "patient@demo.fmd.test", emergency_contact_name: "Rahul Sharma", emergency_contact_phone: "+919000000091" },
  { ...base, id: "demo-dentist", full_name: "Dr. Karthik Iyer", phone: "+919000000002", email: "dentist@demo.fmd.test", dentist_profile: verified("KSDC-A-12345", "Endodontics") },
  {
    ...base, id: "demo-owner", full_name: "Dr. Ananya Rao", phone: "+919000000003", email: "owner@demo.fmd.test",
    dentist_profile: verified("KSDC-A-67890", "Prosthodontics"), workspaces: [{ clinic_id: "smile-studio", clinic_name: "Smile Studio", role: "owner" }],
  },
  // just signed up, no registration yet: the demo of a new dentist getting verified
  { ...base, id: "demo-new-dentist", full_name: "Dr. Meera Nair", phone: "+919000000004", email: "newdentist@demo.fmd.test", created_at: "2026-11-10T09:00:00Z" },
  // a BDS student: FMD Scholar sets her up as a paid student on her first visit (components/scholar/Shell.tsx)
  { ...base, id: "demo-student", full_name: "Rhea Kapoor", phone: "+919000000005", email: "student@demo.fmd.test", city: "Manipal" },
];

/** what each demo account is, for the login page's list */
export const demoRole = (a: Me) =>
  a.id === "demo-new-dentist" ? "New dentist · not verified" : a.id === "demo-student" ? "Dental student · FMD Scholar" : a.workspaces.length ? "Clinic owner" : a.dentist_profile ? "Dentist" : "Patient";

/* a dentist's registration, as this browser's demo saved it (overrides the fixed one) */
const PKEY = (id: string) => `fmd-demo:dentist-profile:${id}`;
const savedProfile = (id: string): DentistProfile | null | undefined => {
  try {
    const v = localStorage.getItem(PKEY(id));
    return v === null ? undefined : (JSON.parse(v) as DentistProfile | null);
  } catch {
    return undefined;
  }
};
const keepProfile = (id: string, p: DentistProfile | null | undefined) => {
  try {
    if (p === undefined) localStorage.removeItem(PKEY(id));
    else localStorage.setItem(PKEY(id), JSON.stringify(p));
  } catch {
    // remembered for this visit only: nothing to do
  }
};
/** read-modify-write one localStorage key; null removes it */
const store = (key: string, next: (v: string | null) => string | null) => {
  try {
    const v = next(localStorage.getItem(key));
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, v);
  } catch {
    // storage blocked: nothing to do
  }
};
/* profile edits (PATCH /me), as this browser's demo saved them */
const DKEY = (id: string) => `fmd-demo:details:${id}`;
type Details = Pick<Me, "full_name" | "year_of_birth" | "gender" | "city" | "emergency_contact_name" | "emergency_contact_phone">;
const savedDetails = (id: string): Partial<Details> => {
  try {
    return JSON.parse(localStorage.getItem(DKEY(id)) ?? "{}");
  } catch {
    return {};
  }
};
const withProfile = (a: Me): Me => {
  const p = savedProfile(a.id);
  return { ...a, ...savedDetails(a.id), ...(p === undefined ? {} : { dentist_profile: p }) };
};
const GENDERS = ["female", "male", "other", "undisclosed"];

const KEY = "fmd-demo-session";
const session = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (id: string | null) => { try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch {} },
};

/** "98765 43210", "+91 98765-43210" or an email → the demo account, if any */
export const findDemo = (login: unknown) => {
  const s = String(login ?? "").trim().toLowerCase();
  const digits = s.replace(/\D/g, "").slice(-10);
  return DEMO_ACCOUNTS.find((a) => a.email === s || (digits.length === 10 && a.phone.endsWith(digits)));
};

const res = (status: number, data?: unknown) => new Response(data === undefined ? null : JSON.stringify(data), { status });
const err = (status: number, message: string) => res(status, { error: { code: "demo", message } });
const ONLY = "Use a demo account: 90000 00001, 90000 00002, 90000 00003 or 90000 00004.";

/** Answers like the backend would, as a Response, so fmd() handles it exactly as a real one. */
export function demoFetch(path: string, init: { method?: string; body?: unknown }): Response {
  const b = (init.body ?? {}) as Record<string, string>;
  const found = DEMO_ACCOUNTS.find((a) => a.id === session.get());
  const me = found && withProfile(found);
  const signIn = (a: Me) => {
    session.set(a.id);
    // the new dentist picked "Dentist" when signing up (sample/onboarding keeps that per user)
    if (a.id === "demo-new-dentist") store("fmd-demo:account-type:demo-new-dentist", (v) => v ?? JSON.stringify("dentist"));
    return res(200, withProfile(a));
  };

  switch (`${init.method ?? (init.body === undefined ? "GET" : "POST")} ${path}`) {
    case "POST /auth/login/password": {
      const a = findDemo(b.login);
      return a && b.password === DEMO_PASSWORD ? signIn(a) : err(401, `Wrong number or password. ${ONLY} Password ${DEMO_PASSWORD}.`);
    }
    case "POST /auth/otp":
      if (b.purpose === "signup") return err(403, `Sign-up is off in the demo. ${ONLY}`);
      if (b.purpose === "reset_password") return err(403, `Passwords can't be changed in the demo. It is ${DEMO_PASSWORD}.`);
      return findDemo(b.identifier) ? res(204) : err(404, ONLY);
    case "GET /auth/otp/dev":
      return res(200, { code: DEMO_OTP });
    case "POST /auth/login/otp": {
      const a = findDemo(b.identifier);
      return a && b.code === DEMO_OTP ? signIn(a) : err(401, "Wrong code.");
    }
    case "GET /auth/me":
      if (me?.id === "demo-new-dentist") store("fmd-demo:account-type:demo-new-dentist", (v) => v ?? JSON.stringify("dentist"));
      return me ? res(200, me) : err(401, "Signed out (demo)"); // not the backend's "Not authenticated", so no refresh
    case "POST /auth/logout":
    case "POST /auth/logout-all":
      session.set(null);
      return res(204);
    case "PATCH /me": {
      if (!me) return err(401, "Signed out (demo)");
      const full_name = String(b.full_name ?? "").trim();
      if (!full_name || full_name.length > 200) return err(422, "Enter your name.");
      const year = b.year_of_birth == null || b.year_of_birth === "" ? null : Number(b.year_of_birth);
      if (year !== null && !(Number.isInteger(year) && year >= 1900 && year <= 2100)) return err(422, "Enter a valid year of birth.");
      const gender = b.gender || null;
      if (gender !== null && !GENDERS.includes(gender)) return err(422, "Choose a gender from the list.");
      const city = String(b.city ?? "").trim().slice(0, 100) || null;
      const emergency_contact_name = String(b.emergency_contact_name ?? "").trim().slice(0, 200) || null;
      const emergency_contact_phone = b.emergency_contact_phone || null;
      if (!emergency_contact_name !== !emergency_contact_phone) return err(422, "Give both a name and a number for the emergency contact.");
      store(DKEY(me.id), () => JSON.stringify({ full_name, year_of_birth: year, gender, city, emergency_contact_name, emergency_contact_phone } satisfies Details));
      return res(200, withProfile(found!));
    }
    case "POST /me/password":
      return err(403, `Passwords can't be changed in the demo. It is ${DEMO_PASSWORD}.`);
    case "GET /reference/dental-councils":
      return res(200, COUNCILS);
    case "GET /me/dentist-profile":
      if (!me) return err(401, "Signed out (demo)");
      return me.dentist_profile ? res(200, me.dentist_profile) : err(404, "No dentist profile yet");
    case "GET /me/sessions":
      if (!me) return err(401, "Signed out (demo)");
      return res(200, [{ id: "demo", created_at: me.created_at, last_seen_at: new Date().toISOString(), auth_method: "password", ip: null, user_agent: globalThis.navigator?.userAgent ?? null, current: true }]);
    case "PUT /me/dentist-profile": {
      if (!me) return err(401, "Signed out (demo)");
      const council = String(b.council ?? "").trim().toUpperCase();
      const registration_no = String(b.registration_no ?? "").trim();
      const registration_year = Number(b.registration_year);
      if (!COUNCILS.some((c) => c.code === council)) return err(422, "Choose your State Dental Council from the list");
      if (!registration_no) return err(422, "Add your registration number.");
      if (!(Number.isInteger(registration_year) && registration_year >= 1900)) return err(422, "Enter the year on your registration certificate.");
      if (registration_year > new Date().getFullYear()) return err(422, "Registration year can't be in the future");
      const was = me.dentist_profile;
      // the backend's rule: a new or changed council/number goes back for checking; other edits keep the status
      const same = was && was.council === council && was.registration_no === registration_no;
      const p: DentistProfile = {
        council,
        registration_no,
        registration_year,
        verification_status: same ? was.verification_status : "pending",
        specialties: was?.specialties ?? [],
      };
      keepProfile(me.id, p);
      return res(200, p);
    }
    // demo only: play FMD's verification team approving the registration, or start the new dentist over
    case "POST /demo/verify": {
      if (!me?.dentist_profile) return err(409, "Add your registration first.");
      keepProfile(me.id, { ...me.dentist_profile, verification_status: "verified" });
      return res(204);
    }
    case "POST /demo/reset-dentist":
      if (!me) return err(401, "Signed out (demo)");
      keepProfile(me.id, undefined);
      store(`fmd-demo:dentist-doc:${me.id}`, () => null);
      return res(204);
    default:
      return err(501, "Not available in the frontend demo.");
  }
}
