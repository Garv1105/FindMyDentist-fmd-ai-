"use client";

import { Building2, CalendarClock, Check, Clock3, ExternalLink, Languages, MapPin, Phone, ShieldCheck, Star, type LucideIcon } from "lucide-react";
import Link from "@/components/Link";
import { useState, type ReactNode } from "react";
import { SponsoredBadge } from "@/components/badges";
import { PostGrid } from "../../PostGrid";
import { feeRange } from "@/lib/format";
import { POLICY } from "@/sample/providers";
import { ASPECTS, type Aspect } from "@/sample/reviews";
import { hy } from "../../ProfileHybrid";
import { Times } from "./parts";
import type { DentistView } from "./useDentistProfile";

/**
 * The profile's tabs (Overview, Ratings, Clinic; posts are drawn by HybridLayout) and the booking card beside them.
 * Reading comes first: 16–17 px text, nothing under 14 px, bold kept for names and headings.
 */
const h2 = "text-[length:calc(20px*var(--hs))] font-semibold tracking-[-0.01em] text-ink";
const body = "text-[length:calc(16px*var(--ts))] leading-relaxed";
const more = `min-h-11 w-fit rounded-lg text-[15px] font-medium text-[var(--headline-accent)] hover:underline ${hy.focus}`;

function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`grid gap-4 sm:!p-7 ${hy.card}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className={h2}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/* ---------------- Overview: who they are, what they treat, where they trained, what FMD checked ---------------- */

/** One line of a career: the years on the left, so the column reads as a timeline */
function Line({ years, title, place }: { years: string; title: string; place?: string }) {
  return (
    <li className="grid gap-x-6 gap-y-0.5 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0 sm:grid-cols-[112px_minmax(0,1fr)]">
      <span className="pt-0.5 text-[15px] tabular-nums text-ink-3">{years}</span>
      <span className="min-w-0">
        <span className={`block font-medium text-ink ${body}`}>{title}</span>
        {place && <span className="block text-[15px] leading-relaxed text-ink-2">{place}</span>}
      </span>
    </li>
  );
}

const SHOWN = 8;

export function Overview({ v }: { v: DentistView }) {
  const { p, posts, pickTab } = v;
  const [all, setAll] = useState(false);
  const verified = p.verification.status === "verified";
  const fees = new Map(p.serviceFees.map((f) => [f.service, f]));
  const treats = [...new Set([...fees.keys(), ...p.services])]; // the ones with a price first
  return (
    <div className="grid gap-4">
      <Section id="ov-about" title={`About ${p.name}`}>
        {p.bio ? <p className="max-w-[68ch] text-pretty text-[length:calc(17px*var(--ts))] leading-[1.7] text-ink">{p.bio}</p> : <p className={`${body} text-ink-2`}>{p.name} hasn&apos;t written an introduction yet.</p>}
        <p className={`flex items-center gap-2.5 text-ink-2 ${body}`}>
          <Languages aria-hidden className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} /> Speaks {p.languages.join(", ")}
        </p>
      </Section>

      {treats.length > 0 && (
        <Section id="ov-treat" title="Treatments" aside={fees.size > 0 ? <span className="text-[15px] text-ink-3">Estimates, confirmed after a check-up</span> : undefined}>
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {(all ? treats : treats.slice(0, SHOWN)).map((t) => (
              <li key={t} className={`flex items-baseline justify-between gap-4 border-t border-line py-3 max-sm:first:border-t-0 sm:[&:nth-child(-n+2)]:border-t-0 ${body}`}>
                <span className="text-ink">{t}</span>
                {fees.has(t) && <span className="shrink-0 tabular-nums text-ink-2">{feeRange(fees.get(t)!)}</span>}
              </li>
            ))}
          </ul>
          {treats.length > SHOWN && (
            <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={more}>
              {all ? "Show fewer" : `Show all ${treats.length} treatments`}
            </button>
          )}
        </Section>
      )}

      {p.experience.length > 0 && (
        <Section id="ov-exp" title="Experience">
          <ul>
            {p.experience.map((e) => (
              <Line key={e.title + e.years} {...e} />
            ))}
          </ul>
        </Section>
      )}

      {p.education.length > 0 && (
        <Section id="ov-edu" title="Education">
          <ul>
            {p.education.map((e) => (
              <Line key={e.title + e.years} {...e} />
            ))}
          </ul>
        </Section>
      )}

      <Section id="ov-check" title="What FMD checked">
        <div className="flex gap-3.5">
          <ShieldCheck aria-hidden className={`mt-0.5 size-6 shrink-0 ${verified ? "text-[var(--accent)]" : "text-ink-3"}`} strokeWidth={1.75} />
          <div className="grid gap-1">
            <p className={`font-medium text-ink ${body}`}>{p.verification.checks}</p>
            {p.registration && <p className="text-[15px] text-ink-2">Registration number {p.registration}</p>}
            <p className="max-w-[64ch] text-[15px] leading-relaxed text-ink-3">
              {verified ? "Verified means the dental council registration is real and current. It isn't a rating of the care." : "Ask the clinic for the dentist's registration number before your visit."}
            </p>
            {p.sponsored && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[15px] text-ink-3">
                <SponsoredBadge /> Paid placement by {p.sponsored.sponsor}, not a clinical endorsement.
              </p>
            )}
          </div>
        </div>
      </Section>

      {posts.length > 0 && (
        <Section
          id="ov-posts"
          title="Latest posts"
          aside={
            <button type="button" onClick={() => pickTab("posts")} className={more}>
              See all {posts.length}
            </button>
          }
        >
          <PostGrid posts={posts.slice(0, 3)} square />
        </Section>
      )}
    </div>
  );
}

/* ---------------- the booking card, beside every tab ---------------- */

export function BookingCard({ v }: { v: DentistView }) {
  const { p, avail } = v;
  const live = avail.mode === "live" && avail.slots.length > 0;
  return (
    <section aria-labelledby="bk-h" className={`grid gap-5 sm:!p-6 ${hy.card}`}>
      <div className="grid gap-1.5">
        <h2 id="bk-h" className={h2}>
          {live ? "Next open times" : "Book a visit"}
        </h2>
        {!live && <p className="text-[15px] leading-relaxed text-ink-2">Choose a day and a part of the day. The clinic replies with an exact time, usually within a day.</p>}
      </div>
      {live && <Times p={p} slots={avail.slots} />}
      <Link href={`/book/${p.id}`} className={`${hy.secondary} w-full`}>
        <CalendarClock aria-hidden className="size-[18px]" strokeWidth={2} /> {live ? "See all times" : "Choose a day"}
      </Link>
      <ul aria-label="Good to know" className="grid gap-3 border-t border-line pt-5 text-[15px] leading-snug text-ink-2">
        {[`Free to change or cancel up to ${POLICY.freeCancelHours} hours before`, "Nothing to pay online; you pay at the clinic"].map((x) => (
          <li key={x} className="flex gap-2.5">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" strokeWidth={2.5} /> {x}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------- Ratings (stars only) ---------------- */

function Stars({ n, size = "size-4" }: { n: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${n.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={`${size} ${i <= Math.round(n) ? "fill-amber-300 text-amber-300" : "text-ink-4/40"}`} strokeWidth={1.5} />
      ))}
    </span>
  );
}

export function Ratings({ v }: { v: DentistView }) {
  const data = v.ratings;
  if (!data) return <div className={`h-40 animate-pulse ${hy.card}`} aria-busy />;
  if (data.count === 0)
    return (
      <Section id="rev-h" title="No ratings yet">
        <p className={`max-w-[60ch] text-ink-2 ${body}`}>Only patients who visited {v.p.name} through FMD can rate, so every rating here will be from a real visit.</p>
      </Section>
    );
  return (
    <Section id="rev-h" title="Patient ratings">
      <div className="grid items-center gap-8 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-12">
        <div className="grid gap-2">
          <span className="text-[length:calc(56px*var(--hs))] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">{data.averages.overall?.toFixed(1)}</span>
          <Stars n={data.averages.overall ?? 0} size="size-5" />
          <span className="text-[15px] text-ink-2">
            {data.count} {data.count === 1 ? "rating" : "ratings"}
          </span>
        </div>
        <dl className="grid gap-4">
          {(Object.keys(ASPECTS) as Aspect[])
            .filter((a) => a !== "overall")
            .map((a) => {
              const n = data.averages[a] ?? 0;
              return (
                <div key={a} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2">
                  <dt className={`text-ink ${body}`}>{ASPECTS[a]}</dt>
                  <dd className={`tabular-nums text-ink-2 ${body}`}>{n ? n.toFixed(1) : "–"}</dd>
                  <dd aria-hidden className="col-span-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
                    <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(n / 5) * 100}%` }} />
                  </dd>
                </div>
              );
            })}
        </dl>
      </div>
      <p className="text-[15px] leading-relaxed text-ink-3">Every rating from a verified visit counts, low ones too. They&apos;re about the experience, not clinical results.</p>
    </Section>
  );
}

