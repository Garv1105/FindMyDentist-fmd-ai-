"use client";

import { ChevronRight, Clock3, ImagePlus, IndianRupee, Users } from "lucide-react";
import Link from "@/components/Link";
import { ButtonLink, Panel } from "@/components/app/kit";
import { ErrorLine, Loading, useLoad } from "@/components/clinic/patients/live/ui";
import { setup } from "@/lib/api/setup";
import { Tracker } from "../register/Tracker";
import { useClinic } from "../Shell";

const MEANWHILE = [
  ["hours", Clock3, "Opening hours", "When patients can come"],
  ["treatments", IndianRupee, "Treatments and fees", "What you offer and the consultation fee"],
  ["photos", ImagePlus, "Photos", "Reception, chairs and the signboard"],
  ["team", Users, "Invite your team", "Front desk and a manager can join now"],
] as const;

/** Clinic Home until FMD has verified the clinic's dentist: where the registration stands, and what can be done now. */
export function WaitingHome() {
  const { clinic, user, base } = useClinic();
  const runs = user.role === "clinic_owner" || user.role === "clinic_manager";
  const v = useLoad(() => (runs ? setup.verification(clinic.id) : Promise.resolve(null)));
  if (!runs)
    return (
      <Panel className="p-6 text-center">
        <h2 className="text-[length:calc(20px*var(--hs))] font-semibold text-ink">{clinic.name} is being set up</h2>
        <p className="mt-2 text-[15px] text-ink-2">The calendar, patients and billing open here once FMD has verified the clinic&apos;s dentist.</p>
      </Panel>
    );
  if (v.err) return <ErrorLine>{v.err}</ErrorLine>;
  if (!v.data) return <Loading tall />;
  const sent = v.data.case?.status === "submitted";
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel as="section" className="grid gap-4 p-4 sm:p-6">
        <div>
          <h2 className="text-[length:calc(22px*var(--hs))] font-semibold tracking-[-0.02em] text-ink">Registering {clinic.name}</h2>
          <p className="mt-1 text-[15px] text-ink-2">The calendar, patients and billing open as soon as the dentist is verified.</p>
        </div>
        <Tracker v={v.data} />
        <ButtonLink href={`/clinic/register?clinic=${clinic.id}`} variant={sent && v.data.owner_status === "pending" ? "secondary" : "primary"} className="w-full sm:w-fit">
          {sent && v.data.owner_status === "pending" ? "See what was sent" : "Continue registration"}
        </ButtonLink>
      </Panel>
      <Panel as="section" className="p-4 sm:p-6">
        <h2 className="text-[length:calc(17px*var(--ts))] font-medium text-ink">Get ready meanwhile</h2>
        <ul className="mt-2">
          {MEANWHILE.map(([step, Icon, title, text]) => (
            <li key={step} className="border-t border-line first:border-0">
              <Link href={`${base}/setup?step=${step}`} className="flex min-h-[60px] items-center gap-3 rounded-xl px-1 py-2.5 hover:bg-[var(--surface-glass)]">
                <Icon aria-hidden className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] text-ink">{title}</span>
                  <span className="block text-[14px] text-ink-3">{text}</span>
                </span>
                <ChevronRight aria-hidden className="size-4 text-ink-3" strokeWidth={1.75} />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
