"use client";

import { Check, CircleAlert, Clock3 } from "lucide-react";
import type { ReactNode } from "react";
import { Tag, type Tone } from "@/components/app/kit";
import type { Verification } from "@/lib/api/setup";
import type { RegMark } from "@/lib/registration";

const LOOK: Record<RegMark, [Tone, string]> = { done: ["ok", "Done"], waiting: ["accent", "With FMD"], fix: ["warn", "Needs you"], todo: ["muted", "To do"] };

export function MarkIcon({ mark, n }: { mark: RegMark; n?: number }) {
  const tone = {
    done: "bg-[color-mix(in_srgb,var(--tone-ok)_16%,transparent)] text-[var(--tone-ok)]",
    waiting: "bg-[var(--accent-soft)] text-[var(--headline-accent)]",
    fix: "bg-[color-mix(in_srgb,var(--tone-warn)_16%,transparent)] text-[var(--tone-warn)]",
    todo: "bg-[var(--button-secondary)] text-ink-2",
  }[mark];
  return (
    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-[14px] font-semibold tabular-nums ${tone}`}>
      {mark === "done" ? <Check className="size-4" strokeWidth={2.5} /> : mark === "waiting" ? <Clock3 className="size-4" strokeWidth={2} /> : mark === "fix" ? <CircleAlert className="size-4" strokeWidth={2} /> : n}
    </span>
  );
}

export const MarkTag = ({ mark, children }: { mark: RegMark; children?: ReactNode }) => <Tag tone={LOOK[mark][0]}>{children ?? LOOK[mark][1]}</Tag>;

const DENTIST: Record<NonNullable<Verification["owner_status"]>, [RegMark, string]> = {
  none: ["todo", "The dentist who owns the clinic hasn't joined yet."],
  unverified: ["todo", "The council registration, degrees and ID still have to be sent to FMD."],
  pending: ["waiting", "FMD is checking the registration with the dental council."],
  verified: ["done", "Verified. The calendar, patients and billing are open."],
  rejected: ["fix", "FMD couldn't approve this yet. See what's needed and send it again."],
};

/** The clinic's own line: the case decides once it's sent, before that what's still missing. */
function clinicLine(v: Verification): [RegMark, string] {
  const c = v.case;
  if (v.listing_status === "listed") return ["done", "Approved."];
  if (c?.status === "submitted") return ["waiting", "FMD is checking the address, documents and video."];
  if (c && ["needs_info", "rejected", "revoked"].includes(c.status)) return ["fix", c.decision_note ?? "FMD needs something more from you."];
  const left = [...v.missing_steps, ...v.requirements.filter((r) => !r.met).map((r) => r.label)];
  return ["todo", left.length ? `Still needed: ${left.join("; ")}.` : "Everything is here. Send it to FMD."];
}

/** "Dentist: with FMD. Clinic: still needed…": the whole registration at a glance, for the clinic's Home and the last step. */
export function Tracker({ v }: { v: Verification }) {
  const rows: [string, RegMark, string][] = [
    [v.owner_name ? `Dentist check: ${v.owner_name}` : "Dentist check", ...DENTIST[v.owner_status ?? "none"]],
    ["Clinic check", ...clinicLine(v)],
    ["Live on FMD", v.listing_status === "listed" ? "done" : "todo", v.listing_status === "listed" ? "Patients can find the clinic and ask for visits." : "Once both checks are approved, patients can find the clinic and ask for visits."],
  ];
  return (
    <ol className="grid gap-1">
      {rows.map(([title, mark, text], i) => (
        <li key={title} className="flex items-start gap-3 border-t border-line py-3.5 first:border-0">
          <MarkIcon mark={mark} n={i + 1} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium text-ink">{title}</span>
            <span className="mt-0.5 block text-[14px] text-ink-2">{text}</span>
          </span>
          <MarkTag mark={mark}>{i === 2 && mark === "todo" ? "Next" : undefined}</MarkTag>
        </li>
      ))}
    </ol>
  );
}