/* ---------------- Clinic ---------------- */

function Row({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-3.5 gap-y-0.5 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
      <Icon aria-hidden className="mt-0.5 size-5 text-ink-3" strokeWidth={1.75} />
      <dt className="text-[15px] text-ink-3">{label}</dt>
      <dd className={`col-start-2 text-ink ${body}`}>{children}</dd>
    </div>
  );
}

export function Clinic({ v }: { v: DentistView }) {
  const { c } = v;
  if (!c) return null; // the tab isn't offered without a clinic
  return (
    <Section id="clinic-h" title={c.name}>
      <dl>
        <Row icon={MapPin} label="Address">
          {[c.address, c.area, c.city].filter((x, i, l) => x && l.indexOf(x) === i).join(", ")}
        </Row>
        <Row icon={Clock3} label="Opening hours">
          {c.hours}
        </Row>
        {c.phone && (
          <Row icon={Phone} label="Phone">
            <a href={`tel:${c.phone}`} className={`rounded tabular-nums hover:underline ${hy.focus}`}>
              {c.phone}
            </a>
          </Row>
        )}
        {c.facilities.length > 0 && (
          <Row icon={Building2} label="Facilities">
            {c.facilities.join(", ")}
          </Row>
        )}
      </dl>
      <div className="flex flex-wrap gap-2 pt-1">
        <a href={c.mapUrl} target="_blank" rel="noreferrer" className={`${hy.secondary} flex-1 sm:flex-none`}>
          Open in Google Maps <ExternalLink aria-hidden className="size-4" strokeWidth={1.9} />
        </a>
        <Link href={`/clinics/${c.id}`} className={`${hy.secondary} flex-1 sm:flex-none`}>
          View clinic page
        </Link>
      </div>
    </Section>
  );
}

