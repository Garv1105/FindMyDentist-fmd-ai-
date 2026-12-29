"use client";

import { Download, Lock } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Empty, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { CHAIRS, type Appointment } from "@/sample/clinic";
import { MODES } from "@/sample/clinic-billing";
import { CATEGORIES, collectionSheet, dailyOps, drillDown, getAlerts, previousPeriod, pulse, recordCashCount, signOffSheet, type Alert, type Filters } from "@/sample/reports";
import { noShows, utilisation } from "@/sample/reports-schedule";
import { newBySource, patientBase } from "@/sample/reports-patients";
import { acceptanceReport, pendingReport, recallReport } from "@/sample/reports-treatment";
import { gstRegister, procedureMix, revenueSummary } from "@/sample/reports-money";
import { CashDay } from "@/components/clinic/billing/live/Desk";
import { insights } from "@/lib/api/insights";
import { clinics } from "@/lib/fmd";
import { DEMO_MODE } from "@/toggle";
import { todayIst, useClinic } from "../Shell";
import { GstRegister, ProcedureMix, RevenueSummary, type GstData, type MixData, type RevenueData } from "./MoneyReports";
import { downloadCsv, fmt, inr, mask, MetricTile } from "./parts";
import { NewBySource, PatientBase, type BaseData, type SourceData } from "./PatientReports";
import { NoShows, Utilisation, type NoShowData, type UtilData } from "./ScheduleReports";
import { Acceptance, Pending, Recall, type AcceptData, type PendingData, type RecallData } from "./TreatmentReports";

type ReportId = "pulse" | "ops" | "collection" | "util" | "noshow" | "base" | "source" | "recall" | "accept" | "pending" | "mix" | "revenue" | "gst";
const NAV: { group: string; items: [id: string, label: string, stage?: number][] }[] = [
  { group: "Every day", items: [["pulse", "Clinic Pulse"], ["ops", "Daily operations"], ["collection", "Daily collection"]] },
  { group: "Schedule", items: [["util", "Utilisation"], ["noshow", "No-shows"]] },
  { group: "Patients", items: [["base", "Patient base"], ["source", "New by source"], ["recall", "Recall"]] },
  { group: "Treatment", items: [["accept", "Case acceptance"], ["pending", "Pending treatment"]] },
  { group: "Money", items: [["mix", "Procedure mix"], ["revenue", "Revenue summary"], ["gst", "GST register"]] },
];
const TITLES: Record<ReportId, string> = {
  pulse: "Clinic Pulse",
  ops: "Daily operations",
  collection: "Daily collection",
  util: "Chair & dentist utilisation",
  noshow: "No-shows & cancellations",
  base: "Patient base",
  source: "New patients by source",
  recall: "Recall & follow-up",
  accept: "Case acceptance",
  pending: "Pending treatment",
  mix: "Procedure mix & revenue",
  revenue: "Revenue summary",
  gst: "GST & invoice register",
};
/**
 * Spec access table: front desk sees the daily sheets, the appointment reports, recall and pending treatment, with
 * every ₹ figure left out; revenue analysis, case acceptance and the GST register stay with the owner.
 */
const ALLOWED: Record<string, ReportId[]> = {
  clinic_owner: ["pulse", "ops", "collection", "util", "noshow", "base", "source", "recall", "accept", "pending", "mix", "revenue", "gst"],
  clinic_front_desk: ["ops", "collection", "util", "noshow", "base", "recall", "pending"],
};
/** Which filters apply to which report (pending treatment is a snapshot of the last 12 months, not a period). */
const RANGED: ReportId[] = ["pulse", "util", "noshow", "base", "source", "recall", "accept", "mix", "revenue", "gst"];
const BY_DENTIST: ReportId[] = ["pulse", "util", "noshow", "accept", "pending", "mix"];
const BY_CATEGORY: ReportId[] = ["pulse", "util", "accept", "pending", "mix"];

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const nextDay = (date: string) => addDays(date, 1);
const RANGES = [
  ["this-month", "This month"],
  ["last-7", "Last 7 days"],
  ["last-month", "Last month"],
  ["last-6m", "Last 6 months"],
] as const;
function rangeOf(key: string, today: string) {
  if (key === "last-7") return { from: addDays(today, -6), to: today };
  if (key === "last-6m") {
    const [y, m] = today.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 6, 1)).toISOString().slice(0, 10);
    return { from: first, to: today };
  }
  if (key === "last-month") {
    const first = `${today.slice(0, 8)}01`;
    const end = addDays(first, -1);
    return { from: `${end.slice(0, 8)}01`, to: end };
  }
  return { from: `${today.slice(0, 8)}01`, to: today };
}
const short = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const selectCls = "h-10 rounded-full border border-line bg-[var(--surface-glass)] px-3.5 text-[14px] text-ink outline-none [color-scheme:dark] hover:border-line-strong";
const TONE: Record<Alert["tone"], string> = { ok: "bg-[var(--tone-ok)]", warn: "bg-[var(--tone-warn)]", bad: "bg-[var(--tone-bad)]" };
const STATUS_TAG: Partial<Record<Appointment["status"], [Tone, string]>> = { no_show: ["bad", "No-show"], completed: ["ok", "Attended"], cancelled: ["warn", "Cancelled"] };
const cancelTag = (a: Appointment): [Tone, string] | undefined =>
  a.status === "cancelled" && a.missed?.cancel ? ["warn", a.missed.cancel.noticeHours < 24 ? `Cancelled ${a.missed.cancel.noticeHours} h before` : "Cancelled"] : STATUS_TAG[a.status];

