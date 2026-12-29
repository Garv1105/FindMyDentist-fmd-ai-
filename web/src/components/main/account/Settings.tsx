"use client";

import { ArrowLeft, ChevronDown, Inbox, ChevronRight, CreditCard, KeyRound, Pencil, Lock, LogOut, Mail, Monitor, ShieldCheck, SlidersHorizontal, Smartphone, Stethoscope, UserRound, type LucideIcon } from "lucide-react";
import Link from "@/components/Link";
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Button, Panel, Tag } from "@/components/app/kit";
import { EmergencyFields } from "@/components/app/EmergencyFields";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { OtpStep, PasswordInput, PasswordRules, useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { account, deviceName, emergencyProblem, fmtPhone, indianMobile, initials, passwordRules, reference, type Me, type ProfileUpdate, type Session } from "@/lib/fmd";
import { DEMO_MODE } from "@/toggle";
import { AddressSearch } from "./AddressSearch";
import { ClinicLinks } from "./ClinicLinks";
import { authChanged, logout, useCouncils, useRequireMe } from "@/lib/me";
import { ACCOUNT_TYPES, getAccountType, type AccountType } from "@/sample/onboarding";
import { Ring } from "../explore/bits";
import { STATUS } from "./Dentist";

/* ---------------- formatting ---------------- */

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const rtf = new Intl.RelativeTimeFormat("en-IN", { numeric: "auto" });
function ago(iso: string) {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 60) return "just now";
  if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}
const METHOD: Record<string, string> = { signup: "signed up", password: "password", otp: "OTP", mfa: "password and code" };

const submit = (fn: () => void) => (e: FormEvent) => {
  e.preventDefault();
  fn();
};

/* ---------------- /account/settings: one simple, grouped list ---------------- */

type Open = "profile" | "password" | "email" | "email-verify" | "email-remove" | "mfa-on" | "mfa-off" | "logout-all" | null;
type Expand = "email" | "mfa" | "devices" | null;

/** a titled group of rows in one rounded box */
function Group({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-label={title} className="grid scroll-mt-24 gap-2">
      <h2 className="px-1 text-[13px] font-semibold text-ink-3">{title}</h2>
      <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-line bg-[var(--surface)]">{children}</div>
    </section>
  );
}

