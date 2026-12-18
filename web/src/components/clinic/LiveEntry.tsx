"use client";

import { Building2, ChevronRight, Plus } from "lucide-react";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { AuthCard, OtpStep, useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { account, clinics, type Me } from "@/lib/fmd";
import { authChanged, useMe } from "@/lib/me";
import { ROLE_LABEL } from "./team/LiveTeam";

/**
 * FMD Clinic's entry on the FastAPI backend. One clinic: straight in. Several: pick one. None: register one, which
 * the backend allows only with a verified email (clinic_service.py), so that comes first.
 */
export function LiveEntry() {
  const me = useMe();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const only = me?.workspaces.length === 1 ? me.workspaces[0] : null;
  useEffect(() => {
    if (me === null) router.replace("/login?next=/clinic");
    else if (only && !adding) router.replace(`/clinic/${only.clinic_id}`);
  }, [me, only, adding, router]);

  if (!me || (only && !adding)) return <div className="min-h-dvh" aria-busy />;
  if (!me.email_verified) return <WorkEmail me={me} />;
  if (me.workspaces.length > 1 && !adding) return <Choose me={me} onAdd={() => setAdding(true)} />;
  return <NewClinic me={me} onCancel={me.workspaces.length ? () => setAdding(false) : undefined} />;
}

function Choose({ me, onAdd }: { me: Me; onAdd: () => void }) {
  return (
    <AuthCard title="Your clinics" text="Choose the clinic to open.">
      <ul className="grid gap-2">
        {me.workspaces.map((w) => (
          <li key={w.clinic_id}>
            <Link href={`/clinic/${w.clinic_id}`} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3.5 hover:border-line-strong hover:bg-[var(--surface-glass)]">
              <Building2 className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{w.clinic_name}</span>
                <span className="block text-[13px] text-ink-3">{ROLE_LABEL[w.role]}</span>
              </span>
              <ChevronRight className="size-5 text-ink-3" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
      <Button variant="secondary" className="mt-4 w-full" onClick={onAdd}>
        <Plus className="size-4" strokeWidth={2} /> Register another clinic
      </Button>
    </AuthCard>
  );
}

/** Add an email and confirm it with the code sent to it (POST /me/email, /me/email/verify). */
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
    <AuthCard
      title={sentTo ? "Check your email" : "Add your work email"}
      text={sentTo ? undefined : "FMD Clinic uses a confirmed email as your work identity: invitations, security alerts and clinic notices go to it."}
    >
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
            <input className={`${fieldCls} h-12`} type="email" required autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@yourclinic.in" />
          </Field>
          <Button type="submit" disabled={busy} className="h-12 w-full">
            {busy ? "Sending…" : "Send me a code"}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

/** POST /clinics: whoever registers it is its owner. */
function NewClinic({ me, onCancel }: { me: Me; onCancel?: () => void }) {
  const router = useRouter();
  const { busy, err, run } = useRun();
  const [f, setF] = useState({ name: "", city: me.city ?? "", phone: "", email: me.email ?? "", gstin: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const c = await clinics.create({ name: f.name.trim(), city: f.city.trim(), phone: f.phone.trim(), email: f.email.trim() || null, gstin: f.gstin.trim() || null });
      authChanged(); // the new workspace is on /auth/me
      router.replace(`/clinic/${c.id}`);
    });
  };
  return (
    <AuthCard wide title="Register your clinic" text="You'll be its owner. Invite your dentists and front desk once it's set up.">
      {err && <Notice kind="error">{err}</Notice>}
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Clinic name">
            <input className={`${fieldCls} h-12`} required maxLength={200} autoFocus value={f.name} onChange={set("name")} placeholder="As patients know it" />
          </Field>
        </div>
        <Field label="City">
          <input className={`${fieldCls} h-12`} required maxLength={100} value={f.city} onChange={set("city")} autoComplete="address-level2" />
        </Field>
        <Field label="Clinic phone">
          <input className={`${fieldCls} h-12`} required type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} placeholder="98765 43210" />
        </Field>
        <Field label="Clinic email (optional)">
          <input className={`${fieldCls} h-12`} type="email" value={f.email} onChange={set("email")} />
        </Field>
        <Field label="GSTIN (optional)">
          <input className={`${fieldCls} h-12`} maxLength={15} value={f.gstin} onChange={(e) => setF((x) => ({ ...x, gstin: e.target.value.toUpperCase() }))} placeholder="29ABCDE1234F1Z5" />
        </Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={busy} className="h-12 flex-1">
            {busy ? "Registering…" : "Register clinic"}
          </Button>
          {onCancel && (
            <Button variant="secondary" className="h-12" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </AuthCard>
  );
}
