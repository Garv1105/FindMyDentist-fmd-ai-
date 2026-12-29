"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { openCaseCount } from "@/sample/consults";
import { spaceCounts, SPACES } from "@/sample/jobs";
import { MEDIA } from "@/sample/media";
import { hy } from "../ProfileHybrid";
import { JobsLinks } from "./Board";

const DOORS = [
  ["dentist", "/jobs/dentists", SPACES.dentist.title, SPACES.dentist.line, "implant-surgery", "open role"],
  ["team", "/jobs/team", SPACES.team.title, SPACES.team.line, "kid-checkup", "open role"],
  ["consult", "/jobs/consult", "Consultation", "A specialist for one case. Clinics ask, visiting consultants offer.", "xray-implant", "open case"],
] as const;

/** /jobs: pick the kind of work first; its list is the next page. */
export function JobsLanding() {
  const [n, setN] = useState<Record<string, number>>({});
  useEffect(() => void Promise.all([spaceCounts(), openCaseCount()]).then(([s, consult]) => setN({ ...s, consult })), []);
  return (
    <div className="mx-auto grid w-full max-w-[1240px] gap-7 pb-10">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="grid gap-1">
          <h1 className="text-[length:calc(clamp(28px,4vw,48px)*var(--hs))] font-medium leading-[1.06] tracking-[-0.035em] text-ink">Jobs</h1>
          <p className="max-w-[62ch] text-[length:calc(16px*var(--ts))] text-ink-2">What kind of work are you looking for?</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <JobsLinks />
        </div>
      </header>
      <ul className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        {DOORS.map(([k, href, title, line, pic, unit], i) => (
          <li key={k} className="flex">
            <Link
              href={href}
              className={`group grid w-full grid-cols-[116px_minmax(0,1fr)] overflow-hidden rounded-2xl border border-line bg-[var(--surface)] transition-colors hover:border-line-strong sm:grid-cols-[220px_minmax(0,1fr)] lg:grid-cols-1 lg:grid-rows-[auto_1fr] ${hy.focus}`}
            >
              <span className="relative block overflow-hidden lg:aspect-[4/3]">
                <Image
                  src={MEDIA[pic]!.src}
                  alt=""
                  fill
                  priority={i === 0}
                  sizes="(min-width: 1024px) 400px, 220px"
                  className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
              </span>
              <span className="flex min-w-0 flex-col gap-1.5 p-4 sm:p-6">
                <span className="text-[length:calc(clamp(20px,2.2vw,26px)*var(--hs))] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</span>
                <span className="text-[length:calc(16px*var(--ts))] leading-normal text-ink-2">{line}</span>
                <span className="mt-auto flex items-center justify-between gap-3 pt-3 text-[15px] font-medium text-[var(--headline-accent)]">
                  <span className="tabular-nums">{k in n ? `${n[k]} ${unit}${n[k] === 1 ? "" : "s"}` : `See ${unit}s`}</span>
                  <ArrowRight aria-hidden className="size-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" strokeWidth={1.75} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
