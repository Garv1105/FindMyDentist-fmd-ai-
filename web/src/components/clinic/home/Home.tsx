"use client";

import { useEffect, useState } from "react";
import { Empty, Panel } from "@/components/app/kit";
import { dayBills, type Bill } from "@/sample/clinic-billing";
import { getClinicHome, type AiTask, type ClinicHome, type FollowUp } from "@/sample/clinic";
import { useClinic } from "../Shell";
import { AiBriefing } from "./AiBriefing";
import { FollowUps } from "./FollowUps";
import { Kpis, type Trends } from "./Kpis";
import { NextAppointments } from "./NextAppointments";

/** Skeleton panels the size of the real ones, so nothing jumps when data arrives. */
export function HomeLoading() {
  return (
    <div className="flex flex-col gap-4" aria-busy aria-label="Loading">
      <Panel className="h-[420px] motion-safe:animate-pulse" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Panel key={i} className="h-[132px] motion-safe:animate-pulse" />
        ))}
      </div>
    </div>
  );
}

/** FMD Clinic Home, layout A: the AI briefing first, then the numbers, then today's list and the follow-ups. */
const paid = (bills: Bill[]) => {
  const day = bills.filter((b) => b.status === "paid");
  return { totalInr: day.reduce((n, b) => n + b.amountInr, 0), count: day.length };
};

export function Home({ seed }: { seed?: { key: string; home: ClinicHome; bills: Bill[] } }) {
  const { clinic, user, base, date, branchId } = useClinic();
  const [home, setHome] = useState<ClinicHome | null>(seed?.home ?? null);
  const [collected, setCollected] = useState(() => paid(seed?.bills ?? []));
  const [key, setKey] = useState(seed?.key ?? "");
  const [failed, setFailed] = useState("");
  const [trends, setTrends] = useState<{ key: string; t: Trends } | null>(null);
  const want = `${date}|${branchId}`;

  useEffect(() => {
    let live = true;
    Promise.all([getClinicHome(clinic.id, { date, branchId }), dayBills(clinic.id, { branchId, date })]).then(
      ([h, bills]) => {
        if (!live) return;
        setCollected(paid(bills));
        setHome(h);
        setKey(want);
        setFailed("");
      },
      () => live && setFailed(want),
    );
    return () => {
      live = false;
    };
  }, [clinic.id, date, branchId, want]);

  // the week around the chosen day, for the small charts; the numbers never wait for it
  useEffect(() => {
    let live = true;
    const days = (from: number) => [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(Date.parse(`${date}T00:00:00Z`) + (from + i) * 86_400_000).toISOString().slice(0, 10));
    const counts = (list: string[], pick: (h: ClinicHome) => number) => Promise.all(list.map(async (d) => ({ date: d, n: pick(await getClinicHome(clinic.id, { date: d, branchId })) })));
    Promise.all([
      counts(days(-6), (h) => h.counts.total),
      counts(days(0), (h) => h.counts.unconfirmed),
      Promise.all(days(-6).map(async (d) => ({ date: d, n: paid(await dayBills(clinic.id, { branchId, date: d })).totalInr }))),
    ]).then(([total, unconfirmed, collected]) => live && setTrends({ key: `${date}|${branchId}`, t: { total, unconfirmed, collected } }), () => undefined);
    return () => {
      live = false;
    };
  }, [clinic.id, date, branchId]);

  // updates replace one item in whatever is on screen now, never an older copy
  const putTask = (t: AiTask) => setHome((h) => h && { ...h, tasks: h.tasks.map((x) => (x.id === t.id ? t : x)) });
  const putFollowUp = (f: FollowUp) => setHome((h) => h && { ...h, followUps: h.followUps.map((x) => (x.id === f.id ? f : x)) });

  if (failed === want)
    return (
      <Panel className="p-6">
        <Empty title="This day couldn't be loaded" hint="Try another date or branch, or reload the page." />
      </Panel>
    );
  if (!home || key !== want) return <HomeLoading />;

  return (
    <div className="flex flex-col gap-4">
      <div className="fmd-enter">
        <AiBriefing home={home} user={user} clinicId={clinic.id} onTask={putTask} />
      </div>
      <div className="fmd-enter">
        <Kpis home={home} base={base} collected={collected} trends={trends?.key === want ? trends.t : null} />
      </div>
      <div className="fmd-enter grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <NextAppointments appts={home.next} base={base} isToday={home.isToday} />
        <FollowUps
          items={home.followUps}
          clinicId={clinic.id}
          base={base}
          onChange={putFollowUp}
        />
      </div>
      <p className="text-right text-[13px] text-ink-3">Figures come from what&apos;s recorded in FMD Clinic. They&apos;re operational, not audited.</p>
    </div>
  );
}
