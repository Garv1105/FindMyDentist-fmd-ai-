"use client";

import { ShieldCheck, Sparkles } from "lucide-react";
import { Empty, Panel } from "@/components/app/kit";
import { ErrorLine, h3, sub, useLoad } from "@/components/clinic/patients/live/ui";
import { insights } from "@/lib/api/insights";
import { TaskCard } from "../home/AiBriefing";
import { todayIst, useClinic } from "../Shell";
import { AskPanel } from "./AskPanel";

/**
 * AI manager on the FastAPI backend: what to do next, worked out from today's records, and questions answered from the
 * reports' figures. It sends nothing and changes nothing. Scheduled jobs, message drafts and their history stay in the
 * demo until the backend can run them.
 */
export function LiveAi() {
  const { clinic } = useClinic();
  const home = useLoad(() => insights.home(clinic.id, todayIst()));
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-start gap-2 rounded-2xl border border-line px-4 py-3 text-[15px] text-ink-2">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[var(--tone-ok)]" strokeWidth={1.75} aria-hidden />
        FMD Manager reads your clinic&apos;s records and points to what needs doing. It doesn&apos;t send messages, change records or give clinical advice.
      </p>
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className={h3}>
          To do next <span className={sub}>from today&apos;s records</span>
        </h2>
        {home.err ? (
          <div className="mt-3">
            <ErrorLine>{home.err}</ErrorLine>
          </div>
        ) : !home.data ? (
          <div className="mt-3 h-[140px] rounded-2xl bg-[var(--surface-glass)] motion-safe:animate-pulse" aria-busy aria-label="Loading" />
        ) : home.data.tasks.length === 0 ? (
          <div className="mt-2">
            <Empty title="Nothing waiting" hint="Requests to answer, visits to bill and calls to make show here." />
          </div>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {home.data.tasks.map((t) => (
              <TaskCard key={t.id} task={t} clinicId={clinic.id} onChange={() => undefined} />
            ))}
          </div>
        )}
      </Panel>
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className={h3}>
          <span className="inline-flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden /> Ask FMD Manager
          </span>
          <span className={sub}>the same figures as your reports</span>
        </h2>
        <AskPanel />
      </Panel>
    </div>
  );
}
