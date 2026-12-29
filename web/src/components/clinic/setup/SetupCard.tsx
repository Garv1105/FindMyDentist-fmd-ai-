"use client";

import { ButtonLink, Panel, Tag } from "@/components/app/kit";
import { h3, sub, useLoad } from "@/components/clinic/patients/live/ui";
import { setup } from "@/lib/api/setup";
import { useClinic } from "../Shell";

/** Where clinic setup stands, with the way back into it. Hidden while loading or when the backend refuses. */
export function SetupCard() {
  const { clinic, base } = useClinic();
  const { data } = useLoad(() => setup.status(clinic.id));
  if (!data) return null;
  const listed = data.listing_status === "listed";
  const complete = data.done === data.total;
  return (
    <Panel as="section" className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
      <div className="min-w-0">
        <h2 className={h3}>
          <span className="flex items-center gap-2">
            Clinic profile on FMD
            <Tag tone={listed ? "ok" : data.listing_status === "delisted" ? "warn" : "muted"}>{listed ? "Listed" : data.listing_status === "delisted" ? "Removed by FMD" : "Not listed yet"}</Tag>
          </span>
        </h2>
        <p className={`${sub} mt-1`}>
          <span className="tabular-nums">
            {data.done} of {data.total}
          </span>{" "}
          steps done: details, location, hours, treatments, photos, team and verification.
        </p>
      </div>
      <ButtonLink href={`${base}/setup`} variant={complete ? "secondary" : "primary"} size="sm">
        {complete ? "Edit clinic profile" : "Continue setup"}
      </ButtonLink>
    </Panel>
  );
}