type PulseData = Awaited<ReturnType<typeof pulse>>;

/* ---------------- Clinic Pulse ---------------- */

function Pulse({ data, alerts, onOpen }: { data: PulseData; alerts: Alert[]; onOpen: (id: string, label: string) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {data.tiles.map((t) => (
          <MetricTile key={t.id} t={t} onOpen={onOpen} note={t.id === "caseAcceptance" ? `by value ${fmt(t.byValue ?? null, "pct")}` : undefined} />
        ))}
      </div>
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-[length:calc(16px*var(--ts))] font-medium text-ink">
          Alerts <span className="text-[13px] font-normal text-ink-3">Default thresholds until your first 90 days set a baseline</span>
        </h2>
        {alerts.length === 0 && <Empty title="Nothing to look at" hint="A jump in no-shows, cash that doesn't match, or treatment that has stalled shows here." />}
        <ul>
          {alerts.map((a) => (
            <li key={`${a.id}-${a.detail}`} className="flex items-start gap-3 border-t border-line py-3 first:border-0">
              <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${TONE[a.tone]}`} aria-hidden />
              <span>
                <span className="block text-[length:calc(15px*var(--ts))] font-medium text-ink">{a.title}</span>
                <span className="block text-[13.5px] text-ink-3">{a.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/* ---------------- Daily Operations ---------------- */

type Ops = Awaited<ReturnType<typeof dailyOps>>;
function DailyOps({ ops, onSay, onGo }: { ops: Ops; onSay: (t: string) => void; /** live: open the screen where it's done */ onGo: (slug: string) => void }) {
  const cells: [string, number, string?][] = [
    ["scheduled", ops.scheduled],
    ["completed", ops.completed],
    ["no-show", ops.noShow, ops.noShow ? "var(--tone-bad)" : undefined],
    ["cancelled", ops.cancelled],
    ["walk-ins", ops.walkIns],
    ["booked via FMD Main", ops.viaFmd],
  ];
  const items: [title: string, list: string[], demo: string, live: string, slug: string][] = [
    ["Tomorrow, not yet confirmed", ops.unconfirmedTomorrow, "Send reminders", "Open calendar", `calendar?date=${nextDay(ops.date)}`],
    ["Completed but not billed", ops.notBilled, "Raise bill", "Open billing", "billing"],
    [DEMO_MODE ? "Unsigned clinical notes" : "Visits not finished", ops.unsignedNotes ? [`${ops.unsignedNotes} ${DEMO_MODE ? "note" : "visit"}${ops.unsignedNotes === 1 ? "" : "s"} to ${DEMO_MODE ? "sign" : "finish"}`] : [], "Open notes", "Open calendar", `calendar?date=${ops.date}`],
    ["Treatment pending, no next visit", ops.pendingNoNext, "Create recall task", "Open calendar", "calendar"],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        {cells.map(([label, n, color]) => (
          <Panel key={label} className="p-3.5">
            <span className="block text-[length:calc(26px*var(--hs))] font-light leading-tight" style={{ color: color ?? "var(--text-primary)" }}>
              {n}
            </span>
            <span className="text-[13.5px] text-ink-3">{label}</span>
          </Panel>
        ))}
      </div>
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-[length:calc(16px*var(--ts))] font-medium text-ink">
          Open items <span className="text-[13px] font-normal text-ink-3">things to clear before closing</span>
        </h2>
        <ul>
          {items.map(([title, list, demo, live, slug]) => (
            <li key={title} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0">
              <span className="min-w-0">
                <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                  {title} <span className="text-ink-3">· {list.length || "none"}</span>
                </span>
                {list.length > 0 && <span className="block text-[13.5px] text-ink-3">{list.join(", ")}</span>}
              </span>
              {list.length > 0 && (
                <Button size="sm" variant="secondary" onClick={() => !DEMO_MODE ? onGo(slug) : onSay(`${demo}: queued for FMD Manager to prepare (demo, needs approval before anything is sent).`)}>
                  {DEMO_MODE ? demo : live}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/* ---------------- Daily Collection Sheet ---------------- */

type SheetData = Awaited<ReturnType<typeof collectionSheet>>;
function Collection({ sheet, isOwner, onCount, onSignOff }: { sheet: SheetData; isOwner: boolean; onCount: () => void; onSignOff: () => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className="mb-2 text-[length:calc(16px*var(--ts))] font-medium text-ink">By payment method</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-[14.5px]">
            <thead>
              <tr className="border-b border-line text-[13px] text-ink-3">
                <th className="py-2 pr-3 font-medium">Method</th>
                <th className="py-2 pr-3 font-medium">Bills</th>
                <th className="py-2 pr-3 font-medium">Amount</th>
                <th className="py-2 font-medium">Received by</th>
              </tr>
            </thead>
            <tbody>
              {MODES.map((m) => (
                <tr key={m} className="border-b border-line text-ink">
                  <td className="py-2.5 pr-3">{m}</td>
                  <td className="py-2.5 pr-3">{sheet.byMode[m].count}</td>
                  <td className="py-2.5 pr-3">{inr(sheet.byMode[m].totalInr)}</td>
                  <td className="py-2.5 text-ink-2">
                    {Object.entries(sheet.byMode[m].receivers)
                      .map(([who, n]) => `${who.split(" ")[0]} ${n}`)
                      .join(" · ") || "—"}
                  </td>
                </tr>
              ))}
              <tr className="font-semibold text-ink">
                <td className="py-2.5 pr-3">Total</td>
                <td className="py-2.5 pr-3">{sheet.count}</td>
                <td className="py-2.5 pr-3">{inr(sheet.totalInr)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
        {sheet.cash ? (
          <p
            className={`mt-3 rounded-2xl border p-3.5 text-[14.5px] ${sheet.cash.varianceInr ? "border-[color-mix(in_srgb,var(--tone-bad)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-bad)_6%,transparent)]" : "border-line"}`}
          >
            <b className={`font-semibold ${sheet.cash.varianceInr ? "text-[var(--tone-bad)]" : "text-[var(--tone-ok)]"}`}>
              {sheet.cash.varianceInr ? `Cash variance ${sheet.cash.varianceInr < 0 ? "−" : "+"}${inr(Math.abs(sheet.cash.varianceInr))}.` : "Cash matches."}
            </b>{" "}
            Counted {inr(sheet.cash.countedInr)}, recorded {inr(sheet.cash.recordedInr)}
            {sheet.cash.note ? `. Note (${sheet.cash.by.split(" ")[0]}): "${sheet.cash.note}"` : "."}
          </p>
        ) : (
          !sheet.locked && (
            <Button className="mt-3" size="sm" variant="secondary" onClick={onCount}>
              Count the cash at close
            </Button>
          )
        )}
      </Panel>
      <Panel as="section" className="p-4 sm:p-5">
        <h2 className="mb-1 text-[length:calc(16px*var(--ts))] font-medium text-ink">Discounts today</h2>
        {sheet.discounts.length === 0 ? (
          <p className="py-2 text-[14px] text-ink-3">No discounts today</p>
        ) : (
          <ul>
            {sheet.discounts.map((d) => (
              <li key={d.billId} className="flex items-center justify-between gap-3 border-t border-line py-2.5 text-[14.5px] first:border-0">
                <span>
                  <span className="block text-ink">
                    {inr(d.amountInr)} · {d.patientName}
                  </span>
                  <span className="block text-[13px] text-ink-3">
                    {d.reason} · approved by {d.approvedBy}
                  </span>
                </span>
                <Tag tone="muted">Discount</Tag>
              </li>
            ))}
          </ul>
        )}
        <h2 className="mb-1 mt-4 text-[length:calc(16px*var(--ts))] font-medium text-ink">Completed, not billed</h2>
        <p className="text-[14px] text-ink-3">{sheet.notBilled.length ? sheet.notBilled.join(", ") : "Every completed visit has a bill"}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {sheet.locked ? (
            <p className="inline-flex items-center gap-2 text-[14.5px] text-ink">
              <Lock className="size-4" strokeWidth={1.75} />
              Signed off by {sheet.locked.by} at {sheet.locked.at}. Locked.
            </p>
          ) : (
            <>
              <Button size="sm" disabled={!isOwner} onClick={onSignOff}>
                Sign off and lock
              </Button>
              <span className="text-[13px] text-ink-3">{isOwner ? "A locked sheet can't be changed." : "Only the owner can sign off."}</span>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}

function CashSheet({ recorded, onClose, onSave }: { recorded: number; onClose: () => void; onSave: (counted: number, note: string) => Promise<void> }) {
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const diff = counted === "" ? null : Number(counted) - recorded;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await onSave(Number(counted), note);
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <Sheet title="Count the cash at close" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <p className="text-[length:calc(15px*var(--ts))] text-ink-2">Cash recorded today: {inr(recorded)}</p>
        <Field label="Cash counted (₹)">
          <input className={fieldCls} type="number" inputMode="numeric" min={0} step={1} value={counted} onChange={(e) => setCounted(e.target.value)} />
        </Field>
        {diff !== null && diff !== 0 && (
          <Field label={`Why is it ${diff < 0 ? "short" : "over"} by ${inr(Math.abs(diff))}?`}>
            <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        {error && (
          <p role="alert" className="text-[14px] text-[var(--tone-bad)]">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={counted === ""}>
            Save count
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/* ---------------- page ---------------- */

export function Reports() {
  const { clinic, branchId, date, user } = useClinic();
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const allowed = ALLOWED[user.role] ?? [];
  const asked = params.get("report") as ReportId | null;
  const report: ReportId | null = asked && allowed.includes(asked) ? asked : (allowed[0] ?? null);
  const range = RANGES.some(([k]) => k === params.get("range")) ? params.get("range")! : "this-month";
  // live: the clinic's own dentists, filtered by their id
  const [team, setTeam] = useState<[id: string, name: string][]>([]);
  useEffect(() => {
    if (DEMO_MODE || user.role !== "clinic_owner") return;
    clinics.members(clinic.id).then((all) => setTeam(all.filter((m) => m.status === "active" && m.role !== "receptionist").map((m) => [m.user.id, m.user.full_name])), () => undefined);
  }, [clinic.id, user.role]);
  const dentists = DEMO_MODE ? [...new Set(Object.values(CHAIRS).flat().map((c) => c.dentist))].map((d) => [d, d]) : team;
  const dentist = dentists.some(([id]) => id === params.get("dentist")) ? params.get("dentist")! : "";
  const category = CATEGORIES.includes(params.get("category") ?? "") ? params.get("category")! : "";
  const pending = useRef<string | null>(null);
  const setParam = useCallback(
    (key: string, value: string) => {
      // start from the change still on its way, so two quick changes don't undo each other
      const p = new URLSearchParams(pending.current ?? window.location.search);
      if (value) p.set(key, value);
      else p.delete(key);
      pending.current = p.toString();
      router.replace(`${path}?${p}`, { scroll: false });
    },
    [path, router],
  );
  useEffect(() => {
    pending.current = null; // the URL has caught up
  }, [params]);

  const [today] = useState(todayIst);
  const [asOf] = useState(() => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 16));
  const period = rangeOf(range, today);
  // only the filters that apply to this report, so the data and the export never claim a filter that wasn't used
  const filters: Filters = {
    ...period,
    branchId,
    dentist: report && BY_DENTIST.includes(report) && dentist ? dentist : undefined,
    category: report && BY_CATEGORY.includes(report) && category ? category : undefined,
  };
  const money = user.role === "clinic_owner";
  const key = JSON.stringify({ report, filters, date, money });

  const [state, setState] = useState<
    | {
        key: string;
        pulse?: PulseData;
        alerts?: Alert[];
        ops?: Ops;
        sheet?: SheetData;
        /** live: the desk's own end-of-day sheet, which loads itself */
        cash?: true;
        util?: UtilData;
        noshow?: NoShowData;
        base?: BaseData;
        source?: SourceData;
        recall?: RecallData;
        accept?: AcceptData;
        pending?: PendingData;
        mix?: MixData;
        revenue?: RevenueData;
        gst?: GstData;
      }
    | { key: string; failed: true }
    | null
  >(null);
  const [version, setVersion] = useState(0);
  const [drill, setDrill] = useState<{ label: string; rows: Appointment[] } | null>(null);
  const [counting, setCounting] = useState(false);
  const [identifiers, setIdentifiers] = useState(false);
  const [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((t: string) => {
    clearTimeout(timer.current);
    setToast(t);
    timer.current = setTimeout(() => setToast(""), 4000);
  }, []);

  useEffect(() => {
    if (!report) return;
    let live = true;
    const { filters: f, money: m } = JSON.parse(key) as { filters: Filters; money: boolean };
    if (!DEMO_MODE) {
      const q = { start: f.from, end: f.to, dentist_id: f.dentist, category: f.category };
      const job =
        report === "collection"
          ? Promise.resolve({ key, cash: true as const })
          : report === "ops"
            ? insights.day<Ops>(clinic.id, date).then((ops) => ({ key, ops }))
            : // each report's data sits under its own name, and Pulse brings its alerts with it
              insights.report<PulseData & { alerts?: Alert[] }>(clinic.id, report, q).then((r) => ({ key, [report]: r, ...(r.alerts ? { alerts: r.alerts } : {}) }));
      job.then(
        (s) => live && setState(s),
        () => live && setState({ key, failed: true }),
      );
      return () => {
        live = false;
      };
    }
    const jobs: Record<ReportId, () => Promise<NonNullable<typeof state>>> = {
      pulse: () => Promise.all([pulse(clinic.id, f), getAlerts(clinic.id, { branchId: f.branchId })]).then(([p, a]) => ({ key, pulse: p, alerts: a })),
      ops: () => dailyOps(clinic.id, { date, branchId: f.branchId }).then((o) => ({ key, ops: o })),
      collection: () => collectionSheet(clinic.id, { date, branchId: f.branchId }).then((s) => ({ key, sheet: s })),
      util: () => utilisation(clinic.id, f, { money: m }).then((u) => ({ key, util: u })),
      noshow: () => noShows(clinic.id, f, { money: m }).then((n) => ({ key, noshow: n })),
      base: () => patientBase(clinic.id, f).then((b) => ({ key, base: b })),
      source: () => newBySource(clinic.id, f).then((s) => ({ key, source: s })),
      recall: () => recallReport(clinic.id, f).then((r) => ({ key, recall: r })),
      accept: () => acceptanceReport(clinic.id, f).then((a) => ({ key, accept: a })),
      pending: () => pendingReport(clinic.id, f, { money: m }).then((p) => ({ key, pending: p })),
      mix: () => procedureMix(clinic.id, f).then((x) => ({ key, mix: x })),
      revenue: () => revenueSummary(clinic.id, f).then((r) => ({ key, revenue: r })),
      gst: () => gstRegister(clinic.id, f).then((g) => ({ key, gst: g })),
    };
    jobs[report]().then(
      (s) => live && setState(s),
      () => live && setState({ key, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [clinic.id, report, key, date, version]);

  if (!report) return <Panel className="p-6"><Empty title="Reports aren't available for your role" /></Panel>;
  const ready = state && state.key === key ? state : null;

  const ranged = RANGED.includes(report);
  const exportCsv = () => {
    if (!ready || "failed" in ready) return;
    const header = [
      `FMD Clinic report: ${TITLES[report]}`,
      ranged ? `Range: ${period.from} to ${period.to}` : `Date: ${date}`,
      `${DEMO_MODE ? `Filters: branch ${branchId}` : clinic.name}${filters.dentist ? `, ${dentists.find(([id]) => id === filters.dentist)?.[1]}` : ""}${filters.category ? `, ${filters.category}` : ""}`,
      `Exported ${new Date().toISOString()} by ${user.name}${identifiers ? " (identifiers included)" : " (names masked)"}`,
    ];
    type Row = (string | number)[];
    const tileRows = (tiles: { def: { label: string; unit: Parameters<typeof fmt>[1]; formula: string }; value: number | null; previous: number | null; lastYear: number | null }[]): Row[] => [
      ["Metric", "Value", "Previous period", "Last year", "Formula"],
      ...tiles.map((t) => [t.def.label, fmt(t.value, t.def.unit), fmt(t.previous, t.def.unit), fmt(t.lastYear, t.def.unit), t.def.formula]),
    ];
    const name = (n: string) => mask(n, identifiers);
    const rows: Row[] =
      ready.pulse
        ? tileRows(ready.pulse.tiles)
        : ready.ops
          ? [["Figure", "Value"], ["Scheduled", ready.ops.scheduled], ["Completed", ready.ops.completed], ["No-show", ready.ops.noShow], ["Cancelled", ready.ops.cancelled], ["Walk-ins", ready.ops.walkIns], ["Via FMD Main", ready.ops.viaFmd], ["Unconfirmed tomorrow", ready.ops.unconfirmedTomorrow.map(name).join("; ")]]
          : ready.sheet
            ? [["Method", "Bills", "Amount (₹)"], ...MODES.map((m) => [m, ready.sheet!.byMode[m].count, ready.sheet!.byMode[m].totalInr]), ["Total", ready.sheet.count, ready.sheet.totalInr]]
            : ready.util
              ? [...tileRows(ready.util.tiles), [], ["Chair", "Person", "Used %", ...(money ? ["₹ per chair-hour"] : []), "Next free (days)"], ...ready.util.chairs.map((c) => [`${c.chair} (${c.branchId})`, c.dentist, c.util ?? "", ...(money ? [c.inrPerHour ?? ""] : []), c.nextFree ?? ""])]
              : ready.noshow
                ? [...tileRows(ready.noshow.tiles), [], ["Reason", "Missed visits"], ...ready.noshow.reasons.map((r) => [r.reason, r.count]), [], ["Split", "Group", "No-show %", "No-shows", "Visits"], ...Object.entries(ready.noshow.cuts).flatMap(([c, rs]) => rs.map((r) => [c, r.label, r.value ?? "", r.numerator, r.denominator])), [], ["Missed twice or more", "No-shows", "Late cancels", "Last"], ...ready.noshow.repeat.map((p) => [name(p.name), p.noShows, p.lateCancels, p.last])]
                : ready.base
                  ? [...tileRows(ready.base.tiles), [], ["Month", "New", "Returning", "Reactivated"], ...ready.base.months.map((m) => [m.month, m.new, m.returning, m.reactivated]), [], ["Lapsed patient", "Last visit"], ...ready.base.lapsed.map((p) => [name(p.name), p.last])]
                  : ready.source
                    ? [["Source", "New patients", "First-visit revenue (₹)", "6-month revenue (₹)", "Under 6 months so far"], ...ready.source.rows.map((r) => [r.source, r.count, r.firstVisitInr, r.sixMonthInr, r.partial]), ["Total", ready.source.total.count, ready.source.total.firstVisitInr, ready.source.total.sixMonthInr, ready.source.total.partial]]
                    : ready.recall
                      ? [...tileRows(ready.recall.tiles), [], ["Status", "Patient", "Due", "Days overdue", "Channel", "Attempts"], ...Object.entries(ready.recall.tabs).flatMap(([s, t]) => t.rows.map((r) => [s, name(r.name), r.due, r.daysOverdue ?? "", r.channel ?? "", r.attempts]))]
                      : ready.accept
                        ? [...tileRows(ready.accept.tiles), [], ["Split", "Group", "Presented", "Accepted", "Acceptance %", "By value %"], ...Object.entries(ready.accept.cuts).flatMap(([c, rs]) => rs.map((r) => [c, r.label, r.presented, r.accepted, r.value ?? "", r.byValue ?? ""])), [], ["Decline reason", "Count"], ...ready.accept.declineReasons.map((r) => [r.reason, r.count])]
                        : ready.pending
                          ? [["Group", "Patient", "Procedure", "Dentist", "Presented", "Age (days)", ...(money ? ["Estimate (₹)"] : [])], ...ready.pending.groups.flatMap((g) => g.rows.map((r) => [g.label, name(r.name), r.procedure, r.dentist, r.presented, r.ageDays, ...(money && "estimateInr" in r ? [r.estimateInr ?? ""] : [])]))]
                          : ready.mix
                            ? [["Category / procedure", "Count", "List fees (₹)", "Net (₹)", "Realised %"], ...ready.mix.categories.map((c) => [c.label, c.count, c.listInr, c.netInr, c.realised ?? ""]), [], ...ready.mix.top.map((p) => [p.label, p.count, p.listInr, p.netInr, p.realised ?? ""])]
                            : ready.revenue
                              ? [...tileRows(ready.revenue.tiles), [], ["Month", "Gross (₹)", "Discounts (₹)", "Net (₹)"], ...ready.revenue.bridge.map((m) => [m.label, m.grossInr, m.discountInr, m.netInr]), [], ["Discount reason", "Bills", "Amount (₹)"], ...ready.revenue.discounts.byReason.map((r) => [r.label, r.count, r.amountInr])]
                              : ready.gst
                                ? [["Invoice", "Date", "Patient", "Taxable (₹)", "GST rate", "GST (₹)", "Exempt (₹)", "Total (₹)", "Credit note"], ...ready.gst.rows.map((r) => [r.invoice, r.date, name(r.patientName), r.taxableInr, r.rates.join("/"), r.gstInr, r.exemptInr, r.totalInr, r.creditNote ? `void: ${r.creditNote.reason}` : ""])]
                                : [];
    downloadCsv(`fmd-${report}-${ranged ? `${period.from}_${period.to}` : date}.csv`, header, rows);
    say(DEMO_MODE ? "Report exported. The export is recorded with your name and time (demo)." : "Report exported.");
  };
  const openDrill = async (id: string, label: string, extra?: Partial<Filters>, keep?: (a: Appointment) => boolean) => {
    const f = { ...filters, ...extra };
    const rows = await (DEMO_MODE ? drillDown(clinic.id, id, f) : insights.rows(clinic.id, id, { start: f.from, end: f.to, dentist_id: f.dentist, category: f.category, chair_id: f.chair })).catch(() => null);
    if (!rows) return say("The list couldn't be loaded. Try again.");
    setDrill({ label, rows: keep ? rows.filter(keep) : rows });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <Panel as="div" className="self-start p-2 lg:sticky lg:top-5">
        <nav aria-label="Reports" className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-col lg:overflow-visible">
          {NAV.map((g) => (
            <div key={g.group} className="contents lg:block">
              <p className="hidden px-2.5 pb-1 pt-3 text-[12.5px] font-medium uppercase tracking-[0.12em] text-ink-3 first:pt-1 lg:block">{g.group}</p>
              {g.items.map(([id, label, stage]) => {
                const on = report === id;
                const usable = !stage && allowed.includes(id as ReportId);
                return usable ? (
                  <button
                    key={id}
                    type="button"
                    aria-current={on ? "page" : undefined}
                    onClick={() => setParam("report", id)}
                    className={`flex shrink-0 items-center justify-between rounded-xl px-2.5 py-2 text-left text-[14px] lg:w-full ${on ? "bg-[var(--accent-soft)] text-ink" : "text-ink-2 hover:text-ink"}`}
                  >
                    {label}
                  </button>
                ) : (
                  <span key={id} className="hidden items-center justify-between rounded-xl px-2.5 py-2 text-[14px] text-ink-3 lg:flex">
                    {label} {stage && <span className="text-[12.5px]">stage {stage}</span>}
                  </span>
                );
              })}
            </div>
          ))}
        </nav>
      </Panel>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {ranged || report === "pending" ? (
            <>
              {ranged ? (
                <>
                  <label className="sr-only" htmlFor="rep-range">
                    Period
                  </label>
                  <select id="rep-range" className={selectCls} value={range} onChange={(e) => setParam("range", e.target.value)}>
                    {RANGES.map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <p className="text-[14.5px] text-ink-2">Plans presented in the last 12 months, as of today</p>
              )}
              {BY_DENTIST.includes(report) && (
                <>
                  <label className="sr-only" htmlFor="rep-dentist">
                    Dentist
                  </label>
                  <select id="rep-dentist" className={selectCls} value={dentist} onChange={(e) => setParam("dentist", e.target.value)}>
                    <option value="">All dentists</option>
                    {dentists.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {BY_CATEGORY.includes(report) && (
                <>
                  <label className="sr-only" htmlFor="rep-category">
                    Procedure group
                  </label>
                  <select id="rep-category" className={selectCls} value={category} onChange={(e) => setParam("category", e.target.value)}>
                    <option value="">All procedures</option>
                    {CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </>
              )}
            </>
          ) : (
            <p className="text-[14.5px] text-ink-2">For {new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })} · change the day with the date picker above</p>
          )}
          <span className="ml-auto text-[13px] text-ink-3">
            Data as of {asOf}
            {ranged && ` · ${short(period.from)}–${short(period.to)} vs ${short(previousPeriod(period).from)}–${short(previousPeriod(period).to)}`}
          </span>
          {user.role === "clinic_owner" && (
            <label className="inline-flex items-center gap-2 text-[13.5px] text-ink-2">
              <input type="checkbox" checked={identifiers} onChange={(e) => setIdentifiers(e.target.checked)} className="size-4 accent-[var(--accent)]" />
              Include identifiers
            </label>
          )}
          {(DEMO_MODE || report !== "collection") && (
            <Button size="sm" variant="secondary" onClick={exportCsv} disabled={!ready || "failed" in ready}>
              <Download className="size-4" strokeWidth={1.75} />
              Export
            </Button>
          )}
        </div>

        {toast && (
          <p role="status" className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-ok)_8%,transparent)] px-4 py-3 text-[14.5px] text-ink">
            {toast}
          </p>
        )}

        {!ready ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy aria-label="Loading">
            {Array.from({ length: 8 }, (_, i) => (
              <Panel key={i} className="h-[150px] motion-safe:animate-pulse" />
            ))}
          </div>
        ) : "failed" in ready ? (
          <Panel className="p-6">
            <Empty title="This report couldn't be loaded" hint="Try again, or pick another period." />
            <div className="mt-3 text-center">
              <Button size="sm" variant="secondary" onClick={() => setVersion((v) => v + 1)}>
                Try again
              </Button>
            </div>
          </Panel>
        ) : ready.pulse ? (
          <Pulse data={ready.pulse} alerts={ready.alerts ?? []} onOpen={openDrill} />
        ) : ready.util ? (
          <Utilisation data={ready.util} money={money} onOpen={openDrill} calendarHref={`/clinic/${clinic.id}/calendar?filter=free&branch=${branchId}`} />
        ) : ready.noshow ? (
          <NoShows data={ready.noshow} onOpen={openDrill} onSay={say} />
        ) : ready.base ? (
          <PatientBase data={ready.base} onOpen={openDrill} onSay={say} />
        ) : ready.source ? (
          <NewBySource data={ready.source} onOpen={openDrill} onSay={say} />
        ) : ready.recall ? (
          <Recall data={ready.recall} onOpen={openDrill} onSay={say} />
        ) : ready.accept ? (
          <Acceptance data={ready.accept} onOpen={openDrill} />
        ) : ready.pending ? (
          <Pending data={ready.pending} money={money} onOpen={openDrill} onSay={say} />
        ) : ready.mix ? (
          <ProcedureMix data={ready.mix} onOpen={openDrill} />
        ) : ready.revenue ? (
          <RevenueSummary data={ready.revenue} onOpen={openDrill} />
        ) : ready.gst ? (
          <GstRegister data={ready.gst} identifiers={identifiers} onOpen={openDrill} />
        ) : report === "ops" && ready.ops ? (
          <DailyOps ops={ready.ops} onSay={say} onGo={(slug) => router.push(`/clinic/${clinic.id}/${slug}`)} />
        ) : ready.cash ? (
          <CashDay key={date} clinicId={clinic.id} say={say} date={date} />
        ) : ready.sheet ? (
          <Collection
            sheet={ready.sheet}
            isOwner={user.role === "clinic_owner"}
            onCount={() => setCounting(true)}
            onSignOff={async () => {
              await signOffSheet(clinic.id, { date, branchId, by: user.name, role: user.role });
              setVersion((v) => v + 1);
              say("Sheet signed off and locked (demo).");
            }}
          />
        ) : null}

        <p className="text-[13px] text-ink-3">
          Figures come from what&apos;s recorded in FMD Clinic. They&apos;re operational, not audited. Exports state the period, filters, time and who exported; names are masked unless the owner includes identifiers.
        </p>
      </div>

      {drill && (
        <Sheet title={drill.label} onClose={() => setDrill(null)} wide>
          <p className="-mt-2 mb-3 text-[13.5px] text-ink-3">
            {drill.rows.length} row{drill.rows.length === 1 ? "" : "s"} · {short(period.from)}–{short(period.to)}
          </p>
          {drill.rows.length === 0 ? (
            <Empty title="Nothing in this period" />
          ) : (
            <ul className="max-h-[50dvh] overflow-y-auto">
              {drill.rows.slice(0, 100).map((a) => {
                const tag = cancelTag(a);
                return (
                  <li key={a.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 text-[14.5px] first:border-0">
                    <span className="min-w-0">
                      <span className="block truncate text-ink">
                        {a.patientName} · {short(a.start.slice(0, 10))} {a.start.endsWith("T00:00") ? "" : a.start.slice(11, 16).replace(/^0/, "")}
                      </span>
                      <span className="block truncate text-[13px] text-ink-3">
                        {a.type} · {a.dentist}
                      </span>
                    </span>
                    {tag && <Tag tone={tag[0]}>{tag[1]}</Tag>}
                  </li>
                );
              })}
            </ul>
          )}
          {DEMO_MODE && <div className="mt-4 flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                setDrill(null);
                say("Follow-up task created for FMD Manager; messages need approval before they're sent (demo).");
              }}
              disabled={drill.rows.length === 0}
            >
              Create follow-up task
            </Button>
          </div>}
        </Sheet>
      )}
      {counting && ready && !("failed" in ready) && ready.sheet && (
        <CashSheet
          recorded={ready.sheet.byMode.Cash.totalInr}
          onClose={() => setCounting(false)}
          onSave={async (counted, note) => {
            await recordCashCount(clinic.id, { date, branchId, countedInr: counted, note, by: user.name, role: user.role });
            setCounting(false);
            setVersion((v) => v + 1);
            say("Cash count saved.");
          }}
        />
      )}
    </div>
  );
}