const rowCls = "flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-ink/[0.04]";
function RowBody({ icon: Icon, label, sub, tag, tone = "" }: { icon: LucideIcon; label: string; sub?: ReactNode; tag?: ReactNode; tone?: string }) {
  return (
    <>
      <span className={`grid size-10 shrink-0 place-items-center rounded-full bg-ink/[0.06] ${tone || "text-ink-2"}`}>
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[length:calc(15px*var(--ts))] font-medium ${tone || "text-ink"}`}>{label}</span>
        {sub && <span className="block truncate text-[13px] text-ink-3">{sub}</span>}
      </span>
      {tag}
    </>
  );
}
function LinkRow({ href, ...body }: { href: string } & Parameters<typeof RowBody>[0]) {
  return (
    <Link href={href} className={rowCls}>
      <RowBody {...body} />
      <ChevronRight className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
    </Link>
  );
}
function ExpandRow({ open, onToggle, children, ...body }: { open: boolean; onToggle: () => void; children: ReactNode } & Parameters<typeof RowBody>[0]) {
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={onToggle} className={rowCls}>
        <RowBody {...body} />
        <ChevronDown className={`size-5 shrink-0 text-ink-3 transition-transform duration-300 ${open ? "rotate-180" : ""}`} strokeWidth={1.75} />
      </button>
      {open && <div className="fmd-enter border-t border-line bg-ink/[0.02]">{children}</div>}
    </div>
  );
}

/** /account/settings: account type, dentist profile, email, two-step verification, devices, membership, personalisation and privacy (FastAPI /me/*). */
export function AccountSettings() {
  const { name: councilName } = useCouncils();
  const me = useRequireMe();
  const [open, setOpen] = useState<Open>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // a link to #security or #devices (notifications, the privacy page) opens that row
  const [expand, setExpand] = useState<Expand>(() => {
    const h = typeof window === "undefined" ? "" : location.hash;
    return h === "#devices" ? "devices" : h === "#security" ? "email" : null;
  });
  const [type, setType] = useState<AccountType | null | undefined>(undefined);
  const userId = me?.id;
  useEffect(() => {
    if (userId) getAccountType(userId).then(setType);
  }, [userId]);
  if (!me) return <div className="app-panel h-40 animate-pulse" aria-busy />;

  const close = () => setOpen(null);
  const done = (msg: string) => {
    setOpen(null);
    setFlash(msg);
    authChanged();
  };
  const show = (o: Open) => (setFlash(null), setOpen(o));
  const toggle = (e: Expand) => setExpand((x) => (x === e ? null : e));
  const t = type ? ACCOUNT_TYPES[type] : null;
  const dp = me.dentist_profile;
  const emailTag = !me.email ? <Tag tone="muted">Not added</Tag> : me.email_verified ? <Tag tone="ok">Verified</Tag> : <Tag tone="warn">Not verified</Tag>;

  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-6">
      <div className="flex items-center gap-2">
        <Link href="/account" aria-label="Back to your profile" title="Your profile" className="-ml-2 grid size-10 place-items-center rounded-full text-ink hover:bg-[var(--surface-glass)]">
          <ArrowLeft className="size-5" strokeWidth={1.75} />
        </Link>
        <h1 className="text-[length:calc(22px*var(--hs))] font-semibold text-ink">Settings</h1>
      </div>

      {/* who's signed in */}
      <Link href="/account" className="flex items-center gap-4 rounded-2xl border border-line bg-[var(--surface)] p-4 transition-colors hover:bg-ink/[0.04]">
        <Ring>
          <Avatar me={me} size={56} />
        </Ring>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[length:calc(17px*var(--ts))] font-semibold text-ink">{me.full_name}</span>
          <span className="block text-[14px] text-ink-3">{fmtPhone(me.phone)}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
      </Link>

      {flash && <Notice kind="success">{flash}</Notice>}
      {!DEMO_MODE && <ClinicLinks />}

      <Group id="profile" title="Your account">
        <button type="button" onClick={() => show("profile")} className={rowCls}>
          <RowBody
            icon={Pencil}
            label="Profile details"
            sub={[me.full_name, me.city, me.year_of_birth && `Born ${me.year_of_birth}`].filter(Boolean).join(" · ")}
          />
          <ChevronRight className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
        </button>
        <LinkRow
          href="/onboarding?next=%2Faccount%2Fsettings"
          icon={UserRound}
          label="Account type"
          sub={
            type === undefined
              ? "…"
              : t
                ? `${t.label} · ${t.price}${t.yearly ? ". Works as a free account until the membership is paid." : ""}`
                : "Tell us how you use FMD, so we show you the right things."
          }
          tag={<Tag tone="muted">Demo</Tag>}
        />
        <LinkRow
          href="/account/dentist"
          icon={Stethoscope}
          label={dp ? "Edit dentist profile" : "Set up dentist profile"}
          sub={dp ? `${councilName(dp.council)} · Registration no. ${dp.registration_no}` : "Are you a dentist? Add your registration so patients can find you on FMD."}
          tag={dp ? <Tag tone={STATUS[dp.verification_status].tone}>{STATUS[dp.verification_status].tag}</Tag> : type === "dentist" ? <Tag tone="bad">Not verified</Tag> : undefined}
        />
        {dp && !DEMO_MODE && <LinkRow href="/account/visit-requests" icon={Inbox} label="Visit requests" sub="Patients who asked to see you. Accept with a time, or decline." />}
      </Group>

      <Group id="security" title="Security">
        <button type="button" onClick={() => show("password")} className={rowCls}>
          <RowBody icon={KeyRound} label="Password" sub="Change the password you log in with" />
          <ChevronRight className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
        </button>
        <ExpandRow open={expand === "email"} onToggle={() => toggle("email")} icon={Mail} label="Email" sub={me.email ?? "Add an email to log in with it"} tag={emailTag}>
          <EmailCard me={me} show={show} flat />
        </ExpandRow>
        <ExpandRow
          open={expand === "mfa"}
          onToggle={() => toggle("mfa")}
          icon={ShieldCheck}
          label="Two-step verification"
          sub={me.mfa_enabled ? "A text code when you log in with your password" : "Add a second step when you log in"}
          tag={me.mfa_enabled ? <Tag tone="ok">On</Tag> : <Tag tone="muted">Off</Tag>}
        >
          <Card
            flat
            title="Two-step verification"
            text={
              me.mfa_enabled
                ? `Logging in with your password also needs a code we text to ${fmtPhone(me.phone)}.`
                : `Add a second step: when you log in with your password, we'll also text a code to ${fmtPhone(me.phone)}.`
            }
          >
            {me.mfa_enabled ? (
              <Button variant="secondary" size="sm" onClick={() => show("mfa-off")}>
                Turn off
              </Button>
            ) : (
              <Button size="sm" onClick={() => show("mfa-on")}>
                Turn on
              </Button>
            )}
          </Card>
        </ExpandRow>
        <div id="devices" className="scroll-mt-24">
          <ExpandRow open={expand === "devices"} onToggle={() => toggle("devices")} icon={Monitor} label="Where you're logged in" sub="Your devices, and logging out of them">
            <Devices onSignOutAll={() => show("logout-all")} flat />
          </ExpandRow>
        </div>
      </Group>

      <Group id="more" title="Membership and privacy">
        <LinkRow href="/membership" icon={CreditCard} label="Membership" sub="Your plan, renewal, usage, payments and receipts." />
        <LinkRow href="/account/personalisation" icon={SlidersHorizontal} label="Personalisation" sub="What Explore and suggestions use, and how to change or reset it." />
        <LinkRow href="/account/privacy" icon={Lock} label="Privacy and data" sub="Your consents, which messages you get, a copy of your data, or deleting your account." />
      </Group>

      <Group title="Session">
        <button type="button" onClick={() => logout().catch(() => setFlash(null))} className={rowCls}>
          <RowBody icon={LogOut} label="Log out" tone="text-[var(--tone-bad)]" />
        </button>
      </Group>

      {open === "profile" && <ProfileSheet me={me} onDone={() => done("Profile saved.")} onClose={close} />}
      {open === "password" && <ChangePasswordSheet onClose={close} />}
      {(open === "email" || open === "email-verify") && <EmailSheet me={me} verifyOnly={open === "email-verify"} onDone={done} onClose={close} />}
      {open === "email-remove" && <RemoveEmailSheet me={me} onDone={() => done("Email removed.")} onClose={close} />}
      {open === "mfa-on" && <MfaOnSheet me={me} onDone={() => done("Two-step verification is on.")} onClose={close} />}
      {open === "mfa-off" && (
        <PasswordSheet
          title="Turn off two-step verification"
          text="Logging in with your password will no longer ask for a code."
          action="Turn off"
          onConfirm={(pw) => account.disableMfa(pw)}
          onDone={() => done("Two-step verification is off.")}
          onClose={close}
        />
      )}
      {open === "logout-all" && <LogoutAllSheet onClose={close} />}
    </div>
  );
}

