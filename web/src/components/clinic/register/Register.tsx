"use client";

import { ArrowLeft, ChevronDown, ChevronRight, Stethoscope, UserCog } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "@/components/Link";
import { Button, ButtonLink, Panel } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { OtpStep, useRun } from "@/components/auth/AuthForms";
import { ErrorLine, Loading, useLoad } from "@/components/clinic/patients/live/ui";
import { ClinicLinks } from "@/components/main/account/ClinicLinks";
import { LiveVerification } from "@/components/main/account/LiveVerification";
import { ThemeToggle } from "@/components/nav/ThemeSwitcher";
import { Notice } from "@/components/Page";
import { lists, setup, STEP_INTRO, type Profile, type Setup, type StepKey } from "@/lib/api/setup";
import { account, clinics, fmtPhone, reference, type InviteResult, type Me } from "@/lib/fmd";
import { authChanged, useMe } from "@/lib/me";
import { nextRegStep, REG_HINT, REG_LABEL, REG_STEPS, regMark, type As, type OwnerStatus, type RegState, type RegStep } from "@/lib/registration";
import { Photos } from "../setup/Photos";
import { Details, Hours, Location, Treatments } from "../setup/Steps";
import { OwnerVerification } from "../setup/Verification";
import { SentNote } from "../team/LiveTeam";
import { MarkIcon, MarkTag, Tracker } from "./Tracker";

/**
 * Register a clinic, all in one place (/clinic/register): the dentist and the clinic side by side instead of one after
 * the other. Every step saves on the server, so people can stop anywhere and come back. `?as=` is who's registering
 * until the clinic exists; after that `?clinic=` and their role in it. `?step=` picks a step.
 */
