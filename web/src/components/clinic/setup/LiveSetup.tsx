"use client";

import { Check } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import Link from "@/components/Link";
import { Button, Panel, Tag } from "@/components/app/kit";
import { ErrorLine, Loading, useLoad } from "@/components/clinic/patients/live/ui";
import { LiveTeam } from "@/components/clinic/team/LiveTeam";
import { firstOpen, setup, STEP_INTRO, STEPS, type Profile, type Setup, type StepKey } from "@/lib/api/setup";
import { useClinic } from "../Shell";
import { Photos } from "./Photos";
import { Details, Hours, Location, Treatments } from "./Steps";
import { VerificationStep } from "./Verification";

export type StepProps = { clinicId: string; profile: Profile; canEdit: boolean; isOwner: boolean; done: () => void; skip?: () => void };

const LISTING: Record<Setup["listing_status"], [string, "ok" | "warn" | "muted"]> = {
  listed: ["Listed on FMD", "ok"],
  delisted: ["Not listed: removed by FMD", "warn"],
  unlisted: ["Not listed yet", "muted"],
};

/**
 * The clinic profile wizard on Keshav's backend: seven steps, any order, each saved on its own. `?step=` picks one;
 * without it the first step that isn't done opens. Owners and front desk edit; dentists only read.
 */
export function LiveSetup() {
  const { clinic, user } = useClinic();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const canEdit = user.role !== "dentist";
  const isOwner = user.role === "clinic_owner" || user.role === "clinic_manager";
  const [key, setKey] = useState(0);
  const status = useLoad(() => setup.status(clinic.id));
  const profile = useLoad(() => setup.profile(clinic.id));

  if (status.err || profile.err) return <ErrorLine>{status.err || profile.err}</ErrorLine>;
  if (!status.data || !profile.data) return <Loading tall />;
  const s = status.data;
  const asked = params.get("step") as StepKey | null;
  const step: StepKey = asked && STEPS.includes(asked) ? asked : firstOpen(s);
  const idx = STEPS.indexOf(step);
  const next = STEPS[idx + 1];
  const go = (k: StepKey) => router.replace(`${path}?step=${k}`, { scroll: false });
  const current = s.steps.find((x) => x.key === step);
  const [listing, tone] = LISTING[s.listing_status];

  const done = () => {
    void Promise.all([status.reload(), profile.reload()]);
    setKey((k) => k + 1);
    if (next) go(next);
    else window.scrollTo({ top: 0 });
  };
  const props: StepProps = { clinicId: clinic.id, profile: profile.data, canEdit, isOwner, done, skip: next ? () => go(next) : undefined };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.02em] text-ink">Set up {profile.data.clinic.name}</h1>
          <p className="mt-1 text-[14.5px] text-ink-2">
            {s.done} of {s.total} done.{" "}
            {s.listing_status === "listed" ? "Changes to the name, phone, GSTIN or address are checked by FMD first; patients see the approved details until then." : "Patients can find you on FMD once FMD verifies the clinic."}
          </p>
        </div>
        <Tag tone={tone}>{listing}</Tag>
      </div>

      <nav aria-label="Clinic setup" className="relative -mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
        <ol className="flex w-max gap-1.5">
          {s.steps.map((x, i) => (
            <li key={x.key}>
              <Link
                href={`${path}?step=${x.key}`}
                scroll={false}
                aria-current={x.key === step ? "step" : undefined}
                className={`flex h-10 items-center gap-2 rounded-full border px-3.5 text-[13.5px] transition-colors ${
                  x.key === step ? "border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[var(--accent-soft)] font-medium text-ink" : "border-line text-ink-2 hover:border-line-strong hover:text-ink"
                }`}
              >
                <span
                  aria-hidden
                  className={`grid size-5 place-items-center rounded-full text-[11.5px] font-semibold tabular-nums ${
                    x.done ? "bg-[color-mix(in_srgb,var(--tone-ok)_16%,transparent)] text-[var(--tone-ok)]" : "bg-[var(--button-secondary)] text-ink-3"
                  }`}
                >
                  {x.done ? <Check className="size-3" strokeWidth={2.5} /> : i + 1}
                </span>
                {x.label}
                <span className="sr-only">{x.done ? "(done)" : "(to do)"}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <Panel as="section" className="p-4 sm:p-6">
        <header className="mb-5">
          <h2 className="text-[length:calc(19px*var(--hs))] font-semibold text-ink">{current?.label ?? step}</h2>
          <p className="mt-1 text-[14px] text-ink-2">{STEP_INTRO[step]}</p>
        </header>
        <div key={`${step}-${key}`}>
          {step === "details" && <Details {...props} />}
          {step === "location" && <Location {...props} />}
          {step === "hours" && <Hours {...props} />}
          {step === "treatments" && <Treatments {...props} />}
          {step === "photos" && <Photos {...props} />}
          {step === "team" && (
            <div className="flex flex-col gap-5">
              <LiveTeam />
              <StepNav next={next} onNext={() => next && go(next)} />
            </div>
          )}
          {step === "verification" && <VerificationStep {...props} setup={s} />}
        </div>
      </Panel>
    </div>
  );
}

/** Save and continue, or skip: shared by every form step. */
export function StepActions({ busy, err, canEdit = true, label = "Save and continue", skip, children }: { busy: boolean; err: string; canEdit?: boolean; label?: string; skip?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-5">
      <ErrorLine>{err}</ErrorLine>
      <div className="flex flex-wrap items-center gap-2">
        {canEdit && (
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : label}
          </Button>
        )}
        {skip && (
          <Button variant="secondary" onClick={skip}>
            {canEdit ? "Skip for now" : "Next step"}
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}

function StepNav({ next, onNext }: { next?: StepKey; onNext: () => void }) {
  if (!next) return null;
  return (
    <div className="border-t border-line pt-5">
      <Button onClick={onNext}>Continue</Button>
    </div>
  );
}
