"use client";

import { useEffect, useState } from "react";
import { Button, Empty, Panel } from "@/components/app/kit";
import { FollowUps } from "@/components/clinic/billing/live/Desk";
import { useSay } from "@/components/clinic/patients/live/ui";
import { insights, type LiveHomeData } from "@/lib/api/insights";
import { useClinic } from "../Shell";
import { AiBriefing } from "./AiBriefing";
import { HomeLoading } from "./Home";
import { Kpis } from "./Kpis";
import { NextAppointments } from "./NextAppointments";
import { WaitingHome } from "./WaitingHome";

/** "You have 6 visits today, the first at 9:30. 2 requests are waiting for your answer." */
function briefing(h: LiveHomeData) {
  const day = h.isToday ? "today" : "on this day";
  const { total, unconfirmed: u } = h.counts;
  const first = total ? `You have ${total} visit${total === 1 ? "" : "s"} ${day}, the first at ${h.firstAt}.` : `No visits ${day}.`;
  return u ? `${first} ${u} ${u === 1 ? "is" : "are"} waiting for your answer.` : first;
}

/** Clinic Home on the FastAPI backend, for the day in the top bar: a dentist gets their own day, the desk and owner the clinic's. */
export function LiveHome() {
  return useClinic().clinic.waiting ? <WaitingHome /> : <OpenHome />;
}

function OpenHome() {
  const { clinic, user, base, date } = useClinic();
  const [got, setGot] = useState<{ date: string; home?: LiveHomeData; err?: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [say, said] = useSay();
  useEffect(() => {
    let live = true;
    insights.home(clinic.id, date).then(
      (home) => live && setGot({ date, home }),
      (e: Error) => live && setGot({ date, err: e.message }),
    );
    return () => void (live = false);
  }, [clinic.id, date, version]);

  if (!got || got.date !== date) return <HomeLoading />;
  if (!got.home)
    return (
      <Panel className="p-6 text-center">
        <Empty title="This day couldn't be loaded" hint={got.err} />
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => (setGot(null), setVersion((v) => v + 1))}>
          Try again
        </Button>
      </Panel>
    );
  const { home } = got;
  const desk = user.role !== "dentist";
  return (
    <div className="flex flex-col gap-4">
      {said}
      <AiBriefing home={{ ...home, followUps: [] }} text={briefing(home)} user={user} clinicId={clinic.id} onTask={() => undefined} />
      <Kpis home={{ ...home, followUps: [] }} base={base} collected={home.collected} trends={home.trends} />
      <div className={`grid items-start gap-4 ${desk ? "lg:grid-cols-[1.2fr_1fr]" : ""}`}>
        <NextAppointments appts={home.next} base={base} isToday={home.isToday} />
        {desk && <FollowUps clinicId={clinic.id} base={base} say={say} limit={6} />}
      </div>
      <p className="text-right text-[14px] text-ink-3">Figures come from what&apos;s recorded in FMD Clinic. They&apos;re operational, not audited.</p>
    </div>
  );
}
