import { ChevronRight } from "lucide-react";
import Link from "@/components/Link";
import type { ClinicHome } from "@/sample/clinic";
import { Spark, type Point } from "./Spark";

export type Trends = { total: Point[]; unconfirmed: Point[]; collected: Point[] };
/** holds the charts' place until they load, so nothing jumps */
const Room = () => <span aria-hidden className="mt-3 block h-[56px]" />;

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Kpi({ href, label, value, sub, children }: { href: string | null; label: string; value: string | number; sub: string; children?: React.ReactNode }) {
  const body = (
    <>
      <span className="flex items-center justify-between text-[13.5px] text-ink-3">
        {label}
        {href && <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />}
      </span>
      <span className="mt-1 block text-[length:calc(28px*var(--hs))] font-light tracking-[-0.03em] text-ink sm:text-[length:calc(32px*var(--hs))]">{value}</span>
      <span className="mt-0.5 block text-[13.5px] text-ink-2">{sub}</span>
      {children}
    </>
  );
  return href ? (
    <Link href={href} className="app-panel group block p-4 transition-colors sm:p-5">
      {body}
    </Link>
  ) : (
    <div className="app-panel block p-4 sm:p-5">{body}</div>
  );
}

/** The four numbers under the briefing; each opens the page that explains it. */
export function Kpis({ home, base, collected, trends }: { trends: Trends | null; home: ClinicHome; base: string; collected: { totalInr: number; count: number } }) {
  const { counts: c, attention: a } = home;
  const day = home.isToday ? "today" : "this day";
  const bar = (n: number, color: string) => (n ? <i className="block h-full" style={{ width: `${(n / c.total) * 100}%`, background: color }} /> : null);
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Kpi
        href={`${base}/calendar`}
        label={`Appointments ${day}`}
        value={c.total}
        sub={c.total ? `${c.checkedIn} checked in · ${c.completed} done · ${c.noShow} no-show` : "None booked"}
      >
        {c.total > 0 && (
          <span className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-[var(--surface-glass)]" aria-hidden>
            {bar(c.completed, "var(--tone-ok)")}
            {bar(c.checkedIn, "var(--accent)")}
            {bar(c.noShow, "var(--tone-bad)")}
          </span>
        )}
        {trends ? <Spark points={trends.total} date={home.date} title="Last 7 days" /> : <Room />}
      </Kpi>
      <Kpi
        href={`${base}/calendar?filter=unconfirmed`}
        label="Pending confirmations"
        value={c.unconfirmed + c.unconfirmedNextDay}
        sub={`${c.unconfirmed} ${day} · ${c.unconfirmedNextDay} ${home.isToday ? "tomorrow" : "the next day"}`}
      >
        {trends ? <Spark points={trends.unconfirmed} date={home.date} title="Next 7 days" /> : <Room />}
      </Kpi>
      <Kpi href={`${base}/billing`} label={`Collected ${day}`} value={inr(collected.totalInr)} sub={collected.count ? `${plural(collected.count, "bill")}, all paid in full` : "No bills yet"}>
        {trends ? <Spark points={trends.collected} date={home.date} title="Last 7 days" format={inr} /> : <Room />}
      </Kpi>
      <Kpi
        href={`${base}/patients`}
        label="Needs attention"
        value={a.unsignedNotes + a.overdueFollowUps}
        sub={`${plural(a.unsignedNotes, "unsigned note")} · ${plural(a.overdueFollowUps, "overdue follow-up")}`}
      >
        {/* no daily record of these is kept, so this shows what they're made of instead of a trend */}
        <span className="mt-3 block" aria-hidden>
          <span className="flex h-8 items-center gap-0.5">
            {a.unsignedNotes > 0 && <i className="block h-2 rounded-full bg-[var(--accent)]" style={{ flex: a.unsignedNotes }} />}
            {a.overdueFollowUps > 0 && <i className="block h-2 rounded-full bg-[var(--tone-warn)]" style={{ flex: a.overdueFollowUps }} />}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-ink-3">
            <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-[var(--accent)]" />Notes</span>
            <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-[var(--tone-warn)]" />Follow-ups</span>
          </span>
        </span>
      </Kpi>
    </div>
  );
}
