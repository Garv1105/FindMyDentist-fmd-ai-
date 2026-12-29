"use client";

import { ArrowLeft, BadgeCheck, Briefcase, CircleAlert, Check, Clock3, Eye, GraduationCap, Plus, Upload, X } from "lucide-react";
import Image from "next/image";
import Link from "@/components/Link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { IconButton, Panel, Tag, type Tone } from "@/components/app/kit";
import { MultiSelect, Select, type SelectOption } from "@/components/app/Select";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { LANGUAGES, SERVICES } from "@/lib/catalog";
import { account, fmd, initials, type DentistProfile, type Me } from "@/lib/fmd";
import { authChanged, useCouncils, useRequireMe } from "@/lib/me";
import {
  DEGREES,
  drName,
  getDocument,
  getPublicProfile,
  LIMITS,
  newEducation,
  newExperience,
  savePublicProfile,
  submitDocument,
  type Education,
  type Experience,
  type PublicProfile,
  type VerificationDoc,
} from "@/sample/dentist";
import { Ring } from "../explore/bits";
import { DEMO_MODE } from "@/toggle";
import { referenceList } from "@/lib/dentistApi";
import { LiveVerification } from "./LiveVerification";

type Status = DentistProfile["verification_status"];

/** What each verification state means, in words a dentist understands. Shared with the Account page card. */
export const STATUS: Record<Status, { tag: string; tone: Tone; text: (council: string) => string }> = {
  unverified: { tag: "Not verified", tone: "bad", text: () => "FMD hasn't checked these details yet. Until it does, patients see “Registration not yet verified by FMD”." },
  pending: { tag: "Pending", tone: "warn", text: (c) => `Sent for verification. FMD is checking your registration with ${c}.` },
  verified: { tag: "Verified", tone: "ok", text: (c) => `FMD checked your registration with ${c}.` },
  rejected: { tag: "Couldn't verify", tone: "bad", text: () => "FMD couldn't verify these details. Check them and send again." },
};

/** the MDS subjects in India, as suggestions for a qualification's specialisation */
const MDS_SUBJECTS = [
  "Orthodontics and Dentofacial Orthopaedics",
  "Conservative Dentistry and Endodontics",
  "Periodontology",
  "Prosthodontics and Crown & Bridge",
  "Oral and Maxillofacial Surgery",
  "Paediatric and Preventive Dentistry",
  "Oral Medicine and Radiology",
  "Oral and Maxillofacial Pathology",
  "Public Health Dentistry",
];

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** /account/dentist: "Edit profile", laid out like Instagram's: photo card, verification card, then the profile fields */
export function DentistProfilePage() {
  const me = useRequireMe();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [doc, setDoc] = useState<VerificationDoc | null | undefined>(undefined);
  const userId = me?.id;
  useEffect(() => {
    if (!userId) return;
    getPublicProfile(userId).then(setProfile);
    getDocument(userId).then(setDoc);
  }, [userId]);
  if (!me) return <div className="app-panel h-40 animate-pulse" aria-busy />;
  return (
    <div className="mx-auto grid w-full max-w-[1080px] gap-5">
      <div className="flex items-center gap-2">
        <Link href="/account/settings" aria-label="Back to settings" title="Settings" className="-ml-2 grid size-10 place-items-center rounded-full text-ink hover:bg-[var(--surface-glass)]">
          <ArrowLeft className="size-5" strokeWidth={1.75} />
        </Link>
        <h1 className="text-[length:calc(22px*var(--hs))] font-semibold text-ink">Edit profile</h1>
      </div>
      <p className="-mt-2 max-w-[70ch] text-[14.5px] leading-relaxed text-ink-3">Patients see your public profile when they search FMD. FMD checks your registration before your profile shows as verified.</p>
      {!profile || doc === undefined ? (
        <div className="app-panel h-64 animate-pulse" aria-busy />
      ) : (
        <PublicSection
          me={me}
          initial={profile}
          verification={(api) => (DEMO_MODE ? <VerificationForm me={me} doc={doc} onDoc={setDoc} api={api} /> : <LiveVerification me={me} onChange={() => getPublicProfile(me.id).then(api.reload)} />)}
        />
      )}
    </div>
  );
}

export function Section({ id, title, tag, text, children }: { id?: string; title: string; tag?: ReactNode; text?: ReactNode; children: ReactNode }) {
  return (
    <Panel as="section" id={id} className="grid scroll-mt-28 gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[length:calc(17px*var(--ts))] font-medium text-ink">{title}</h2>
        {tag}
      </div>
      {text && <div className="-mt-2 max-w-[60ch] text-[14px] leading-relaxed text-ink-3">{text}</div>}
      {children}
    </Panel>
  );
}

