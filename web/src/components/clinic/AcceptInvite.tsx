"use client";

import { Building2, CalendarClock, Mail, UserRound } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/app/kit";
import { AuthCard, useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { invitations, type InvitePreview } from "@/lib/fmd";
import { authChanged, useMe } from "@/lib/me";
import { ROLE_LABEL } from "./team/LiveTeam";

/**
 * Accept a clinic invitation (GET /invitations/{token}, POST /invitations/{token}/accept). Anyone with the link sees
 * which clinic and role it's for; accepting needs an FMD account. The backend adds the invited email to the account
 * unconfirmed when it has none, and refuses when the account's confirmed email is a different one.
 */
export function AcceptInvite() {
  const { token } = useParams<{ token: string }>();
  const me = useMe();
  const router = useRouter();
  const { busy, err, run } = useRun();
  const [invite, setInvite] = useState<InvitePreview | null | undefined>(undefined);
  const [why, setWhy] = useState("");
  useEffect(() => {
    invitations.preview(token).then(setInvite, (e: Error) => (setWhy(e.message), setInvite(null)));
  }, [token]);

  if (invite === undefined || me === undefined) return <div className="min-h-dvh" aria-busy />;
  if (invite === null)
    return (
      <AuthCard title="This invitation can't be used" text={why || "It may have expired, been cancelled, or already been accepted."}>
        <p className="text-[14.5px] text-ink-2">Ask the clinic&apos;s owner to send you a new one. Invitations work for 7 days.</p>
        <ButtonLink href="/" variant="secondary" className="mt-4 w-full">
          Go to FMD
        </ButtonLink>
      </AuthCard>
    );

  const here = `/invite/${encodeURIComponent(token)}`;
  const expires = new Date(invite.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  return (
    <AuthCard title={`Join ${invite.clinic_name}`} text="You've been invited to the clinic's team on FMD Clinic.">
      <dl className="grid gap-3 rounded-2xl border border-line bg-[var(--surface-glass)] p-4 text-[14.5px]">
        {(
          [
            [Building2, "Clinic", `${invite.clinic_name}, ${invite.clinic_city}`],
            [UserRound, "Your role", ROLE_LABEL[invite.role]],
            [Mail, "Sent to", invite.email_hint],
            [CalendarClock, "Link works until", expires],
          ] as const
        ).map(([Icon, label, value]) => (
          <div key={label} className="flex items-center gap-3">
            <Icon className="size-[18px] shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
            <dt className="w-[124px] shrink-0 text-ink-3">{label}</dt>
            <dd className="min-w-0 break-words text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      {err && (
        <div className="mt-4">
          <Notice kind="error">{err}</Notice>
        </div>
      )}

      {me ? (
        <div className="mt-5 grid gap-2">
          <Button
            className="h-12 w-full"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const r = await invitations.accept(token);
                authChanged(); // the clinic is now one of your workspaces
                router.replace(`/clinic/${r.clinic_id}`);
              })
            }
          >
            {busy ? "Joining…" : `Join as ${ROLE_LABEL[invite.role].toLowerCase()}`}
          </Button>
          {invite.role === "owner" && <p className="text-[14px] text-ink-2">You&apos;re joining as the dentist who owns this clinic. If FMD hasn&apos;t verified you as a dentist yet, that&apos;s the next step.</p>}
          <p className="text-center text-[13px] text-ink-3">Signed in as {me.full_name}. Not you? Log out from your account menu first.</p>
        </div>
      ) : (
        <div className="mt-5 grid gap-2">
          <ButtonLink href={`/login?next=${encodeURIComponent(here)}`} className="h-12 w-full">
            Log in to join
          </ButtonLink>
          <ButtonLink href={`/register?next=${encodeURIComponent(here)}`} variant="secondary" className="h-12 w-full">
            Create an FMD account
          </ButtonLink>
          <p className="text-center text-[13px] text-ink-3">Use the email the invitation was sent to, or add it to your account after joining.</p>
        </div>
      )}
    </AuthCard>
  );
}
