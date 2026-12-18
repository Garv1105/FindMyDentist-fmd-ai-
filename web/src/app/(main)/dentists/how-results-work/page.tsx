import type { Metadata } from "next";
import { ArrowLeft, BadgeCheck, Ban, Clock3, Database, ListOrdered, MessageSquareText } from "lucide-react";
import Link from "@/components/Link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Panel } from "@/components/app/kit";

export const metadata: Metadata = {
  title: "How FMD orders results · FMD",
  description: "How Find a dentist decides which dentists to show, and in what order. No dentist can pay to rank higher.",
};

/** Keep in step with main-websie server/app/services/search/scoring.py: this is the promise patients read. */
export default function Page() {
  return (
    <article className="mx-auto grid w-full max-w-[720px] gap-5">
      <Link href="/dentists" className="inline-flex w-fit items-center gap-1.5 rounded-full py-1 text-[14px] font-medium text-[var(--accent)] hover:underline">
        <ArrowLeft className="size-4" strokeWidth={1.9} aria-hidden /> Find a dentist
      </Link>
      <header className="grid gap-2">
        <h1 className="text-[length:calc(28px*var(--hs))] font-semibold tracking-[-0.02em] text-ink sm:text-[length:calc(32px*var(--hs))]">How FMD orders results</h1>
        <p className="text-[length:calc(15.5px*var(--ts))] leading-relaxed text-ink-3">What decides which dentists you see when you search, and in what order.</p>
      </header>

      <Section icon={Ban} title="No dentist can pay to rank higher" lead>
        <p>Payment plays no part in the order of results. That includes a dentist&apos;s FMD membership. FMD doesn&apos;t show sponsored or promoted dentists in search.</p>
      </Section>

      <Section icon={BadgeCheck} title="Who appears">
        <p>Only dentists whose registration FMD has checked with their State Dental Council. FMD also checks their BDS and any MDS against the certificates. A dentist doesn&apos;t appear while FMD has suspended their profile.</p>
      </Section>

      <Section icon={ListOrdered} title="What decides the order">
        <ol className="grid gap-3">
          {(
            [
              ["How well they match your search", "This counts most. A dentist with a verified MDS in the specialty you need comes first. Next come dentists who list the treatment, or work in the area you described. A dentist whose name matches comes up when you search for a name. Each result says why it's shown."],
              ["How complete their profile is", "This counts a little. A photo, a description and the treatments they offer give you more to go on."],
              ["New on FMD", "Dentists who joined in the last 60 days get a small lift that fades away, so newcomers get a fair first look. It's never enough to put them above a clearly better match."],
            ] as const
          ).map(([head, text], i) => (
            <li key={head} className="grid grid-cols-[28px_1fr] gap-3">
              <span className="grid size-7 place-items-center rounded-full bg-[var(--accent-soft)] text-[13px] font-semibold text-[var(--accent)]">{i + 1}</span>
              <span>
                <b className="font-semibold text-ink">{head}.</b> {text}
              </span>
            </li>
          ))}
        </ol>
        <p>When dentists match equally well, their order changes from day to day, so no one holds the top spot. It stays the same within a day, so you can page back and forth.</p>
        <p>Years of experience don&apos;t change the order unless you choose &ldquo;Most experienced&rdquo;. FMD counts experience only from dates it has verified.</p>
      </Section>

      <Section icon={MessageSquareText} title="Searching in your own words">
        <p>You can describe a problem, like &ldquo;bleeding gums&rdquo; or &ldquo;my child has a cavity&rdquo;. FMD matches it to the kinds of dentists and treatments that usually help. This is only a suggestion, not a diagnosis; a dentist will examine you and advise you.</p>
      </Section>

      <Section icon={Clock3} title="What FMD checks, and what dentists write">
        <p>FMD checks the registration, degrees and specialties. The description, areas of practice, treatments, languages, awards and memberships are written by the dentist. FMD can hide anything that breaks its rules.</p>
      </Section>

      <Section icon={Database} title="What FMD keeps about searches">
        <p>To improve search, FMD keeps the words searched, the filters, the number of results and which result was opened. It doesn&apos;t keep who searched: no name, account, phone number or IP address. Long numbers are removed from searches before they&apos;re saved. These records are deleted after 90 days.</p>
      </Section>
    </article>
  );
}

function Section({ icon: Icon, title, lead = false, children }: { icon: LucideIcon; title: string; lead?: boolean; children: ReactNode }) {
  return (
    <Panel as="section" className={`grid gap-3 p-5 text-[length:calc(15px*var(--ts))] leading-relaxed text-ink-2 sm:p-6 ${lead ? "border-[color-mix(in_srgb,var(--accent)_40%,transparent)]" : ""}`}>
      <h2 className="flex items-center gap-2.5 text-[length:calc(17px*var(--ts))] font-semibold text-ink">
        <Icon className="size-5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden /> {title}
      </h2>
      {children}
    </Panel>
  );
}