const demoTag = <Tag tone="muted">Demo · saved in this browser</Tag>;
const BLUE = "bg-[color-mix(in_srgb,var(--accent)_78%,black)] text-white hover:bg-[color-mix(in_srgb,var(--accent)_90%,black)]";
/* ---------------- the verification form: registration, education, certificate (FastAPI /me/dentist-profile; the rest is a demo) ---------------- */

/** a numbered step of the form */
function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <fieldset className="grid gap-3 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <legend className="contents">
        <span className="flex items-center gap-2.5">
          <span className={`grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${done ? "bg-emerald-500 text-white" : "bg-[var(--accent)] text-white"}`}>
            {done ? <Check className="size-4" strokeWidth={3} /> : n}
          </span>
          <span className="text-[length:calc(16px*var(--ts))] font-semibold text-ink">{title}</span>
        </span>
      </legend>
      {children}
    </fieldset>
  );
}

/** the big status line: red not verified, yellow pending, green verified */
export function VerifyStatus({ status, className = "" }: { status: Status | null; className?: string }) {
  const s = status ?? "unverified";
  const look = { verified: "text-[var(--tone-ok)]", pending: "text-[var(--tone-warn)]", unverified: "text-[var(--tone-bad)]", rejected: "text-[var(--tone-bad)]" }[s];
  const Icon = s === "verified" ? BadgeCheck : s === "pending" ? Clock3 : CircleAlert;
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold ${look} ${className}`}>
      <Icon className="size-[1.1em]" strokeWidth={2.25} /> {STATUS[s].tag}
    </span>
  );
}

function VerificationForm({ me, doc, onDoc, api }: { me: Me; doc: VerificationDoc | null; onDoc: (d: VerificationDoc) => void; api: FormApi }) {
  const reg = me.dentist_profile;
  const { busy, err, setErr, run } = useRun();
  /** what the last save left the registration as: pending = sent for checking, unverified = saved only */
  const [sent, setSent] = useState<Status | null>(null);
  const councils = useCouncils();
  const [f, setF] = useState({
    council: reg?.council ?? "",
    registration_no: reg?.registration_no ?? "",
    registration_year: reg?.registration_year ? String(reg.registration_year) : "",
  });
  const inputId = useId();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => (setSent(null), setF((x) => ({ ...x, [k]: e.target.value })));
  const status = reg?.verification_status ?? null;
  const resets = reg && reg.verification_status !== "unverified" && (f.council !== reg.council || f.registration_no.trim() !== reg.registration_no);
  const edu = api.p.education;
  const eduOk = edu.length > 0 && edu.every((e) => e.degree.trim() && e.college.trim() && e.year);
  const year = Number(f.registration_year);
  const thisYear = new Date().getFullYear();
  const regOk = !!f.council && !!f.registration_no.trim() && Number.isInteger(year) && year >= 1900 && year <= thisYear;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    try {
      onDoc(await submitDocument(me.id, file));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const submitForm = () => {
    if (!regOk) return setErr("Add your dental council, registration number and the year on your registration certificate.");
    if (!eduOk) return setErr("Add your education: at least your BDS, with the college and the year you passed.");
    if (!doc) return setErr("Upload your registration certificate.");
    run(async () => {
      await api.persist(api.p); // education is part of what FMD checks
      const saved = await account.saveDentistProfile({ council: f.council, registration_no: f.registration_no.trim(), registration_year: year });
      authChanged();
      setSent(saved.verification_status);
    });
  };
  const demo = (path: string) =>
    fmd<void>(path, { method: "POST" }).then(
      () => (setSent(null), authChanged()),
      (e: Error) => setErr(e.message),
    );

  return (
    <section aria-label="Verification" className="grid gap-5 rounded-2xl border border-line bg-[var(--surface)] p-4 sm:p-6">
      <div className="flex flex-wrap items-start gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-full ${status === "verified" ? "bg-emerald-500/15 text-emerald-400" : status === "pending" ? "bg-amber-500/15 text-amber-400" : "bg-rose-500/15 text-rose-400"}`}>
          <BadgeCheck className="size-6" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[length:calc(18px*var(--hs))] font-semibold text-ink">Get verified</h2>
          <p className="text-[13.5px] text-ink-3">Fill in this form and send it. FMD checks it with your dental council; your profile then shows as verified.</p>
        </div>
        <VerifyStatus status={status} className="text-[14.5px]" />
      </div>
      <p className="-mt-2 text-[13.5px] text-ink-2">{reg ? STATUS[reg.verification_status].text(councils.name(reg.council)) : "Add your dental council registration so FMD can verify you."}</p>

      {err && <Notice kind="error">{err}</Notice>}
      {sent === "pending" && <Notice kind="success">Sent for verification. FMD will check your details with {councils.name(f.council)}.</Notice>}
      {sent && sent !== "pending" && <Notice kind="success">Registration saved. FMD verifies it once your certificates and an ID check are in.</Notice>}

      <Step n={1} title="Dental registration" done={regOk}>
        <Field label="Dental council">
          <select className={`${fieldCls} h-11`} value={f.council} onChange={set("council")}>
            <option value="" disabled>
              {councils.list.length ? "Choose the council you're registered with" : "Loading councils…"}
            </option>
            {councils.list.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
          <Field label="Registration number">
            <input className={`${fieldCls} h-11`} value={f.registration_no} onChange={set("registration_no")} maxLength={50} autoComplete="off" placeholder="As printed on your certificate" />
          </Field>
          <Field label="Year of registration">
            <input className={`${fieldCls} h-11`} value={f.registration_year} onChange={set("registration_year")} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder={`e.g. ${thisYear - 5}`} />
          </Field>
        </div>
        {resets && <Notice kind="info">Changing the council or registration number sends your registration back for checking.</Notice>}
      </Step>

      <Step n={2} title="Education" done={eduOk}>
        <p className="-mt-1 text-[13px] text-ink-3">Required. Add your BDS and any MDS, diploma or fellowship, with the college and the year you passed.</p>
        <EducationFields p={api.p} edit={api.edit} />
      </Step>

      <Step n={3} title="Registration certificate" done={!!doc}>
        <p className="-mt-1 text-[13px] text-ink-3">Upload your registration certificate (PDF, JPG or PNG, up to 5 MB). Only FMD&apos;s verification team sees it.</p>
        <label
          htmlFor={inputId}
          className="grid cursor-pointer justify-items-center gap-1.5 rounded-xl border-2 border-dashed border-line-strong px-4 py-6 text-center hover:border-[rgb(var(--accent-rgb)/0.6)] focus-within:outline-2 focus-within:outline-[var(--accent)]"
        >
          {doc ? <Check className="size-6 text-[var(--tone-ok)]" strokeWidth={2.25} /> : <Upload className="size-6 text-[var(--accent)]" strokeWidth={1.75} />}
          <span className="text-[14.5px] font-semibold text-ink">{doc ? "Replace certificate" : "Upload certificate"}</span>
          {doc ? (
            <span className="break-all text-[12.5px] text-ink-2">
              {doc.name} · {kb(doc.size)} · submitted {new Date(doc.uploaded_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            </span>
          ) : (
            <span className="text-[12.5px] text-ink-3">PDF, JPG or PNG</span>
          )}
        </label>
        <input id={inputId} type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
        <span className="w-fit">{demoTag}</span>
      </Step>

      <button type="button" onClick={submitForm} disabled={busy} className={`h-12 rounded-xl text-[length:calc(15px*var(--ts))] font-semibold disabled:opacity-50 ${BLUE}`}>
        {busy ? "Sending…" : status === "verified" ? "Save registration changes" : status === "pending" ? "Update my details" : "Submit for verification"}
      </button>

      {/* frontend demo only: play FMD's verification team, or start the new dentist over */}
      {DEMO_MODE && (
        <div className="grid gap-2 rounded-xl border border-dashed border-line-strong p-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-3">Demo controls</p>
          <p className="text-[12.5px] text-ink-3">
            {!reg
              ? "Fill in the three steps and submit. The status then becomes Pending."
              : reg.verification_status === "verified"
                ? "Verified: your profile shows the blue tick, and you can post in Explore and appear as verified in search."
                : "FMD's team checks the registration with the council. In the demo you can play that part:"}
          </p>
          <div className="flex flex-wrap gap-2">
            {reg && reg.verification_status !== "verified" && (
              <button type="button" onClick={() => demo("/demo/verify")} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-[13px] font-semibold text-white hover:bg-emerald-500">
                <BadgeCheck className="size-4" strokeWidth={2} /> Approve as FMD (demo)
              </button>
            )}
            {reg && (
              <button type="button" onClick={() => demo("/demo/reset-dentist")} className="inline-flex h-9 items-center rounded-lg bg-ink/[0.08] px-3.5 text-[13px] font-semibold text-ink hover:bg-ink/[0.12]">
                Start over (demo)
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** degrees, diplomas and fellowships: part of the verification form (FMD checks them with the registration) */
function EducationFields({ p, edit }: { p: PublicProfile; edit: (patch: Partial<PublicProfile>) => void }) {
  const setEdu = (i: number, patch: Partial<Education>) => edit({ education: p.education.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const thisYear = new Date().getFullYear();
  return (
    <div className="grid gap-2">
      {p.education.map((e, i) => (
        <div key={i} className="grid gap-2 rounded-xl border border-line bg-[var(--surface)] p-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="size-5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">
              {e.degree || "Qualification"}
              {e.specialisation ? ` (${e.specialisation})` : ""}
              {e.year ? ` · ${e.year}` : ""}
            </span>
            <IconButton label={`Remove ${e.degree || "this qualification"}`} className="size-9" onClick={() => edit({ education: p.education.filter((_, j) => j !== i) })}>
              <X className="size-4" strokeWidth={1.5} />
            </IconButton>
          </div>
          <div className="grid gap-2 sm:grid-cols-[150px_1fr]">
            <Field label="Degree">
              <Select value={e.degree} onChange={(v) => setEdu(i, { degree: v })} options={DEGREES.map((d) => ({ value: d, label: d }))} />
            </Field>
            <Field label="Subject or specialisation (optional)">
              <input className={fieldCls} list="fmd-mds-subjects" value={e.specialisation} onChange={(ev) => setEdu(i, { specialisation: ev.target.value })} maxLength={100} placeholder="e.g. Orthodontics" />
            </Field>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_110px]">
            <Field label="College">
              <input className={fieldCls} value={e.college} onChange={(ev) => setEdu(i, { college: ev.target.value })} maxLength={150} placeholder="e.g. Government Dental College" />
            </Field>
            <Field label="University (optional)">
              <input className={fieldCls} value={e.university} onChange={(ev) => setEdu(i, { university: ev.target.value })} maxLength={150} />
            </Field>
            <Field label="Year passed">
              <input className={fieldCls} type="number" inputMode="numeric" min={1960} max={thisYear + 1} value={str(e.year)} onChange={(ev) => setEdu(i, { year: num(ev.target.value) })} placeholder={String(thisYear - 3)} />
            </Field>
          </div>
        </div>
      ))}
      <datalist id="fmd-mds-subjects">
        {MDS_SUBJECTS.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <button
        type="button"
        disabled={p.education.length >= LIMITS.education}
        onClick={() => edit({ education: [...p.education, newEducation()] })}
        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong text-[14px] font-medium text-ink-2 hover:border-[rgb(var(--accent-rgb)/0.6)] hover:text-ink disabled:opacity-40"
      >
        <Plus className="size-4" strokeWidth={1.75} /> Add a qualification
      </button>
    </div>
  );
}

/** Downscale a photo to a small JPEG before it is stored, as the real upload will (PDR §10 image compression). */
async function shrink(file: File, size = 256) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, size / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

const num = (v: string) => (v === "" ? null : Number(v));
const str = (n: number | null) => (n === null ? "" : String(n));

/* ---------------- the public profile (demo, saved in this browser) ---------------- */

type FormApi = { p: PublicProfile; edit: (patch: Partial<PublicProfile>) => void; persist: (p: PublicProfile) => Promise<PublicProfile>; reload: (p: PublicProfile) => void };

const NO_OPTIONS: readonly string[] = [];
/** The backend's names for a fixed list, for the pickers; the demo's own catalogue until they load (or in the demo). */
const plain = (names: readonly string[]): SelectOption[] => names.map((n) => ({ value: n, label: n }));
function useOptions(path: "treatments" | "practice-areas" | "languages", fallback: readonly string[]) {
  const [opts, setOpts] = useState<SelectOption[]>(() => (DEMO_MODE ? plain(fallback) : []));
  useEffect(() => {
    if (!DEMO_MODE)
      referenceList(path).then(
        // the profile stores names; languages show their own script, treatments their group
        (l) => setOpts(l.map((o) => ({ value: o.name, label: o.name, group: o.group ?? null, hint: (o as { native?: string | null }).native ?? null }))),
        () => setOpts(plain(fallback)),
      );
  }, [path, fallback]);
  return opts;
}

function PublicSection({ me, initial, verification }: { me: Me; initial: PublicProfile; verification: (api: FormApi) => ReactNode }) {
  const [p, setP] = useState(initial);
  // what was last loaded or saved: the backend gets only what changed (photo, memberships)
  const [base, setBase] = useState(initial);
  const languageOptions = useOptions("languages", LANGUAGES);
  const treatmentOptions = useOptions("treatments", SERVICES);
  const areaOptions = useOptions("practice-areas", NO_OPTIONS);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const photoId = useId();
  const edit = (patch: Partial<PublicProfile>) => (setSaved(false), setDirty(true), setP((x) => ({ ...x, ...patch })));
  const setClinic = (i: number, k: "name" | "area" | "city", v: string) => edit({ clinics: p.clinics.map((c, j) => (j === i ? { ...c, [k]: v } : c)) });
  const setJob = (i: number, patch: Partial<Experience>) => edit({ experience: p.experience.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const thisYear = new Date().getFullYear();

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) return setErr("Choose a JPG or PNG photo under 10 MB.");
    try {
      edit({ photo: await shrink(file) });
    } catch {
      setErr("Couldn't read that photo. Try a JPG or PNG.");
    }
  };
  /** saves the whole profile (education included); the verification form uses it too */
  const persist = async (next: PublicProfile) => {
    const out = await savePublicProfile(me.id, next, base);
    setP(out);
    setBase(out);
    setDirty(false);
    if (!DEMO_MODE) authChanged(); // the photo shows across the site
    return out;
  };
  const reload = (fresh: PublicProfile) => {
    // the verification steps changed the degrees: take them, keep the rest of the unsaved edits
    setP((x) => ({ ...x, education: fresh.education, years_experience: fresh.years_experience }));
    setBase((x) => ({ ...x, education: fresh.education, years_experience: fresh.years_experience }));
  };
  const save = async () => {
    setErr(null);
    try {
      await persist(p);
      setSaved(true);
      setDirty(false);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const input = `${fieldCls} h-11`;
  const addBtn =
    "flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line-strong text-[14px] font-medium text-ink-2 hover:border-[color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-ink disabled:opacity-40";
  const status = me.dentist_profile?.verification_status ?? "unverified";
  // the section menu (desktop): where each part is, and whether it has something in it
  const nav: [string, string, boolean][] = [
    ["verify", "Verification", status === "verified"],
    ["about", "About you", !!p.about.trim()],
    ["languages", "Languages", p.languages.length > 0],
    ["treatments", "Treatments", p.services.length > 0],
    ...(!DEMO_MODE ? ([["areas", "Areas of practice", (p.areas ?? []).length > 0]] as [string, string, boolean][]) : []),
    ...(DEMO_MODE ? ([["clinics", "Clinics", p.clinics.length > 0]] as [string, string, boolean][]) : []),
    ["work", "Work experience", p.experience.length > 0],
    ["memberships", "Memberships", !!p.memberships.trim()],
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-10">
      <nav aria-label="Profile sections" className="hidden lg:block">
        <ul className="sticky top-28 grid gap-0.5">
          {nav.map(([id, label, done]) => (
            <li key={id}>
              <a href={`#${id}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] text-ink-2 hover:bg-[var(--surface-glass)] hover:text-ink">
                <span className={`grid size-[18px] shrink-0 place-items-center rounded-full ${done ? "bg-[var(--tone-ok)] text-white" : "border border-line-strong"}`}>{done && <Check className="size-3" strokeWidth={3} />}</span>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid min-w-0 grid-cols-1 gap-5">
        {/* photo card */}
        <Panel className="flex items-center gap-4 p-4 sm:p-5">
          <Ring>
            <Avatar name={me.full_name} photo={p.photo} size={64} />
          </Ring>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[length:calc(17px*var(--ts))] font-semibold text-ink">{drName(me.full_name)}</p>
            <p className="truncate text-[14px] text-ink-3">{me.dentist_profile?.specialties[0] || "Dentist"}</p>
            {p.photo && (
              <button type="button" onClick={() => edit({ photo: null })} className="mt-0.5 text-[13px] font-medium text-[var(--tone-bad)] hover:underline">
                Remove photo
              </button>
            )}
          </div>
          <label htmlFor={photoId} className="inline-flex h-10 shrink-0 cursor-pointer items-center rounded-full bg-[var(--accent)] px-4 text-[14px] font-semibold text-white hover:brightness-110 focus-within:outline-2 focus-within:outline-[var(--accent)]">
            {p.photo ? "Change photo" : "Add photo"}
          </label>
          <input id={photoId} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => (pickPhoto(e.target.files?.[0]), (e.target.value = ""))} />
        </Panel>

        <div id="verify" className="scroll-mt-28">
          {verification({ p, edit, persist, reload })}
        </div>

        {/* the public profile: the save bar sticks only while these cards are on screen */}
        <div className="grid grid-cols-1 gap-5">
          <div className="mt-3 grid grid-cols-1 gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[length:calc(20px*var(--hs))] font-semibold text-ink">Public profile</h2>
              {DEMO_MODE && demoTag}
            </div>
            <p className="max-w-[65ch] text-[14.5px] leading-relaxed text-ink-3">What patients see when they find you on FMD. Keep it factual: no guarantees, no claims you can&apos;t back up.</p>
          </div>

          <Section id="about" title="About you" tag={<span className="text-[12.5px] text-ink-3 [font-variant-numeric:tabular-nums]">{p.about.length} / {LIMITS.about}</span>} text="Your approach, the treatments you focus on and who you enjoy treating. Two or three sentences is plenty.">
            <textarea
              aria-label="About you"
              className={`${fieldCls} h-32 resize-none py-3 leading-relaxed`}
              value={p.about}
              onChange={(e) => edit({ about: e.target.value })}
              maxLength={LIMITS.about}
              placeholder="e.g. General dentist for the whole family: check-ups, cleaning, fillings and gentle extractions."
            />
            {!DEMO_MODE ? (
              <p className="flex items-start gap-2 rounded-xl bg-[var(--surface-glass)] px-3.5 py-3 text-[14px] text-ink-2">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
                {p.years_experience !== null
                  ? `${p.years_experience} ${p.years_experience === 1 ? "year" : "years"} of experience, counted by FMD from your verified registration and degrees.`
                  : "FMD counts your years of experience from the registration and degrees it verifies."}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Years of experience">
                  <input className={input} type="number" inputMode="numeric" min={0} max={LIMITS.years} value={str(p.years_experience)} onChange={(e) => edit({ years_experience: num(e.target.value) })} />
                </Field>
                <Field label="Consultation fee from (₹)">
                  <input className={input} type="number" inputMode="numeric" min={0} max={LIMITS.fee} value={str(p.fee_min)} onChange={(e) => edit({ fee_min: num(e.target.value) })} />
                </Field>
                <Field label="Consultation fee to (₹)">
                  <input className={input} type="number" inputMode="numeric" min={0} max={LIMITS.fee} value={str(p.fee_max)} onChange={(e) => edit({ fee_max: num(e.target.value) })} />
                </Field>
              </div>
            )}
          </Section>

          <Section id="languages" title="Languages" tag={<Count n={p.languages.length} />} text="The languages you can consult in. Patients filter by these.">
            <MultiSelect value={p.languages} onChange={(languages) => edit({ languages })} options={languageOptions} addLabel="Add languages" empty="No languages added yet." />
          </Section>

          <Section id="treatments" title="Treatments" tag={<Count n={p.services.length} />} text="What you offer. Patients searching for a treatment find you through this list.">
            <MultiSelect value={p.services} onChange={(services) => edit({ services })} options={treatmentOptions} addLabel="Add treatments" empty="No treatments added yet." />
          </Section>

          {!DEMO_MODE && (
            <Section id="areas" title="Areas of practice" tag={<Count n={(p.areas ?? []).length} />} text="The kinds of dentistry you do. Only a verified MDS makes you a specialist on FMD.">
              <MultiSelect value={p.areas ?? []} onChange={(areas) => edit({ areas })} options={areaOptions} addLabel="Add areas" empty="No areas added yet." />
            </Section>
          )}

          {DEMO_MODE && (
            <Section id="clinics" title="Clinics where you practise" tag={<span className="text-[12.5px] text-ink-3">{p.clinics.length} of {LIMITS.clinics}</span>}>
              <div className="grid gap-2">
                {p.clinics.map((c, i) => (
                  <div key={i} className="grid items-end gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[1.3fr_1fr_1fr_auto]">
                    <Field label="Clinic name">
                      <input className={fieldCls} value={c.name} onChange={(e) => setClinic(i, "name", e.target.value)} maxLength={120} />
                    </Field>
                    <Field label="Area">
                      <input className={fieldCls} value={c.area} onChange={(e) => setClinic(i, "area", e.target.value)} maxLength={80} />
                    </Field>
                    <Field label="City">
                      <input className={fieldCls} value={c.city} onChange={(e) => setClinic(i, "city", e.target.value)} maxLength={80} />
                    </Field>
                    <IconButton label={`Remove ${c.name || "this clinic"}`} onClick={() => edit({ clinics: p.clinics.filter((_, j) => j !== i) })}>
                      <X className="size-4" strokeWidth={1.5} />
                    </IconButton>
                  </div>
                ))}
                <button type="button" disabled={p.clinics.length >= LIMITS.clinics} onClick={() => edit({ clinics: [...p.clinics, { name: "", area: "", city: "" }] })} className={addBtn}>
                  <Plus className="size-4" strokeWidth={1.75} /> Add clinic
                </button>
              </div>
            </Section>
          )}

          <Section
            id="work"
            title="Work experience"
            tag={<span className="text-[12.5px] text-ink-3">{p.experience.length ? `${p.experience.length} of ${LIMITS.experience}` : "Optional"}</span>}
            text="Clinics and hospitals you've worked at, including internships. Leave it empty if you're just starting out."
          >
            <div className="grid gap-3">
              {p.experience.map((x, i) => (
                <div key={i} className="grid gap-3 rounded-2xl border border-line p-4">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Briefcase className="size-4" strokeWidth={1.9} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-ink">{x.role || "New role"}</span>
                      <span className="block truncate text-[13px] text-ink-3">
                        {[x.place, x.from ? `${x.from} – ${x.current ? "now" : (x.to ?? "")}` : ""].filter(Boolean).join(" · ") || "Add the details below"}
                      </span>
                    </span>
                    <IconButton label={`Remove ${x.role || "this job"}`} className="size-9" onClick={() => edit({ experience: p.experience.filter((_, j) => j !== i) })}>
                      <X className="size-4" strokeWidth={1.5} />
                    </IconButton>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Role">
                      <input className={fieldCls} value={x.role} onChange={(ev) => setJob(i, { role: ev.target.value })} maxLength={100} placeholder="e.g. Associate dentist, Intern" />
                    </Field>
                    <Field label="Clinic or hospital">
                      <input className={fieldCls} value={x.place} onChange={(ev) => setJob(i, { place: ev.target.value })} maxLength={150} />
                    </Field>
                  </div>
                  <div className="grid items-end gap-3 sm:grid-cols-[1fr_110px_110px]">
                    <Field label="City (optional)">
                      <input className={fieldCls} value={x.city} onChange={(ev) => setJob(i, { city: ev.target.value })} maxLength={80} />
                    </Field>
                    <Field label="From (year)">
                      <input className={fieldCls} type="number" inputMode="numeric" min={1960} max={thisYear + 1} value={str(x.from)} onChange={(ev) => setJob(i, { from: num(ev.target.value) })} />
                    </Field>
                    <Field label="To (year)">
                      <input className={fieldCls} type="number" inputMode="numeric" min={1960} max={thisYear + 1} value={x.current ? "" : str(x.to)} disabled={x.current} placeholder={x.current ? "Now" : ""} onChange={(ev) => setJob(i, { to: num(ev.target.value) })} />
                    </Field>
                  </div>
                  <label className="flex w-fit cursor-pointer items-center gap-2.5 text-[14px] text-ink-2">
                    <input type="checkbox" checked={x.current} onChange={(ev) => setJob(i, { current: ev.target.checked, to: null })} className="size-[18px] accent-[var(--accent)]" />
                    I work here now
                  </label>
                  <Field label="What you did (optional)">
                    <textarea className={`${fieldCls} h-20 resize-none py-2.5`} value={x.about} onChange={(ev) => setJob(i, { about: ev.target.value })} maxLength={LIMITS.jobAbout} placeholder="e.g. Root canals and crowns; trained new assistants." />
                  </Field>
                </div>
              ))}
              <button type="button" disabled={p.experience.length >= LIMITS.experience} onClick={() => edit({ experience: [...p.experience, newExperience()] })} className={addBtn}>
                <Plus className="size-4" strokeWidth={1.75} /> Add experience
              </button>
            </div>
          </Section>

          <Section id="memberships" title="Memberships and awards" tag={<span className="text-[12.5px] text-ink-3">Optional</span>} text="One per line. Only what you can show proof of.">
            <textarea
              aria-label="Memberships and awards"
              className={`${fieldCls} h-24 resize-none py-3 leading-relaxed`}
              value={p.memberships}
              onChange={(e) => edit({ memberships: e.target.value })}
              maxLength={LIMITS.memberships}
              placeholder={"e.g. Member, Indian Dental Association\nBest outgoing student, 2018"}
            />
          </Section>

          {err && <Notice kind="error">{err}</Notice>}
          {saved && <Notice kind="success">{DEMO_MODE ? "Public profile saved in this browser." : "Public profile saved."}</Notice>}

          {/* save bar: in reach at the bottom of the screen (above the phone's tab bar) while editing the public profile */}
          <div className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] z-10 flex items-center gap-2 rounded-full border border-line bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] p-1.5 shadow-[0_8px_30px_var(--shadow)] backdrop-blur lg:bottom-4">
            <button type="button" onClick={() => setPreview(true)} className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium text-ink-2 hover:bg-[var(--surface-glass)] hover:text-ink">
              <Eye className="size-4" strokeWidth={1.75} /> Preview<span className="hidden sm:inline">&nbsp;as a patient</span>
            </button>
            <div className="ml-auto flex items-center gap-3">
              {dirty && <span className="hidden text-[13px] text-ink-3 sm:inline">Unsaved changes</span>}
              <button type="button" onClick={save} className="h-10 whitespace-nowrap rounded-full bg-[var(--accent)] px-6 text-[14.5px] font-semibold text-white hover:brightness-110">
                Save<span className="hidden sm:inline">&nbsp;public profile</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {preview && (
        <Sheet title="How patients see you" onClose={() => setPreview(false)} wide>
          <PatientView me={me} p={p} />
        </Sheet>
      )}
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className={`text-[12.5px] [font-variant-numeric:tabular-nums] ${n ? "text-ink-2" : "text-ink-3"}`}>{n ? `${n} chosen` : "None yet"}</span>;
}

function Avatar({ name, photo, size }: { name: string; photo: string | null; size: number }) {
  return photo ? (
    <Image src={photo} alt="" width={size} height={size} unoptimized className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-[var(--surface-elevated)] font-semibold text-ink ring-[1.5px] ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]"
      style={{ width: size, height: size, fontSize: size * 0.3 }}
    >
      {initials(name)}
    </span>
  );
}

/** The profile as a patient sees it. Verified only when FMD checked it, and it says what was checked (PDR §4.4, §4.8). */
function PatientView({ me, p }: { me: Me; p: PublicProfile }) {
  const reg = me.dentist_profile;
  const councils = useCouncils();
  const verified = reg?.verification_status === "verified";
  const sub = [reg?.specialties[0], p.years_experience !== null ? `${p.years_experience} years of experience` : null].filter(Boolean).join(" · ");
  const rows: [string, ReactNode][] = [
    ["Qualifications", p.education.map((e) => (e.specialisation ? `${e.degree} (${e.specialisation})` : e.degree)).join(", ")],
    ["Languages", p.languages.join(", ")],
    ["Consultation fee", p.fee_min !== null && p.fee_max !== null ? (p.fee_min === p.fee_max ? rupees(p.fee_min) : `${rupees(p.fee_min)} – ${rupees(p.fee_max)}`) : null],
    [
      "Clinics",
      p.clinics.length ? (
        <ul className="grid gap-0.5">
          {p.clinics.map((c, i) => (
            <li key={i}>
              {c.name} · {[c.area, c.city].filter(Boolean).join(", ")}
            </li>
          ))}
        </ul>
      ) : null,
    ],
  ];
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-4">
        <Avatar name={me.full_name} photo={p.photo} size={72} />
        <div className="min-w-0">
          <p className="text-[length:calc(19px*var(--hs))] font-medium text-ink">{drName(me.full_name)}</p>
          {sub && <p className="text-[14px] text-ink-3">{sub}</p>}
          <p className={`mt-1 flex items-center gap-1.5 text-[13.5px] ${verified ? "text-[var(--tone-ok)]" : "text-ink-3"}`}>
            {verified ? <BadgeCheck className="size-4 shrink-0" strokeWidth={1.75} /> : <CircleAlert className="size-4 shrink-0" strokeWidth={1.75} />}
            {verified ? `Registration checked by FMD with ${councils.name(reg!.council)}` : "Registration not yet verified by FMD"}
          </p>
        </div>
      </div>
      {p.about && <p className="whitespace-pre-line text-[14.5px] text-ink-2">{p.about}</p>}
      <dl className="grid gap-2.5 text-[14px]">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="grid gap-0.5 sm:grid-cols-[160px_1fr]">
              <dt className="text-ink-3">{k}</dt>
              <dd className="text-ink">{v}</dd>
            </div>
          ))}
      </dl>
      {p.education.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-[length:calc(15px*var(--ts))] font-semibold text-ink">Education</h3>
          <ul className="grid gap-2.5">
            {p.education.map((e, i) => (
              <li key={i} className="flex gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[rgb(var(--accent-rgb)/0.15)] text-[var(--accent)]">
                  <GraduationCap className="size-5" strokeWidth={1.75} />
                </span>
                <span className="text-[14px] leading-snug">
                  <span className="block font-semibold text-ink">{e.college}</span>
                  <span className="block text-ink-2">
                    {e.degree}
                    {e.specialisation ? ` (${e.specialisation})` : ""}
                    {e.university ? ` · ${e.university}` : ""}
                  </span>
                  {e.year && <span className="block text-ink-3">{e.year}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.experience.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-[length:calc(15px*var(--ts))] font-semibold text-ink">Experience</h3>
          <ul className="grid gap-2.5">
            {p.experience.map((x, i) => (
              <li key={i} className="flex gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink/[0.06] text-ink-2">
                  <Briefcase className="size-5" strokeWidth={1.75} />
                </span>
                <span className="text-[14px] leading-snug">
                  <span className="block font-semibold text-ink">{x.role}</span>
                  <span className="block text-ink-2">{[x.place, x.city].filter(Boolean).join(", ")}</span>
                  {(x.from || x.current) && (
                    <span className="block text-ink-3">
                      {x.from ?? "?"} – {x.current ? "Present" : (x.to ?? "?")}
                    </span>
                  )}
                  {x.about && <span className="mt-0.5 block text-ink-2">{x.about}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.memberships && (
        <p className="text-[14px] text-ink-2">
          <span className="font-semibold text-ink">Memberships and awards: </span>
          {p.memberships}
        </p>
      )}
      {p.services.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {p.services.map((s) => (
            <Tag key={s} tone="muted">
              {s}
            </Tag>
          ))}
        </div>
      )}
      <p className="text-[12.5px] text-ink-3">Demo preview: search and profile pages come later. Booking buttons appear here once clinics connect their calendars.</p>
    </div>
  );
}
