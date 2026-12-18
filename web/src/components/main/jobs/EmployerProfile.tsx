"use client";

import Image from "next/image";
import Link from "@/components/Link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/app/kit";
import { Cover } from "@/components/main/CoverPhoto";
import { Verified } from "@/components/main/explore/icons";
import { CREATORS } from "@/sample/creators";
import { employerById, employerJobs, type Job } from "@/sample/jobs";
import { MEDIA } from "@/sample/media";
import { EmployerLogo, JobCard } from "./JobCard";

const KIND = { clinic: "Dental clinic", dentist: "Dentist's practice", company: "Dental company" };

/** /jobs/employers/[id]: who they are, what the place looks like, and every role they have open. */
export function EmployerProfile() {
  const { id } = useParams<{ id: string }>();
  const e = employerById(id);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  useEffect(() => {
    employerJobs(id).then(setJobs);
  }, [id]);
  if (!e)
    return (
      <div className="card grid justify-items-start gap-3 p-6">
        <h1 className="text-[length:calc(19px*var(--hs))] font-semibold text-ink">This employer isn&apos;t on FMD</h1>
        <ButtonLink href="/jobs" variant="secondary">
          FMD Jobs
        </ButtonLink>
      </div>
    );
  const photos = e.photos.flatMap((k) => MEDIA[k] ?? []);
  const creator = CREATORS.find((c) => c.id === e.id);
  return (
    <div className="grid gap-8 pb-10">
      <Link href="/jobs" className="w-fit text-[14px] font-semibold text-ink-3 hover:text-ink">
        ← FMD Jobs
      </Link>
      <header className="card overflow-hidden">
        <span className="relative block h-44 sm:h-60">
          {photos[0] ? <Image src={photos[0].src} alt={photos[0].alt} fill priority sizes="(min-width: 1280px) 1240px, 100vw" className="object-cover" /> : <Cover who={e.id} />}
        </span>
        <div className="flex flex-wrap items-center gap-5 p-6 sm:p-8">
          <EmployerLogo e={e} size={76} />
          <div className="min-w-0 flex-1 basis-[240px]">
            <h1 className="flex flex-wrap items-center gap-2 text-[length:calc(26px*var(--hs))] font-bold leading-tight tracking-[-0.02em] text-ink sm:text-[length:calc(32px*var(--hs))]">
              {e.name} {e.verified && <Verified size={22} />}
            </h1>
            <p className="mt-1 text-[length:calc(15px*var(--ts))] text-ink-3">{[KIND[e.kind], e.city, e.size].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {creator && (
              <ButtonLink href={`/explore/u/${creator.handle}`} variant="secondary">
                Posts
              </ButtonLink>
            )}
            {e.kind === "clinic" && e.clinic_id && e.clinic_id !== "smile-studio" && <ButtonLink href={`/clinics/${e.clinic_id}`}>Clinic page</ButtonLink>}
          </div>
        </div>
      </header>
      <section aria-labelledby="about" className="card grid gap-4 p-6 sm:p-8">
        <h2 id="about" className="text-[length:calc(20px*var(--hs))] font-bold tracking-[-0.02em] text-ink">
          About
        </h2>
        <p className="max-w-[68ch] text-[length:calc(16px*var(--ts))] leading-relaxed text-ink-2">{e.about}</p>
        {photos.length > 1 && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.slice(1).map((m) => (
              <li key={m.key} className="relative aspect-[4/3] overflow-hidden rounded-[16px]">
                <Image src={m.src} alt={m.alt} fill sizes="(min-width: 640px) 380px, 50vw" className="object-cover" />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="roles" className="grid gap-5">
        <h2 id="roles" className="text-[length:calc(20px*var(--hs))] font-bold tracking-[-0.02em] text-ink">
          Open roles
        </h2>
        {jobs === null ? (
          <div className="card h-40 animate-pulse" aria-busy />
        ) : jobs.length ? (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {jobs.map((j) => (
              <li key={j.id} className="flex">
                <JobCard j={j} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="card p-6 text-[length:calc(15px*var(--ts))] text-ink-2">No open roles right now.</p>
        )}
      </section>
    </div>
  );
}
