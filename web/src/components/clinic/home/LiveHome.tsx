"use client";

import { ArrowRight, BadgeCheck, CalendarDays, CreditCard, Settings, UsersRound } from "lucide-react";
import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { Panel, Tag } from "@/components/app/kit";
import { clinics, fmtPhone, type Clinic, type Invite, type Member } from "@/lib/fmd";
import { useClinic } from "../Shell";
import { ROLE_LABEL } from "../team/LiveTeam";

/**
 * Clinic home on the FastAPI backend: the clinic, its team at a glance, and what's next. The schedule, patients and
 * billing aren't on the backend yet, so Home doesn't invent counts for them.
 */
export function LiveHome() {
  const { clinic, user, base } = useClinic();
  const isOwner = user.role === "clinic_owner";
  const [data, setData] = useState<{ clinic: Clinic; members: Member[]; invites: Invite[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    Promise.all([clinics.get(clinic.id), clinics.members(clinic.id), isOwner ? clinics.invitations(clinic.id) : Promise.resolve([] as Invite[])]).then(
      ([c, members, invites]) => setData({ clinic: c.clinic, members, invites }),
      (e: Error) => setErr(e.message),
    );
  }, [clinic.id, isOwner]);

  if (err) return <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p>;
  if (!data)
    return (
      <div aria-busy aria-label="Loading" className="grid gap-4 lg:grid-cols-2">
        <Panel className="h-[180px] motion-safe:animate-pulse" />
        <Panel className="h-[180px] motion-safe:animate-pulse" />
      </div>
    );
  const active = data.members.filter((m) => m.status === "active");
  const byRole = (Object.keys(ROLE_LABEL) as (keyof typeof ROLE_LABEL)[]).map((r) => [r, active.filter((m) => m.role === r).length] as const).filter(([, n]) => n > 0);
  const details = [fmtPhone(data.clinic.phone), data.clinic.email, data.clinic.gstin && `GSTIN ${data.clinic.gstin}`].filter(Boolean);
  return (
    <div className="grid gap-4">
      <Panel as="section" className="grid gap-2 p-5 sm:p-6">
        <p className="text-[13px] font-medium uppercase tracking-[0.12em] text-ink-3">Your clinic</p>
        <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">{data.clinic.name}</h1>
        <p className="text-[length:calc(15px*var(--ts))] text-ink-2">
          {data.clinic.city}
          {details.length > 0 && <span className="text-ink-3"> · {details.join(" · ")}</span>}
        </p>
        <p className="flex items-center gap-2 text-[14px] text-ink-3">
          <BadgeCheck className="size-4 text-[var(--accent)]" strokeWidth={1.9} aria-hidden /> You&apos;re {isOwner ? "the owner" : `on the team as ${user.title.toLowerCase()}`}
        </p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel as="section" className="grid content-start gap-3 p-5">
          <h2 className="flex items-center justify-between gap-3 text-[length:calc(16px*var(--ts))] font-medium text-ink">
            Team
            <Link href={`${base}/team`} className="inline-flex items-center gap-1 text-[14px] font-medium text-[var(--accent)] hover:underline">
              {isOwner ? "Manage" : "See everyone"} <ArrowRight className="size-4" strokeWidth={1.9} aria-hidden />
            </Link>
          </h2>
          <p className="text-[length:calc(32px*var(--hs))] font-semibold leading-none text-ink [font-variant-numeric:tabular-nums]">
            {active.length} <span className="text-[length:calc(15px*var(--ts))] font-normal text-ink-3">{active.length === 1 ? "person" : "people"}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {byRole.map(([r, n]) => (
              <Tag key={r} tone="muted">
                {n} {ROLE_LABEL[r].toLowerCase()}
                {n === 1 ? "" : "s"}
              </Tag>
            ))}
            {data.invites.length > 0 && (
              <Tag tone="warn">
                {data.invites.length} {data.invites.length === 1 ? "invitation" : "invitations"} waiting
              </Tag>
            )}
          </div>
        </Panel>

        <Panel as="section" className="grid content-start gap-3 p-5">
          <h2 className="text-[length:calc(16px*var(--ts))] font-medium text-ink">Coming to FMD Clinic</h2>
          <p className="text-[14px] text-ink-2">Your clinic&apos;s workspace and team are live. The schedule, patients and billing open here next; until then they show as Soon in the menu.</p>
          <ul className="grid gap-2 text-[14px] text-ink-3">
            {(
              [
                [CalendarDays, "Calendar and online booking"],
                [UsersRound, "Patients and their records"],
                [CreditCard, "Bills, payments and GST invoices"],
              ] as const
            ).map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-2.5">
                <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden /> {label}
              </li>
            ))}
          </ul>
          {isOwner && (
            <Link href={`${base}/settings`} className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-[var(--accent)] hover:underline">
              <Settings className="size-4" strokeWidth={1.75} aria-hidden /> Check your clinic&apos;s details
            </Link>
          )}
        </Panel>
      </div>
    </div>
  );
}
