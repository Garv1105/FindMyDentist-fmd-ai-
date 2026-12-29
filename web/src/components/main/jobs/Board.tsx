"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { Verified } from "@/components/main/explore/icons";
import { useViewer } from "@/lib/useViewer";
import { canManageApplicants, canPostJobs } from "@/lib/viewer";
import { DENTIST_ROLES, EXPERIENCE, searchJobs, SPACES, TEAM_ROLES, TYPES, type Job, type Space } from "@/sample/jobs";
import { hy } from "../ProfileHybrid";
import { experience, payText } from "./JobCard";
import { JobPage } from "./JobPage";
import { CITY_OPTIONS, JobsHead, Line, Lines, LinesSkeleton, NoLines, Pick, SearchBox, setQuery } from "./Lines";

export function JobsLinks() {
  const viewer = useViewer();
  return (
    <>
      {viewer && (
        <Link href="/jobs/applications" className={hy.secondary}>
          My applications
        </Link>
      )}
      {viewer && (
        <Link href="/account/career" className={hy.secondary}>
          Career profile
        </Link>
      )}
      {canManageApplicants(viewer ?? null) && (
        <Link href="/jobs/mine" className={hy.secondary}>
          Your listings
        </Link>
      )}
      {canPostJobs(viewer ?? null) && (
        <Link href="/jobs/new" className={hy.primary}>
          Post a job
        </Link>
      )}
    </>
  );
}

const CLEAR = { q: "", role: "", city: "", type: "", experience: "", job: "" };

/** /jobs/dentists and /jobs/team: one line per job; its summary opens right under it. */
export function SpaceBoard({ space }: { space: Space }) {
  const params = useSearchParams();
  const get = (k: string) => params.get(k) ?? "";
  const f = { q: get("q"), role: get("role"), city: get("city"), type: get("type"), experience: get("experience") };
  const [items, setItems] = useState<Job[] | null>(null);
  const viewer = useViewer();
  // which job is open is not a filter: choosing one must not search again
  const key = JSON.stringify(f);
  useEffect(() => {
    let on = true;
    void searchJobs(viewer?.id ?? null, { space, ...f }).then((r) => on && setItems(r.items));
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the query string is the input
  }, [key, space, viewer?.id]);
  const open = get("job"); // every line starts closed; a link can open one

  return (
    <div className="mx-auto grid w-full max-w-[1240px] grid-cols-[minmax(0,1fr)] gap-6 pb-10">
      <JobsHead active={space} line={space === "dentist" ? "Associates, specialists and locums. Only dentists verified by FMD can apply." : SPACES.team.line} actions={<JobsLinks />} />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={f.q} label="Role, clinic or area" onSearch={(q) => setQuery({ q, job: "" })} />
        <Pick label="Role" any="Any role" value={f.role} options={Object.entries(space === "dentist" ? DENTIST_ROLES : TEAM_ROLES)} onChange={(role) => setQuery({ role, job: "" })} />
        <Pick label="City" any="Any city" value={f.city} options={CITY_OPTIONS} onChange={(city) => setQuery({ city, job: "" })} />
        <Pick label="Hours" any="Any hours" value={f.type} options={Object.entries(TYPES)} onChange={(type) => setQuery({ type, job: "" })} />
        <Pick label="Experience" any="Any experience" value={f.experience} options={Object.entries(EXPERIENCE)} onChange={(x) => setQuery({ experience: x, job: "" })} />
      </div>
      <p role="status" className="sr-only">
        {items && `${items.length} open ${items.length === 1 ? "job" : "jobs"}`}
      </p>
      {items === null ? (
        <LinesSkeleton />
      ) : items.length === 0 ? (
        <NoLines text="No jobs match these filters" onClear={() => setQuery(CLEAR)} />
      ) : (
        <Lines heads={["Role", "Pay", "Place", "Hours", "Experience"]}>
          {items.map((j) => (
            <Line
              key={j.id}
              title={j.title}
              by={
                <>
                  <span className="truncate">{j.employer.name}</span>
                  {j.employer.verified && <Verified size={15} />}
                </>
              }
              pay={payText(j)}
              facts={[[j.area, j.city].filter(Boolean).join(", "), j.hours ?? TYPES[j.type], experience(j)]}
              open={open === j.id}
              onToggle={() => setQuery({ job: open === j.id ? "" : j.id })}
            >
              <JobPage job={j} />
            </Line>
          ))}
        </Lines>
      )}
    </div>
  );
}
