"use client";

import Link from "@/components/Link";
import { Empty, Panel, Tag } from "@/components/app/kit";
import { FollowUps } from "@/components/clinic/billing/live/Desk";
import { ErrorLine, h3, row, sub, useLoad, useSay } from "@/components/clinic/patients/live/ui";
import { fmd } from "@/lib/fmd";
import { shortDate, type Test } from "@/lib/api/patients";
import { useClinic } from "../Shell";

type OpenTest = { test: Test; patient_name: string; patient_number: number };
const WAITING: Record<string, [string, "warn" | "accent" | "ok"]> = { ordered: ["Ordered", "warn"], in_progress: ["At the lab", "accent"], result_in: ["Result in: review it", "ok"] };

/** Tasks on Keshav's backend: today's call list (GET /follow-ups) and tests still waiting on a result or a review (GET /tests/open). */
export function LiveTasks() {
  const { clinic, base, user } = useClinic();
  const [say, said] = useSay();
  return (
    <div className="flex flex-col gap-4">
      {said}
      {user.role !== "dentist" && <FollowUps clinicId={clinic.id} base={base} say={say} />}
      <OpenTests clinicId={clinic.id} base={base} />
    </div>
  );
}

function OpenTests({ clinicId, base }: { clinicId: string; base: string }) {
  const list = useLoad(() => fmd<OpenTest[]>(`/clinics/${clinicId}/tests/open`));
  if (list.err) return <ErrorLine>{list.err}</ErrorLine>;
  if (!list.data) return <Panel className="h-[200px] motion-safe:animate-pulse" />;
  return (
    <Panel as="section" className="p-4 sm:p-5">
      <h2 className={`${h3} mb-1`}>
        Tests waiting <span className={sub}>oldest first</span>
      </h2>
      {list.data.length === 0 ? (
        <Empty title="No tests waiting" hint="X-rays and lab tests ordered for patients show here until a dentist reviews the result." />
      ) : (
        <ul>
          {list.data.map(({ test: t, patient_name, patient_number }) => (
            <li key={t.id} className={row}>
              <span className="min-w-0">
                <Link href={`${base}/patients/${t.patient_id}?tab=tests`} className="block text-[length:calc(15px*var(--ts))] text-ink hover:underline">
                  {t.name}
                  {t.teeth.length > 0 && <span className="text-ink-3"> · teeth {t.teeth.join(", ")}</span>}
                </Link>
                <span className="block text-[13px] text-ink-3">
                  {patient_name} · no. <span className="tabular-nums">{patient_number}</span> · ordered {shortDate(t.created_at)} by {t.ordered_by_name}
                  {t.place === "outside" && ` · ${t.lab_name ?? "outside lab"}`}
                </span>
              </span>
              {WAITING[t.status] && <Tag tone={WAITING[t.status][1]}>{WAITING[t.status][0]}</Tag>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
