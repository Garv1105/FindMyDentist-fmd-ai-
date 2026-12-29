"use client";

import { Building2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, Panel, Tag } from "@/components/app/kit";
import { ErrorLine, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { fmd } from "@/lib/fmd";
import { authChanged } from "@/lib/me";

type LinkRead = { clinic_id: string; clinic_name: string; clinic_city: string; role: "owner" | "manager" | "dentist" | "receptionist"; engagement: "associate" | "consultant" | null; status: "invited" | "requested"; note: string | null; invited_by_name: string | null; since: string };
type Report = { id: string; clinic_id: string; clinic_name: string; reason_label: string; status: "open" | "resolved"; outcome_label: string | null; resolution_note: string | null; created_at: string };
const ROLE = { owner: "owner", manager: "manager", dentist: "dentist", receptionist: "front desk" } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const as = (l: LinkRead) => (l.role === "dentist" && l.engagement ? `${l.engagement} dentist` : ROLE[l.role]);

/**
 * Clinic invites waiting for me and my requests to join (GET /me/clinic-links, accept, decline, withdraw), and the
 * clinics I reported (GET /me/clinic-reports). Shows nothing when there's nothing.
 */
export function ClinicLinks() {
  const router = useRouter();
  const data = useLoad(() => Promise.all([fmd<LinkRead[]>("/me/clinic-links"), fmd<Report[]>("/me/clinic-reports")]));
  const { busy, err, run } = useRun();
  if (!data.data) return null;
  const [links, reports] = data.data;
  if (!links.length && !reports.length) return null;
  const act = (l: LinkRead, what: "accept" | "decline" | "withdraw") =>
    void run(async () => {
      await fmd(`/me/clinic-links/${l.clinic_id}/${what}`, { method: "POST" });
      if (what === "accept") {
        authChanged(); // a new workspace
        return router.push(`/clinic/${l.clinic_id}`);
      }
      await data.reload();
    });
  return (
    <Panel as="section" className="grid gap-3 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-[length:calc(16px*var(--ts))] font-medium text-ink">
        <Building2 aria-hidden className="size-4 text-ink-3" strokeWidth={1.75} /> Clinics
      </h2>
      <ErrorLine>{err}</ErrorLine>
      {links.length > 0 && (
        <ul>
          {links.map((l) => (
            <li key={l.clinic_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0">
              <span className="min-w-0">
                <span className="block text-[15px] text-ink">
                  {l.clinic_name} <span className="text-[13px] text-ink-3">· {l.clinic_city}</span>
                </span>
                <span className="block text-[13px] text-ink-3">
                  {l.status === "invited" ? `${l.invited_by_name ?? "The clinic"} invited you as ${as(l)} · ${day(l.since)}` : `You asked to join as ${as(l)} · ${day(l.since)}`}
                </span>
                {l.note && <span className="mt-1 block text-[14px] text-ink-2">“{l.note}”</span>}
              </span>
              {l.status === "invited" ? (
                <span className="flex gap-2">
                  <Button size="sm" disabled={busy} onClick={() => act(l, "accept")}>
                    Join
                  </Button>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(l, "decline")}>
                    Decline
                  </Button>
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Tag tone="warn">Waiting for the owner</Tag>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(l, "withdraw")}>
                    Withdraw
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {reports.length > 0 && (
        <div className={links.length ? "border-t border-line pt-3" : ""}>
          <p className="mb-1 text-[13.5px] text-ink-3">Clinics you reported</p>
          <ul>
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[14px]">
                <span className="min-w-0">
                  <span className="text-ink">{r.clinic_name}</span> <span className="text-ink-3">· {r.reason_label} · {day(r.created_at)}</span>
                  {r.resolution_note && <span className="block text-[13px] text-ink-2">{r.resolution_note}</span>}
                </span>
                <Tag tone={r.status === "open" ? "warn" : "muted"}>{r.status === "open" ? "FMD is looking" : (r.outcome_label ?? "Closed")}</Tag>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