/** A settings card; `flat` drops the box and the title, for use inside an opened row. */
function Card({ title, tag, text, children, flat = false }: { title: string; tag?: ReactNode; text: ReactNode; children?: ReactNode; flat?: boolean }) {
  if (flat)
    return (
      <div className="grid gap-3 px-4 py-4 sm:pl-[70px]">
        <div className="text-[14px] text-ink-2">{text}</div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    );
  return (
    <Panel as="section" className="flex flex-col gap-3 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[length:calc(17px*var(--ts))] font-medium text-ink">{title}</h2>
        {tag}
      </div>
      <div className="text-[14.5px] text-ink-2">{text}</div>
      {children && <div className="mt-auto flex flex-wrap gap-2 pt-1">{children}</div>}
    </Panel>
  );
}

/* ---------------- email ---------------- */

function EmailCard({ me, show, flat = false }: { me: Me; show: (o: Open) => void; flat?: boolean }) {
  if (!me.email)
    return (
      <Card flat={flat} title="Email" tag={<Tag tone="muted">Not added</Tag>} text="Add an email to log in with it and to get security alerts.">
        <Button size="sm" onClick={() => show("email")}>
          Add email
        </Button>
      </Card>
    );
  const remove = (
    <Button variant="secondary" size="sm" onClick={() => show("email-remove")}>
      Remove
    </Button>
  );
  if (!me.email_verified)
    return (
      <Card flat={flat}
        title="Email"
        tag={<Tag tone="warn">Not verified</Tag>}
        text={
          <>
            <span className="break-all font-medium text-ink">{me.email}</span>
            <br />
            Verify it before you can log in with it.
          </>
        }
      >
        <Button size="sm" onClick={() => show("email-verify")}>
          Verify
        </Button>
        {remove}
      </Card>
    );
  return (
    <Card flat={flat}
      title="Email"
      tag={<Tag tone="ok">Verified</Tag>}
      text={
        <>
          <span className="break-all font-medium text-ink">{me.email}</span>
          <br />
          You can log in with it, and we send security alerts here.
        </>
      }
    >
      <Button variant="secondary" size="sm" onClick={() => show("email")}>
        Change
      </Button>
      {remove}
    </Card>
  );
}