export function Register() {
  const me = useMe();
  const params = useSearchParams();
  const router = useRouter();
  const clinicId = params.get("clinic");
  const as = params.get("as");
  useEffect(() => {
    if (me === null) router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [me, router]);
  if (!me) return <div className="min-h-dvh" aria-busy />;
  if (clinicId) return <Saved key={clinicId} me={me} clinicId={clinicId} />;
  if (as === "owner" || as === "manager") return <Fresh me={me} as={as} />;
  return <Start me={me} />;
}

function Page({ title, text, exit = "/", children }: { title: string; text: string; exit?: string; children: ReactNode }) {
  return (
    <div className="app-glow min-h-dvh">
      <div className="mx-auto w-full max-w-[920px] px-4 pb-16 pt-4 sm:px-6">
        <header className="flex items-center gap-3">
          <Link href="/" aria-label="FindMyDentist home" className="mr-auto">
            <Image src="/img/logo-fmd.webp" alt="FindMyDentist" width={337} height={180} className="h-10 w-auto" />
          </Link>
          <ThemeToggle />
          <ButtonLink href={exit} variant="secondary">
            Finish later
          </ButtonLink>
        </header>
        <main className="mt-8 grid gap-6 sm:mt-10">
          <div>
            <h1 className="text-[length:calc(32px*var(--hs))] font-semibold leading-tight tracking-[-0.025em] text-ink">{title}</h1>
            <p className="mt-2 max-w-[62ch] text-[16px] text-ink-2">{text}</p>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

/* ---------------- start: who are you ---------------- */

const WHO = [
  ["owner", Stethoscope, "I'm the dentist who owns it", "You send your own dentist check and the clinic's details together."],
  ["manager", UserCog, "I manage it for the dentist", "You set the clinic up. The dentist joins from your invite and sends their own check."],
] as const;

function Start({ me }: { me: Me }) {
  return (
    <Page title="Register your clinic" text="Four steps. Everything is saved as you go, and FMD checks the dentist and the clinic together." exit={me.workspaces.length ? "/clinic" : "/"}>
      <ClinicLinks />
      <section aria-labelledby="who" className="grid gap-3">
        <h2 id="who" className="text-[length:calc(18px*var(--ts))] font-medium text-ink">
          Who are you?
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {WHO.map(([as, Icon, title, text]) => (
            <Link key={as} href={`/clinic/register?as=${as}`} className="app-panel flex items-start gap-4 p-5 transition-colors hover:border-line-strong">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--headline-accent)]">
                <Icon aria-hidden className="size-5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-medium text-ink">{title}</span>
                <span className="mt-1 block text-[15px] text-ink-2">{text}</span>
              </span>
              <ChevronRight aria-hidden className="mt-1 size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
            </Link>
          ))}
        </div>
      </section>
      <section aria-labelledby="ready" className="grid gap-3">
        <h2 id="ready" className="text-[length:calc(18px*var(--ts))] font-medium text-ink">
          What you&apos;ll need
        </h2>
        <ol className="grid gap-x-8 sm:grid-cols-2">
          {REG_STEPS.owner.map((k, i) => (
            <li key={k} className="flex items-start gap-3 border-t border-line py-4">
              <MarkIcon mark="todo" n={i + 1} />
              <span>
                <span className="block text-[15px] font-medium text-ink">{k === "you" ? "The dentist" : REG_LABEL[k]}</span>
                <span className="block text-[14px] text-ink-2">{REG_HINT[k]}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="max-w-[68ch] text-[14px] text-ink-3">The calendar, patients and billing open once the dentist is verified. Patients can find the clinic once it&apos;s approved too.</p>
      </section>
    </Page>
  );
}

/* ---------------- the frame around every step ---------------- */

function Flow({ as, state, step, go, name, exit, children }: { as: As; state: RegState; step: RegStep; go: (s: RegStep) => void; name?: string; exit?: string; children: ReactNode }) {
  const steps = REG_STEPS[as];
  const i = steps.indexOf(step);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // a new step starts at its heading, for the eye and for screen readers
  useEffect(() => {
    if (first.current) return void (first.current = false);
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  const locked = (k: RegStep) => !state.clinic && k !== "you" && k !== "clinic";
  const next = steps[i + 1];
  const open = ["todo", "fix"].includes(regMark(step, state));
  return (
    <Page title={name ? `Register ${name}` : "Register your clinic"} text="Saved as you go. You can do the steps in any order and come back later." exit={exit}>
      <nav aria-label="Registration steps">
        <ol className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {steps.map((k, n) => {
            const mark = regMark(k, state);
            const on = k === step;
            return (
              <li key={k}>
                <button
                  type="button"
                  disabled={locked(k)}
                  aria-current={on ? "step" : undefined}
                  onClick={() => go(k)}
                  className={`flex min-h-[64px] w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors disabled:opacity-60 ${on ? "border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[var(--accent-soft)]" : "border-line enabled:hover:border-line-strong"}`}
                >
                  <MarkIcon mark={mark} n={n + 1} />
                  <span className="min-w-0">
                    <span className="block text-[14.5px] font-medium leading-tight text-ink">{REG_LABEL[k]}</span>
                    <span className="block text-[14px] text-ink-3">{{ done: "Done", waiting: "With FMD", fix: "Needs you", todo: "To do" }[mark]}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <section className="grid gap-5">
        <div>
          <h2 ref={heading} tabIndex={-1} className="text-[length:calc(22px*var(--hs))] font-semibold tracking-[-0.02em] text-ink outline-none">
            {REG_LABEL[step]}
          </h2>
          <p className="mt-1 text-[15px] text-ink-2">{REG_HINT[step]}.</p>
        </div>
        {children}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
          {i > 0 && (
            <Button variant="secondary" onClick={() => go(steps[i - 1])}>
              <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} /> Back
            </Button>
          )}
          {next && !locked(next) && (
            <Button variant={open ? "secondary" : "primary"} onClick={() => go(next)}>
              {open ? `Do this later, go to ${REG_LABEL[next].toLowerCase()}` : `Continue to ${REG_LABEL[next].toLowerCase()}`}
            </Button>
          )}
        </div>
      </section>
    </Page>
  );
}

function useStep(as: As, fallback: RegStep) {
  const params = useSearchParams();
  const router = useRouter();
  const asked = params.get("step") as RegStep | null;
  // "you" and "dentist" are the same step seen from either side
  const mine = asked === "dentist" && as === "owner" ? "you" : asked === "you" && as === "manager" ? "dentist" : asked;
  // without ?step= the step chosen on arrival stays put while its data changes
  const [start] = useState(fallback);
  const go = (s: RegStep) => {
    const p = new URLSearchParams(params);
    p.set("step", s);
    p.delete("kyc");
    router.push(`/clinic/register?${p}`, { scroll: false });
  };
  return [mine && REG_STEPS[as].includes(mine) ? mine : start, go] as const;
}

/* ---------------- before the clinic exists ---------------- */

function Fresh({ me, as }: { me: Me; as: As }) {
  const state: RegState = { owner: as === "owner" ? ((me.dentist_profile?.verification_status as OwnerStatus | undefined) ?? "unverified") : "none", clinic: null };
  const [asked, go] = useStep(as, nextRegStep(as, state));
  const step = asked === "you" ? "you" : "clinic";
  return (
    <Flow as={as} state={state} step={step} go={go} exit={me.workspaces.length ? "/clinic" : "/"}>
      {!me.email_verified ? <WorkEmail me={me} /> : step === "you" ? <LiveVerification me={me} onChange={authChanged} /> : <NewClinic me={me} as={as} />}
    </Flow>
  );
}

/** Add an email and confirm it with the code sent to it (POST /me/email, /me/email/verify). The backend asks for one. */
function WorkEmail({ me }: { me: Me }) {
  const { busy, err, run } = useRun();
  const [email, setEmail] = useState(me.email ?? "");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const send = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await account.addEmail(email.trim());
      setSentTo(email.trim());
    });
  };
  return (
    <Panel className="grid max-w-[520px] gap-4 p-5 sm:p-6">
      <div>
        <h3 className="text-[17px] font-medium text-ink">{sentTo ? "Check your email" : "First, your work email"}</h3>
        {!sentTo && <p className="mt-1 text-[14.5px] text-ink-2">FMD writes to it about this registration, so confirm it with a code.</p>}
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {sentTo ? (
        <OtpStep
          to={sentTo}
          busy={busy}
          run={run}
          onBack={() => setSentTo(null)}
          onResend={() => account.addEmail(sentTo)}
          onCode={(code) =>
            run(async () => {
              await account.verifyEmail(code);
              authChanged();
            })
          }
        />
      ) : (
        <form onSubmit={send} className="grid gap-4">
          <Field label="Work email">
            <input className={`${fieldCls} h-12`} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@yourclinic.in" />
          </Field>
          <Button type="submit" disabled={busy} className="h-12 w-full">
            {busy ? "Sending…" : "Send me a code"}
          </Button>
        </form>
      )}
    </Panel>
  );
}

/** POST /clinics: opens the clinic to set up, with whoever registers it as its owner or manager. */
function NewClinic({ me, as }: { me: Me; as: As }) {
  const router = useRouter();
  const { busy, err, run } = useRun();
  const [f, setF] = useState({ name: "", type: "", pin: "", city: me.city ?? "", state: "", chairs: "1", phone: "", email: me.email ?? "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const [states, setStates] = useState<{ code: string; name: string }[]>([]);
  const [types, setTypes] = useState<{ code: string; name: string }[]>([]);
  useEffect(() => {
    reference.states().then(setStates, () => {});
    lists.catalog().then((c) => setTypes(c.clinic_types), () => {});
  }, []);
  // a full PIN fills in the city and state
  const setPin = (v: string) => {
    const pin = v.replace(/\D/g, "").slice(0, 6);
    setF((x) => ({ ...x, pin }));
    if (pin.length === 6)
      account.pincode(pin).then(
        (p) => setF((x) => (x.pin === pin ? { ...x, city: p.city || x.city, state: p.state ?? x.state } : x)),
        () => {},
      );
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const c = await clinics.create({ role: as, clinic_type: f.type, name: f.name.trim(), postal_code: f.pin, city: f.city.trim(), state: f.state, chairs: Number(f.chairs), phone: f.phone.trim(), email: f.email.trim() || null });
      authChanged(); // the new workspace is on /auth/me
      router.replace(`/clinic/register?clinic=${c.id}&step=clinic`);
    });
  };
  const cls = `${fieldCls} h-12`;
  return (
    <Panel className="p-5 sm:p-6">
      {err && <Notice kind="error">{err}</Notice>}
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Clinic name">
            <input className={cls} required maxLength={200} value={f.name} onChange={set("name")} placeholder="As on the signboard" />
          </Field>
        </div>
        <Field label="Kind of clinic">
          <select className={cls} required value={f.type} onChange={set("type")}>
            <option value="">Choose one</option>
            {types.map((t) => (
              <option key={t.code} value={t.code}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Dental chairs">
          <input className={cls} required type="number" min={1} max={50} inputMode="numeric" value={f.chairs} onChange={set("chairs")} />
        </Field>
        <Field label="PIN code">
          <input className={cls} required inputMode="numeric" pattern="[1-9][0-9]{5}" title="6-digit PIN code" value={f.pin} onChange={(e) => setPin(e.target.value)} autoComplete="postal-code" placeholder="560001" />
        </Field>
        <Field label="City">
          <input className={cls} required maxLength={100} value={f.city} onChange={set("city")} autoComplete="address-level2" />
        </Field>
        <Field label="State">
          <select className={cls} required value={f.state} onChange={set("state")}>
            <option value="">Choose a state</option>
            {states.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Clinic phone">
          <input className={cls} required type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} placeholder="98765 43210" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Clinic email (optional)">
            <input className={cls} type="email" value={f.email} onChange={set("email")} />
          </Field>
        </div>
        <Button type="submit" disabled={busy} className="h-12 sm:col-span-2">
          {busy ? "Saving…" : "Save and add the address"}
        </Button>
      </form>
    </Panel>
  );
}

/* ---------------- once the clinic exists ---------------- */

function Saved({ me, clinicId }: { me: Me; clinicId: string }) {
  const load = useLoad(() => Promise.all([clinics.get(clinicId), setup.status(clinicId), setup.profile(clinicId)]));
  if (load.err)
    return (
      <Page title="This clinic can't be opened" text={load.err} exit="/clinic">
        <ButtonLink href="/clinic" className="w-fit">
          Your clinics
        </ButtonLink>
      </Page>
    );
  if (!load.data) return <div className="min-h-dvh" aria-busy />;
  const [mine, status, profile] = load.data;
  if (mine.role !== "owner" && mine.role !== "manager")
    return (
      <Page title={mine.clinic.name} text="Only the clinic's owner or manager can register it." exit="/clinic">
        <ButtonLink href={`/clinic/${clinicId}`} className="w-fit">
          Open the clinic
        </ButtonLink>
      </Page>
    );
  return <SavedSteps me={me} as={mine.role} status={status} profile={profile} reloadClinic={load.reload} />;
}

function SavedSteps({ me, as, status, profile, reloadClinic }: { me: Me; as: As; status: Setup; profile: Profile; reloadClinic: () => Promise<void> }) {
  const id = profile.clinic.id;
  const check = useLoad(() => setup.verification(id));
  if (check.err) return <ErrorLine>{check.err}</ErrorLine>;
  if (!check.data) return <div className="min-h-dvh" aria-busy />;
  const reload = () => void Promise.all([reloadClinic(), check.reload()]);
  return <Steps me={me} as={as} status={status} profile={profile} v={check.data} reload={reload} />;
}

function Steps({ me, as, status, profile, v, reload }: { me: Me; as: As; status: Setup; profile: Profile; v: NonNullable<Awaited<ReturnType<typeof setup.verification>>>; reload: () => void }) {
  const id = profile.clinic.id;
  const sent = v.case?.status === "submitted" || v.listing_status === "listed";
  const state: RegState = { owner: v.owner_status ?? "none", clinic: { profileReady: v.profile_ready, proofsReady: sent || v.requirements.every((r) => r.met), sent } };
  const next = nextRegStep(as, state);
  const [step, go] = useStep(as, next);
  return (
    <Flow as={as} state={state} step={step} go={go} name={profile.clinic.name} exit={`/clinic/${id}`}>
      {step === "you" && (
        <LiveVerification
          me={me}
          onChange={() => {
            authChanged();
            reload();
          }}
        />
      )}
      {step === "dentist" && <TheDentist clinicId={id} clinicName={profile.clinic.name} v={v} reload={reload} />}
      {step === "clinic" && <ClinicSections clinicId={id} status={status} profile={profile} reload={reload} />}
      {step === "proofs" &&
        (sent ? (
          <p className="text-[15px] text-ink-2">Your documents are with FMD. If anything else is needed, FMD asks here and by email.</p>
        ) : (
          <OwnerVerification clinicId={id} part="documents" onChange={reload} />
        ))}
      {step === "send" && (
        <>
          <Panel className="px-4 py-2 sm:px-6">
            <Tracker v={v} />
          </Panel>
          {sent ? (
            <ButtonLink href={`/clinic/${id}`} className="w-fit">
              Open FMD Clinic
            </ButtonLink>
          ) : !v.can_submit && next !== "send" ? (
            // the form to send it appears once there's something to send
            <Button className="w-fit" onClick={() => go(next)}>
              Continue with {next === "you" ? "your dentist check" : REG_LABEL[next].toLowerCase()}
            </Button>
          ) : (
            <OwnerVerification clinicId={id} part="send" onChange={reload} />
          )}
        </>
      )}
    </Flow>
  );
}

/** The parts FMD and patients need, one open at a time; saving one opens the next that isn't done. */
const SECTIONS: StepKey[] = ["location", "hours", "treatments", "photos", "details"];
const FORMS = { location: Location, hours: Hours, treatments: Treatments, photos: Photos, details: Details } as Partial<Record<StepKey, typeof Location>>;

function ClinicSections({ clinicId, status, profile, reload }: { clinicId: string; status: Setup; profile: Profile; reload: () => void }) {
  const isDone = (k: StepKey) => status.steps.find((s) => s.key === k)?.done ?? false;
  const [open, setOpen] = useState<StepKey | null>(() => SECTIONS.find((k) => !isDone(k)) ?? null);
  return (
    <div className="grid gap-3">
      {SECTIONS.map((k) => {
        const Form = FORMS[k]!;
        const on = open === k;
        const label = status.steps.find((s) => s.key === k)?.label ?? k;
        return (
          <Panel key={k} as="section">
            <h3>
              <button type="button" aria-expanded={on} aria-controls={`reg-${k}`} onClick={() => setOpen(on ? null : k)} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left sm:px-6">
                <span className="min-w-0 flex-1 text-[16px] font-medium text-ink">{label}</span>
                <MarkTag mark={isDone(k) ? "done" : "todo"} />
                <ChevronDown aria-hidden className={`size-5 text-ink-3 transition-transform motion-reduce:transition-none ${on ? "rotate-180" : ""}`} strokeWidth={1.75} />
              </button>
            </h3>
            {on && (
              <div id={`reg-${k}`} className="grid gap-4 border-t border-line px-4 py-5 sm:px-6">
                <p className="text-[14.5px] text-ink-2">{STEP_INTRO[k]}</p>
                <Form
                  clinicId={clinicId}
                  profile={profile}
                  canEdit
                  isOwner
                  done={() => {
                    reload();
                    setOpen(SECTIONS.find((x) => x !== k && !isDone(x)) ?? null);
                  }}
                />
              </div>
            )}
          </Panel>
        );
      })}
    </div>
  );
}

/* ---------------- a manager brings in the dentist ---------------- */

function TheDentist({ clinicId, clinicName, v, reload }: { clinicId: string; clinicName: string; v: Parameters<typeof Tracker>[0]["v"]; reload: () => void }) {
  const { busy, err, run } = useRun();
  const [to, setTo] = useState("");
  const [sent, setSent] = useState<InviteResult | null>(null);
  const team = useLoad(() => Promise.all([clinics.members(clinicId), clinics.invitations(clinicId)]));

  if (v.owner_status && v.owner_status !== "none")
    return (
      <Panel className="grid gap-2 p-5 sm:p-6">
        <p className="flex flex-wrap items-center gap-3 text-[17px] font-medium text-ink">
          {v.owner_name} <MarkTag mark={v.owner_status === "verified" ? "done" : v.owner_status === "pending" ? "waiting" : "todo"}>{{ verified: "Verified", pending: "With FMD", unverified: "Check not sent yet", rejected: "Needs another look" }[v.owner_status]}</MarkTag>
        </p>
        <p className="text-[15px] text-ink-2">
          {v.owner_status === "verified"
            ? "They've joined as the owner and FMD has verified them."
            : v.owner_status === "pending"
              ? "They've joined and sent their own check. You can carry on with the clinic."
              : "They've joined as the owner. They still have to send their own dentist check from their FMD account; only they can do that."}
        </p>
      </Panel>
    );
  if (team.err) return <ErrorLine>{team.err}</ErrorLine>;
  if (!team.data) return <Loading />;
  const [members, links] = team.data;
  const waiting = [
    ...members.filter((m) => m.role === "owner" && m.status === "invited").map((m) => ({ id: m.user.id, who: m.user.full_name, cancel: () => clinics.cancelMemberInvite(clinicId, m.user.id) })),
    ...links.filter((i) => i.role === "owner").map((i) => ({ id: i.id, who: i.phone ? fmtPhone(i.phone) : (i.email ?? ""), cancel: () => clinics.revokeInvite(clinicId, i.id) })),
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const x = to.trim();
    run(async () => {
      const by = /^fmd-d-/i.test(x) ? { dentist_id: x.toUpperCase() } : { phone: x.startsWith("+") ? x.replace(/\s/g, "") : `+91${x.replace(/\D/g, "")}` };
      setSent(await clinics.invite(clinicId, { ...by, role: "owner", engagement: null, note: null }));
      setTo("");
      await team.reload();
    });
  };
  return (
    <div className="grid gap-4">
      {sent && <SentNote r={sent} clinicName={clinicName} onClose={() => setSent(null)} />}
      {waiting.length > 0 ? (
        <Panel className="p-4 sm:p-6">
          <h3 className="text-[16px] font-medium text-ink">Waiting for them to join</h3>
          <ul className="mt-2">
            {waiting.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0">
                <span className="text-[15px] text-ink">{w.who}</span>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await w.cancel();
                      setSent(null);
                      await team.reload();
                    })
                  }
                >
                  Cancel invite
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="flex-1 text-[14px] text-ink-3">You can carry on with the clinic meanwhile.</p>
            <Button variant="secondary" onClick={() => (reload(), void team.reload())}>
              Check again
            </Button>
          </div>
          <ErrorLine>{err}</ErrorLine>
        </Panel>
      ) : (
        <Panel className="p-5 sm:p-6">
          <form onSubmit={submit} className="grid max-w-[520px] gap-4">
            <Field label="Their mobile number or FMD Dentist ID" hint="On FMD already, they get it in their account. If not, we text them a link you can also share.">
              <input className={`${fieldCls} h-12`} required autoComplete="off" value={to} onChange={(e) => setTo(e.target.value)} placeholder="98765 43210 or FMD-D-12345678" />
            </Field>
            <ErrorLine>{err}</ErrorLine>
            <Button type="submit" disabled={busy || !to.trim()} className="h-12">
              {busy ? "Sending…" : "Invite the dentist"}
            </Button>
          </form>
        </Panel>
      )}
    </div>
  );
}