/**
 * Add, change or verify the email. Adding (or verifying) sends a code to the email. Replacing a verified email is first
 * confirmed with a code texted to the phone (POST /me/email/change-start), then the new email gets its own code.
 */
function EmailSheet({ me, verifyOnly, onDone, onClose }: { me: Me; verifyOnly: boolean; onDone: (msg: string) => void; onClose: () => void }) {
  const changing = me.email_verified && !verifyOnly;
  const { busy, err, run } = useRun();
  const [step, setStep] = useState<"form" | "phone" | "code">("form");
  const [email, setEmail] = useState(verifyOnly ? (me.email ?? "") : "");
  // once saved, the new email is unverified, so sending its code again needs no phone code
  const sendToEmail = () => account.addEmail(email.trim());

  return (
    <Sheet title={verifyOnly ? "Verify your email" : changing ? "Change email" : "Add email"} onClose={onClose}>
      <div className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        {step === "form" && (
          <form
            onSubmit={submit(() =>
              run(async () => {
                if (changing) {
                  await account.startEmailChange();
                  setStep("phone");
                  return;
                }
                await sendToEmail();
                authChanged(); // the backend has saved the address as unverified
                setStep("code");
              }),
            )}
            className="grid gap-4"
          >
            {verifyOnly ? (
              <p className="text-[14.5px] text-ink-2">
                We&apos;ll send a 6-digit code to <span className="break-all font-medium text-ink">{email}</span>.
              </p>
            ) : (
              <Field label={changing ? "New email" : "Email"} hint={changing ? `First we'll text a code to ${fmtPhone(me.phone)} to confirm it's you.` : undefined}>
                <input className={fieldCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={320} required />
              </Field>
            )}
            <Button type="submit" disabled={busy || !email.trim()}>
              {busy ? "Sending…" : "Send code"}
            </Button>
          </form>
        )}
        {step === "phone" && (
          <OtpStep
            to={fmtPhone(me.phone)}
            busy={busy}
            run={run}
            onResend={account.startEmailChange}
            onBack={() => setStep("form")}
            onCode={(code) =>
              run(async () => {
                await account.addEmail(email.trim(), code);
                authChanged(); // your old email is replaced by the new, unverified one
                setStep("code");
              })
            }
          />
        )}
        {step === "code" && (
          <OtpStep
            to={email.trim()}
            busy={busy}
            run={run}
            onResend={sendToEmail}
            onBack={() => setStep("form")}
            onCode={(code) =>
              run(async () => {
                await account.verifyEmail(code);
                onDone("Email verified.");
              })
            }
          />
        )}
      </div>
    </Sheet>
  );
}

/** Removing the email is confirmed with a code texted to the phone (POST /me/email/remove, then DELETE /me/email). */
function RemoveEmailSheet({ me, onDone, onClose }: { me: Me; onDone: () => void; onClose: () => void }) {
  const { busy, err, run } = useRun();
  const [step, setStep] = useState<"intro" | "code">("intro");
  return (
    <Sheet title="Remove email" onClose={onClose}>
      <div className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        {step === "intro" ? (
          <>
            <p className="text-[14.5px] text-ink-2">
              You won&apos;t be able to log in with <span className="break-all font-medium text-ink">{me.email}</span> or get security alerts there. To confirm, we&apos;ll
              text a code to <span className="font-medium text-ink">{fmtPhone(me.phone)}</span>.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button disabled={busy} onClick={() => run(async () => (await account.startEmailRemove(), setStep("code")))}>
                {busy ? "Sending…" : "Send code"}
              </Button>
            </div>
          </>
        ) : (
          <OtpStep
            to={fmtPhone(me.phone)}
            busy={busy}
            run={run}
            onResend={account.startEmailRemove}
            onBack={() => setStep("intro")}
            onCode={(code) => run(async () => (await account.removeEmail(code), onDone()))}
          />
        )}
      </div>
    </Sheet>
  );
}

/* ---------------- profile details and password ---------------- */

const GENDERS: [NonNullable<ProfileUpdate["gender"]>, string][] = [
  ["female", "Female"],
  ["male", "Male"],
  ["other", "Other"],
  ["undisclosed", "Prefer not to say"],
];

/**
 * Personal details (PATCH /me). The backend replaces the whole set on every save, so the form always sends all of it:
 * a field left out would be cleared. With the backend: date of birth, photo, a full address (the PIN code fills in
 * city and state) and an emergency contact; the frontend demo keeps only name, year of birth, gender and city.
 */
function ProfileSheet({ me, onDone, onClose }: { me: Me; onDone: () => void; onClose: () => void }) {
  const { busy, err, setErr, run } = useRun();
  const [f, setF] = useState({
    name: me.full_name,
    year: me.year_of_birth ? String(me.year_of_birth) : "",
    dob: me.date_of_birth ?? "",
    gender: me.gender ?? "",
    line1: me.address_line1 ?? "",
    line2: me.address_line2 ?? "",
    landmark: me.landmark ?? "",
    city: me.city ?? "",
    state: me.state ?? "",
    pin: me.postal_code ?? "",
    country: me.country ?? "IN",
    ecName: me.emergency_contact_name ?? "",
    ecPhone: (me.emergency_contact_phone ?? "").replace(/^\+91/, ""),
  });
  const set = <K extends keyof typeof f>(k: K, v: string) => setF((p) => ({ ...p, [k]: v }));
  const [states, setStates] = useState<{ code: string; name: string }[]>([]);
  const [countries, setCountries] = useState<string[]>(["IN"]);
  const [lookup, setLookup] = useState<{ pin: string; note: string } | null>(null);
  const [locating, setLocating] = useState(false);
  useEffect(() => {
    if (DEMO_MODE) return;
    reference.states().then(setStates, () => setStates([]));
    reference.countries().then(setCountries, () => setCountries(["IN"]));
  }, []);
  const india = f.country === "IN";
  const countryName = (code: string) => {
    try {
      return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
    } catch {
      return code;
    }
  };
  /** "Use my location": the backend turns it into city, state, area and PIN code; the flat or house stays the user's */
  const locate = () => {
    if (!navigator.geolocation) return setErr("This browser can't share your location. Type the address instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        account.reverse(pos.coords.latitude, pos.coords.longitude).then(
          (g) => {
            setLocating(false);
            setF((p) => ({
              ...p,
              country: g.country ?? p.country,
              state: g.state ?? p.state,
              city: g.city ?? p.city,
              line2: p.line2 || (g.address_line2 ?? ""),
              pin: g.postal_code ?? p.pin,
            }));
          },
          (e: Error) => (setLocating(false), setErr(e.message)),
        ),
      () => (setLocating(false), setErr("Couldn't get your location. Type the address instead.")),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };
  // a full PIN code looks up its city and state (the user can still change them)
  const pin = f.pin;
  useEffect(() => {
    if (DEMO_MODE || !india || !/^[1-9]\d{5}$/.test(pin)) return;
    let live = true;
    account.pincode(pin).then(
      (r) => {
        if (!live) return;
        setF((p) => ({ ...p, city: p.city || r.city, state: p.state || (r.state ?? "") }));
        setLookup({ pin, note: `${r.city}${r.state ? `, ${states.find((x) => x.code === r.state)?.name ?? r.state}` : ""}` });
      },
      () => undefined, // no match: the user types city and state themselves
    );
    return () => void (live = false);
  }, [pin, states, india]);
  const pinNote = lookup?.pin === pin ? lookup.note : null;
  const thisYear = new Date().getFullYear();
  const today = new Date().toISOString().slice(0, 10);
  const save = () => {
    const year = f.year.trim() ? Number(f.year) : null;
    if (DEMO_MODE && year !== null && !(Number.isInteger(year) && year >= 1900 && year <= thisYear)) return setErr(`Enter a year between 1900 and ${thisYear}.`);
    const address = [f.line1, f.line2, f.landmark, f.city, f.state, f.pin].some((v) => v.trim());
    if (!DEMO_MODE && address && !(f.line1.trim() && f.city.trim() && f.state && f.pin.trim()))
      return setErr(`Add the flat or house, city, state and ${india ? "PIN code" : "postal code"} to complete your address, or clear it.`);
    const ec = emergencyProblem(f.ecName, f.ecPhone, me.phone);
    if (ec) return setErr(ec);
    run(async () => {
      const t = (v: string) => v.trim() || null;
      const emergency = { emergency_contact_name: f.ecName.trim(), emergency_contact_phone: indianMobile(f.ecPhone) };
      await account.updateProfile(
        DEMO_MODE
          ? { full_name: f.name.trim(), year_of_birth: year, gender: (f.gender || null) as ProfileUpdate["gender"], city: t(f.city), ...emergency }
          : {
              full_name: f.name.trim(),
              date_of_birth: f.dob || null,
              year_of_birth: f.dob ? Number(f.dob.slice(0, 4)) : me.year_of_birth,
              gender: (f.gender || null) as ProfileUpdate["gender"],
              address_line1: t(f.line1),
              address_line2: t(f.line2),
              landmark: t(f.landmark),
              city: t(f.city),
              state: t(f.state),
              postal_code: t(f.pin),
              country: f.country,
              ...emergency,
            },
      );
      onDone();
    });
  };
  return (
    <Sheet title="Profile details" onClose={onClose}>
      <form onSubmit={submit(save)} className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        {!DEMO_MODE && <PhotoField me={me} />}
        <Field label="Full name">
          <input className={fieldCls} value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" maxLength={200} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {DEMO_MODE ? (
            <Field label="Year of birth" hint="Optional">
              <input className={fieldCls} value={f.year} onChange={(e) => set("year", e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="bday-year" placeholder="1990" />
            </Field>
          ) : (
            <Field label="Date of birth" hint="Optional">
              <input className={fieldCls} type="date" value={f.dob} min="1900-01-01" max={today} onChange={(e) => set("dob", e.target.value)} autoComplete="bday" />
            </Field>
          )}
          <Field label="Gender" hint="Optional">
            <select className={fieldCls} value={f.gender} onChange={(e) => set("gender", e.target.value)}>
              <option value="">Not set</option>
              {GENDERS.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {DEMO_MODE ? (
          <Field label="City" hint="Optional">
            <input className={fieldCls} value={f.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" maxLength={100} />
          </Field>
        ) : (
          <>
            <fieldset className="grid gap-3 border-t border-line pt-4">
              <legend className="mb-1 text-[length:calc(15px*var(--ts))] font-semibold text-ink">
                Address <span className="text-[13px] font-normal text-ink-3">optional · for clinics and records</span>
              </legend>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[200px] flex-1">
                  <Field label="Country">
                    <select className={fieldCls} value={f.country} onChange={(e) => setF((p) => ({ ...p, country: e.target.value, state: "", pin: "" }))} autoComplete="country">
                      {countries.map((c) => (
                        <option key={c} value={c}>
                          {countryName(c)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Button variant="secondary" size="sm" className="h-11" disabled={locating} onClick={locate}>
                  {locating ? "Finding you…" : "Use my location"}
                </Button>
              </div>
              {india && !DEMO_MODE && (
                <AddressSearch
                  onPick={(a) =>
                    setF((p) => ({
                      ...p,
                      line1: a.address_line1 ?? p.line1,
                      line2: [a.address_line2, a.locality].filter(Boolean).join(", ") || p.line2,
                      city: a.city ?? p.city,
                      state: a.state ?? p.state,
                      pin: a.postal_code ?? p.pin,
                    }))
                  }
                />
              )}
              <Field label="Flat, house or building">
                <input className={fieldCls} value={f.line1} onChange={(e) => set("line1", e.target.value)} autoComplete="address-line1" maxLength={200} />
              </Field>
              <Field label="Street and area" hint="Optional">
                <input className={fieldCls} value={f.line2} onChange={(e) => set("line2", e.target.value)} autoComplete="address-line2" maxLength={200} />
              </Field>
              <Field label="Landmark" hint="Optional">
                <input className={fieldCls} value={f.landmark} onChange={(e) => set("landmark", e.target.value)} maxLength={100} placeholder="Near the metro station" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
                <Field label={india ? "PIN code" : "Postal code"} hint={pinNote ?? undefined}>
                  <input
                    className={fieldCls}
                    value={f.pin}
                    onChange={(e) => set("pin", india ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value.slice(0, 10))}
                    inputMode={india ? "numeric" : "text"}
                    autoComplete="postal-code"
                    placeholder={india ? "560034" : ""}
                  />
                </Field>
                <Field label="City">
                  <input className={fieldCls} value={f.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" maxLength={100} />
                </Field>
              </div>
              <Field label={india ? "State" : "State, province or region"}>
                {india ? (
                  <select className={fieldCls} value={f.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1">
                    <option value="">Choose a state</option>
                    {states.map((x) => (
                      <option key={x.code} value={x.code}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input className={fieldCls} value={f.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" maxLength={100} />
                )}
              </Field>
            </fieldset>
          </>
        )}
        <EmergencyFields name={f.ecName} phone={f.ecPhone} onName={(v) => set("ecName", v)} onPhone={(v) => set("ecPhone", v)} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !f.name.trim()}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/** PUT /me/photo, DELETE /me/photo: saved at once, apart from the rest of the form. */
function PhotoField({ me }: { me: Me }) {
  const { busy, err, run } = useRun();
  const id = useId();
  const pick = (file: File | undefined) =>
    file &&
    run(async () => {
      await account.setPhoto(file);
      authChanged();
    });
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar me={me} size={64} />
      <div className="grid gap-1.5">
        <div className="flex flex-wrap gap-2">
          <label htmlFor={id} className="inline-flex h-9 cursor-pointer items-center rounded-full border border-line bg-[var(--button-secondary)] px-4 text-[13.5px] font-semibold text-ink hover:border-line-strong focus-within:border-[var(--accent)]">
            {busy ? "Uploading…" : me.photo_url ? "Change photo" : "Add a photo"}
          </label>
          <input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
          {me.photo_url && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await account.removePhoto();
                  authChanged();
                })
              }
            >
              Remove
            </Button>
          )}
        </div>
        <span className="text-[12.5px] text-ink-3">JPG, PNG or WebP, up to 10 MB. Location data in the photo is removed.</span>
        {err && (
          <span role="alert" className="text-[13px] text-[var(--tone-bad)]">
            {err}
          </span>
        )}
      </div>
    </div>
  );
}

/** Your photo, or your initials. */
export function Avatar({ me, size }: { me: Me; size: number }) {
  return me.photo_url ? (
    // eslint-disable-next-line @next/next/no-img-element -- the backend serves it resized and versioned; the optimizer would refetch it as one visitor
    <img src={me.photo_url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-[var(--surface-elevated)] font-semibold text-ink" style={{ width: size, height: size, fontSize: size * 0.3 }}>
      {initials(me.full_name)}
    </span>
  );
}

/** POST /me/password. The backend then signs out every device, this one included, so the sign-in guard opens /login. */
function ChangePasswordSheet({ onClose }: { onClose: () => void }) {
  const { busy, err, setErr, run } = useRun();
  const [f, setF] = useState({ current: "", password: "", confirm: "" });
  const save = () => {
    if (!passwordRules(f.password).every((r) => r.ok)) return setErr("Choose a password that meets every rule below it.");
    if (f.password !== f.confirm) return setErr("The two new passwords don't match.");
    run(async () => {
      await account.changePassword(f.current, f.password);
      authChanged();
    });
  };
  return (
    <Sheet title="Change password" onClose={onClose}>
      <form onSubmit={submit(save)} className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        <p className="text-[14.5px] text-ink-2">After the change you&apos;ll be signed out on every device, this one included, and log in again with the new password.</p>
        <Field label="Current password">
          <PasswordInput value={f.current} onChange={(v) => setF((p) => ({ ...p, current: v }))} autoComplete="current-password" />
        </Field>
        <div>
          <Field label="New password">
            <PasswordInput value={f.password} onChange={(v) => setF((p) => ({ ...p, password: v }))} autoComplete="new-password" />
          </Field>
          <PasswordRules password={f.password} />
        </div>
        <Field label="Confirm new password">
          <PasswordInput value={f.confirm} onChange={(v) => setF((p) => ({ ...p, confirm: v }))} autoComplete="new-password" />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !f.current || !f.password || !f.confirm}>
            {busy ? "Saving…" : "Change password"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/* ---------------- two-step verification ---------------- */

function MfaOnSheet({ me, onDone, onClose }: { me: Me; onDone: () => void; onClose: () => void }) {
  const { busy, err, run } = useRun();
  const [step, setStep] = useState<"intro" | "code">("intro");
  return (
    <Sheet title="Turn on two-step verification" onClose={onClose}>
      <div className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        {step === "intro" ? (
          <>
            <p className="text-[14.5px] text-ink-2">
              We&apos;ll text a code to <span className="font-medium text-ink">{fmtPhone(me.phone)}</span> to confirm it&apos;s yours. After that, logging in with
              your password will also ask for a code.
            </p>
            <Button disabled={busy} onClick={() => run(async () => (await account.startMfa(), setStep("code")))}>
              {busy ? "Sending…" : "Send code"}
            </Button>
          </>
        ) : (
          <OtpStep
            to={fmtPhone(me.phone)}
            busy={busy}
            run={run}
            onResend={account.startMfa}
            onBack={() => setStep("intro")}
            onCode={(code) => run(async () => (await account.enableMfa(code), onDone()))}
          />
        )}
      </div>
    </Sheet>
  );
}

/** A sensitive change confirmed with the current password. */
function PasswordSheet({
  title,
  text,
  action,
  onConfirm,
  onDone,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  onConfirm: (password: string) => Promise<void>;
  onDone: () => void;
  onClose: () => void;
}) {
  const { busy, err, run } = useRun();
  const [password, setPassword] = useState("");
  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={submit(() => run(async () => (await onConfirm(password), onDone())))} className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        <p className="text-[14.5px] text-ink-2">{text}</p>
        <Field label="Current password">
          <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !password}>
            {busy ? "Checking…" : action}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/* ---------------- devices ---------------- */

function Devices({ onSignOutAll, flat = false }: { onSignOutAll: () => void; flat?: boolean }) {
  const [list, setList] = useState<Session[] | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    () =>
      account.sessions().then(
        (s) => (setList(s), setErr(null)),
        (e: Error) => setErr(e.message),
      ),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const revoke = async (id: string) => {
    setBusyId(id);
    try {
      await account.revokeSession(id);
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card flat={flat} title="Where you're logged in" text="Log out of any device you don't recognise.">
      <div className="grid w-full gap-4">
        {err && (
          <Notice kind="error">
            {err}{" "}
            <button type="button" onClick={load} className="font-medium underline underline-offset-4">
              Try again
            </button>
          </Notice>
        )}
        {list === undefined && !err ? (
          <div className="h-20 animate-pulse rounded-2xl bg-[var(--surface-glass)]" aria-busy />
        ) : (
          <ul className="divide-y divide-[var(--border)] rounded-2xl border border-line">
            {list?.map((s) => {
              const name = deviceName(s.user_agent);
              const Icon = /Android|iOS/.test(name) ? Smartphone : Monitor;
              return (
                <li key={s.id} className="flex items-center gap-3 px-4 py-3.5">
                  <Icon className="size-5 shrink-0 text-ink-3" strokeWidth={1.5} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-medium text-ink">
                      {name}
                      {s.current && <Tag tone="accent">This device</Tag>}
                    </p>
                    <p className="text-[13px] text-ink-3">
                      {s.current ? "Active now" : `Active ${ago(s.last_seen_at)}`} · Signed in {day(s.created_at)} with {METHOD[s.auth_method] ?? s.auth_method}
                      {s.ip && ` · ${s.ip}`}
                    </p>
                  </div>
                  {!s.current && (
                    <Button variant="secondary" size="sm" disabled={busyId === s.id} onClick={() => revoke(s.id)} aria-label={`Log out ${name}`}>
                      {busyId === s.id ? "Logging out…" : "Log out"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Button variant="secondary" size="sm" onClick={onSignOutAll}>
        Log out everywhere
      </Button>
    </Card>
  );
}

function LogoutAllSheet({ onClose }: { onClose: () => void }) {
  const { busy, err, run } = useRun();
  return (
    <Sheet title="Log out everywhere?" onClose={onClose}>
      <div className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        <p className="text-[14.5px] text-ink-2">This signs you out on every device, including this one. You&apos;ll need to log in again.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {/* once signed out, the page's sign-in guard takes over and opens /login */}
          <Button disabled={busy} onClick={() => run(() => logout(true))}>
            {busy ? "Logging out…" : "Log out everywhere"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
