"use client";

import { ArrowLeft, ChevronRight, FileText, Phone } from "lucide-react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import Link from "@/components/Link";
import { Button, ButtonLink, Empty, Panel, Tag } from "@/components/app/kit";
import { Sheet } from "@/components/app/Sheet";
import { ErrorLine, Loading, Tabs, useLoad, useSay } from "@/components/clinic/patients/live/ui";
import type { S } from "@/lib/api/patients";
import {
  FILE_KINDS,
  lastVisit,
  livePlans,
  money,
  myRecords,
  on,
  rxHow,
  rxName,
  TEST_STATUS,
  todos,
  upcoming,
  VISIT_STATUS,
  waitingPlans,
  type Bill,
  type MyRecord,
} from "@/lib/api/myRecords";
import { fmtPhone } from "@/lib/fmd";
import { useRequireMe } from "@/lib/me";
import { VisitReportSheet } from "@/components/app/VisitReport";
import { PayOnline } from "./PayOnline";
import { PlanCard } from "./PlanCard";

const h1 = "text-[length:calc(24px*var(--hs))] font-medium text-ink";
const h2 = "text-[length:calc(16px*var(--ts))] font-medium text-ink";

/* ---------------- /records: every clinic that has you ---------------- */

/** The patient's records from every FMD clinic that registered them on this mobile number (Keshav's backend). */
export function LiveRecordsHome() {
  const me = useRequireMe();
  const data = useLoad(() => Promise.all([myRecords.all(), myRecords.timeline({ limit: 8 })]));
  if (!me) return <Loading />;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className={h1}>My dental records</h1>
        <p className="mt-1 max-w-[68ch] text-[14.5px] text-ink-3">
          Every clinic on FMD that has you on {fmtPhone(me.phone)}: visits, treatment plans, prescriptions, X-rays and bills. Family members registered on the same number appear too. Your dentist&apos;s clinical notes stay with the clinic.
        </p>
      </div>
      {data.err ? <ErrorLine>{data.err}</ErrorLine> : !data.data ? <Loading tall /> : <Home records={data.data[0]} feed={data.data[1].items} />}
    </div>
  );
}

function Home({ records: data, feed }: { records: S["MyRecords"]; feed: S["TimelineItem"][] }) {
  if (!data.records.length) return <Empty title="Nothing here yet" hint="When a clinic on FMD registers you with this mobile number, your visits, treatment plans and bills show up here." />;
  const latest = (r: MyRecord) => lastVisit(r)?.starts_at ?? "";
  const records = [...data.records].sort((a, b) => latest(b).localeCompare(latest(a)));
  const list = todos(records);
  return (
    <div className="flex flex-col gap-6">
      {list.length > 0 && (
        <section aria-labelledby="todo" className="flex flex-col gap-2">
          <h2 id="todo" className={h2}>
            Waiting for you
          </h2>
          <ul className="flex flex-col gap-2">
            {list.map((t) => (
              <li key={t.key}>
                <Link
                  href={t.href}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] px-4 py-3 text-[14.5px] text-ink transition-colors hover:border-[color-mix(in_srgb,var(--tone-warn)_65%,transparent)]"
                >
                  <span>{t.text}</span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    {t.action} <ChevronRight className="size-4" strokeWidth={2} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="clinics" className="flex flex-col gap-2">
        <h2 id="clinics" className={h2}>
          Your clinics
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {records.map((r) => (
            <ClinicCard key={r.patient_id} r={r} all={records} />
          ))}
        </ul>
      </section>
      {feed.length > 0 && (
        <section aria-labelledby="recent" className="flex flex-col gap-2">
          <h2 id="recent" className={h2}>
            Recently
          </h2>
          <Panel className="px-4 sm:px-5">
            <ul>
              {feed.map((f) => (
                <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t border-line py-3 first:border-0">
                  <div className="min-w-0">
                    <p className="text-[14.5px] text-ink">{f.title}</p>
                    <p className="text-[13px] text-ink-3">
                      {f.clinic_name}
                      {f.body && ` · ${f.body}`}
                    </p>
                  </div>
                  <span className="text-[13px] tabular-nums text-ink-3">{on(f.at)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      )}
    </div>
  );
}

function ClinicCard({ r, all }: { r: MyRecord; all: MyRecord[] }) {
  const last = lastVisit(r);
  const next = upcoming(r)[0];
  const waiting = waitingPlans(r).length;
  const counts = (
    [
      [r.visits.filter((v) => v.status === "completed").length, "visit"],
      [livePlans(r).length, "plan"],
      [r.prescriptions.length, "prescription"],
      [r.bills.length, "bill"],
      [r.documents.length, "file"],
    ] as [number, string][]
  ).filter(([n]) => n > 0);
  const twice = all.filter((x) => x.clinic_id === r.clinic_id).length > 1;
  return (
    <li>
      <Link href={`/records/${r.patient_id}`} className="app-panel flex h-full flex-col gap-3 p-4 transition-colors hover:border-line-strong sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[16px] font-medium text-ink">{r.clinic.name}</p>
            <p className="truncate text-[13px] text-ink-3">{r.clinic.address}</p>
            {twice && <p className="text-[13px] text-ink-2">For {r.patient_name}</p>}
          </div>
          <ChevronRight aria-hidden className="mt-1 size-4 shrink-0 text-ink-3" strokeWidth={2} />
        </div>
        <dl className="grid grid-cols-2 gap-3 text-[14px]">
          <div>
            <dt className="text-[12.5px] text-ink-3">Last visit</dt>
            <dd className="text-ink">{last ? on(last.starts_at, r.timezone) : "None yet"}</dd>
          </div>
          <div>
            <dt className="text-[12.5px] text-ink-3">Next visit</dt>
            <dd className={next ? "text-ink" : "text-ink-3"}>{next ? on(next.starts_at, r.timezone, true) : "Not booked"}</dd>
          </div>
        </dl>
        {(r.due_paise > 0 || waiting > 0) && (
          <div className="flex flex-wrap gap-2">
            {r.due_paise > 0 && <Tag tone="warn">{money(r.due_paise)} due</Tag>}
            {waiting > 0 && <Tag tone="accent">{waiting === 1 ? "1 plan to decide" : `${waiting} plans to decide`}</Tag>}
          </div>
        )}
        {counts.length > 0 && <p className="mt-auto border-t border-line pt-3 text-[12.5px] text-ink-3">{counts.map(([n, w]) => `${n} ${w}${n === 1 ? "" : "s"}`).join(" · ")}</p>}
      </Link>
    </li>
  );
}

/* ---------------- /records/[patientId]: one clinic's record ---------------- */

type Tab = "visits" | "plans" | "rx" | "bills" | "files" | "tests";

export function LiveRecord() {
  const { id } = useParams<{ id: string }>();
  const me = useRequireMe();
  const data = useLoad(() => myRecords.all());
  if (!me || (!data.data && !data.err)) return <Loading tall />;
  if (data.err) return <ErrorLine>{data.err}</ErrorLine>;
  const r = data.data!.records.find((x) => x.patient_id === id);
  if (!r)
    return (
      <Panel className="grid justify-items-start gap-3 p-6">
        <h1 className="text-[length:calc(19px*var(--hs))] font-medium text-ink">We couldn&apos;t find that record</h1>
        <ButtonLink href="/records" variant="secondary">
          My dental records
        </ButtonLink>
      </Panel>
    );
  return <Record r={r} onChange={() => void data.reload()} />;
}

function Record({ r, onChange }: { r: MyRecord; onChange: () => void }) {
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const [say, said] = useSay();
  const plans = livePlans(r);
  const waiting = waitingPlans(r);
  const tabs: [Tab, string][] = [
    ["visits", "Visits"],
    ["plans", `Treatment plans${plans.length ? ` · ${plans.length}` : ""}`],
    ["rx", `Prescriptions${r.prescriptions.length ? ` · ${r.prescriptions.length}` : ""}`],
    ["bills", `Bills${r.bills.length ? ` · ${r.bills.length}` : ""}`],
    ...(r.documents.length ? ([["files", `X-rays and files · ${r.documents.length}`]] as [Tab, string][]) : []),
    ...(r.tests.length ? ([["tests", `Tests · ${r.tests.length}`]] as [Tab, string][]) : []),
  ];
  const asked = params.get("tab");
  const tab = tabs.find(([t]) => t === asked)?.[0] ?? "visits";
  const go = (t: Tab) => router.replace(t === "visits" ? path : `${path}?tab=${t}`, { scroll: false });

  return (
    <div className="flex flex-col gap-4">
      <Link href="/records" className="inline-flex w-fit items-center gap-1.5 text-[14px] text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" strokeWidth={2} /> My dental records
      </Link>
      <Panel as="section" className="flex flex-col gap-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className={h1}>{r.clinic.name}</h1>
            <p className="text-[14px] text-ink-3">{r.clinic.address}</p>
            <p className="mt-1 text-[14px] text-ink-2">
              {r.patient_name} · patient no. <span className="tabular-nums">{r.patient_number}</span>
            </p>
          </div>
          {r.due_paise > 0 && (
            <Button size="sm" variant="secondary" onClick={() => go("bills")}>
              {money(r.due_paise)} due
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {r.clinic.phone && (
            <ButtonLink href={`tel:${r.clinic.phone}`} variant="secondary" size="sm">
              <Phone className="size-4" strokeWidth={2} /> Call the clinic
            </ButtonLink>
          )}
          <ButtonLink href={`/dentists?q=${encodeURIComponent(r.clinic.name)}`} variant="secondary" size="sm">
            Request a visit
          </ButtonLink>
        </div>
        {r.alerts.length > 0 && (
          <p className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-bad)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-bad)_8%,transparent)] px-4 py-3 text-[14px] text-ink">
            The clinic has noted: {r.alerts.join(", ")}. Tell them if this has changed.
          </p>
        )}
        {waiting.length > 0 && tab !== "plans" && (
          <button type="button" onClick={() => go("plans")} className="rounded-2xl bg-[var(--accent-soft)] px-4 py-3 text-left text-[14px] text-ink">
            <span className="font-medium">{waiting.length === 1 ? (waiting[0].name ?? `Treatment plan ${waiting[0].number}`) : `${waiting.length} treatment plans`}</span> {waiting.length === 1 ? "is" : "are"} waiting for your answer. Review it
          </button>
        )}
      </Panel>
      <Tabs label={`${r.clinic.name} records`} tabs={tabs} value={tab} onChange={go} />
      {said}
      <div role="tabpanel">
        {tab === "visits" && <Visits r={r} />}
        {tab === "plans" && (plans.length ? <ul className="flex flex-col gap-3">{plans.map((p) => <PlanCard key={p.id} plan={p} timezone={r.timezone} />)}</ul> : <Empty title="No treatment plans from this clinic" />)}
        {tab === "rx" && <Prescriptions r={r} />}
        {tab === "bills" && (
          <Bills
            r={r}
            onPaid={(s) => {
              say(`Paid ${money(s.amount_paise)} to ${r.clinic.name}. ${s.bill_balance_paise ? `${money(s.bill_balance_paise)} still due.` : "The bill is fully paid."}`);
              onChange();
            }}
          />
        )}
        {tab === "files" && <Files r={r} />}
        {tab === "tests" && <Tests r={r} />}
      </div>
    </div>
  );
}

function List({ children }: { children: ReactNode }) {
  return (
    <Panel className="px-4 sm:px-5">
      <ul>{children}</ul>
    </Panel>
  );
}
const li = "flex flex-wrap items-center justify-between gap-3 border-t border-line py-3.5 first:border-0";

/* ---------------- visits ---------------- */

function Visits({ r }: { r: MyRecord }) {
  const [open, setOpen] = useState<string | null>(null);
  const ahead = upcoming(r);
  const past = r.visits.filter((v) => !ahead.includes(v)).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  if (!r.visits.length) return <Empty title="No visits at this clinic yet" />;
  const row = (v: MyRecord["visits"][number]) => (
    <li key={v.id} className={li}>
      <div className="min-w-0">
        <p className="text-[14.5px] text-ink">
          {on(v.starts_at, r.timezone, true)}
          {v.treatment && <span className="text-ink-2"> · {v.treatment}</span>}
        </p>
        <p className="text-[13px] text-ink-3">{v.dentist_name}</p>
      </div>
      <div className="flex items-center gap-2">
        <Tag tone={v.status === "completed" ? "ok" : v.status === "cancelled" || v.status === "no_show" || v.status === "declined" ? "muted" : "accent"}>{VISIT_STATUS[v.status] ?? v.status}</Tag>
        {v.status === "completed" && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(v.id)}>
            Visit report
          </Button>
        )}
      </div>
    </li>
  );
  return (
    <div className="flex flex-col gap-4">
      {ahead.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className={h2}>Coming up</h2>
          <List>{ahead.map(row)}</List>
        </section>
      )}
      {past.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className={h2}>Past visits</h2>
          <List>{past.map(row)}</List>
        </section>
      )}
      {open && <VisitReportSheet load={() => myRecords.visit(open)} onClose={() => setOpen(null)} />}
    </div>
  );
}

/* ---------------- prescriptions ---------------- */

function Prescriptions({ r }: { r: MyRecord }) {
  if (!r.prescriptions.length) return <Empty title="No prescriptions from this clinic" />;
  return (
    <ul className="flex flex-col gap-3">
      {r.prescriptions.map((rx) => (
        <li key={rx.id} className="app-panel p-4 sm:p-5">
          <p className="text-[15px] font-medium text-ink">
            Prescription {rx.number} · {rx.prescriber.name}
          </p>
          <p className="text-[13px] text-ink-3">
            {on(rx.created_at, r.timezone)}
            {rx.diagnosis && ` · for ${rx.diagnosis}`}
          </p>
          <ol className="mt-3 flex flex-col gap-1.5 text-[14px]">
            {rx.items.map((i) => (
              <li key={i.id}>
                <span className="text-ink">{rxName(i)}</span> <span className="text-ink-3">· {rxHow(i)}</span>
              </li>
            ))}
          </ol>
          {rx.advice && <p className="mt-3 text-[14px] text-ink-2">{rx.advice}</p>}
          {rx.next_visit && <p className="mt-1 text-[13px] text-ink-3">Next visit: {on(rx.next_visit, r.timezone)}</p>}
        </li>
      ))}
    </ul>
  );
}

/* ---------------- bills and paying online ---------------- */

function Bills({ r, onPaid }: { r: MyRecord; onPaid: Parameters<typeof PayOnline>[0]["onPaid"] }) {
  const asked = useSearchParams().get("open"); // from /bill/<id>
  const [open, setOpen] = useState<string | null>(r.bills.some((b) => b.id === asked) ? asked : null);
  if (!r.bills.length) return <Empty title="No bills from this clinic yet" />;
  return (
    <>
      <List>
        {r.bills.map((b) => (
          <li key={b.id} className={li}>
            <div className="min-w-0">
              <p className="text-[14.5px] text-ink">
                {b.invoice_number} · {on(b.created_at, r.timezone)}
              </p>
              <p className="text-[13px] text-ink-3">{b.lines.map((l) => (l.tooth ? `${l.description} (${l.tooth})` : l.description)).join(", ")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14.5px] tabular-nums text-ink">{money(b.total_paise)}</span>
              <Tag tone={b.status === "paid" ? "ok" : b.status === "void" ? "muted" : "warn"}>{b.status === "open" ? `${money(b.balance_paise)} due` : b.status === "paid" ? "Paid" : "Cancelled"}</Tag>
              <Button size="sm" variant="secondary" onClick={() => setOpen(b.id)}>
                <FileText className="size-4" strokeWidth={1.75} /> Receipt
              </Button>
            </div>
            {r.pay_online && b.status === "open" && b.balance_paise > 0 && <PayOnline billId={b.id} balancePaise={b.balance_paise} clinicName={r.clinic.name} onPaid={onPaid} />}
          </li>
        ))}
      </List>
      {!r.pay_online && r.due_paise > 0 && <p className="mt-3 text-[13.5px] text-ink-3">This clinic doesn&apos;t take payments in the app yet. Pay at the clinic by UPI, card or cash.</p>}
      {open && <ReceiptSheet id={open} onClose={() => setOpen(null)} />}
    </>
  );
}

const MODE: Record<S["PaymentRead"]["mode"], string> = { upi: "UPI", cash: "Cash", card: "Card", bank: "Bank transfer", insurance: "Insurance", emi: "EMI", advance: "From advance" };

/** A bill as the clinic issued it, with GST and every payment (GET /me/dental-records/bills/{id}). */
function ReceiptSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const d = useLoad(() => myRecords.receipt(id));
  const b: Bill | undefined = d.data?.bill;
  return (
    <Sheet title={b ? `Bill ${b.invoice_number}` : "Bill"} onClose={onClose} wide>
      {d.err ? (
        <ErrorLine>{d.err}</ErrorLine>
      ) : !d.data || !b ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-4 text-[14px]">
          <div>
            <p className="font-medium text-ink">{d.data.clinic.name}</p>
            <p className="text-ink-3">{d.data.clinic.address}</p>
            {d.data.clinic.gstin && <p className="text-ink-3">GSTIN {d.data.clinic.gstin}</p>}
            <p className="mt-1 text-ink-2">
              {b.patient_name} · {on(b.created_at)}
            </p>
          </div>
          <table className="w-full text-left">
            <thead className="text-[12.5px] text-ink-3">
              <tr>
                <th className="pb-1.5 font-normal">Treatment</th>
                <th className="pb-1.5 text-right font-normal">GST</th>
                <th className="pb-1.5 text-right font-normal">Amount</th>
              </tr>
            </thead>
            <tbody>
              {b.lines.map((l, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="py-2 text-ink">
                    {l.description}
                    {l.tooth && <span className="text-ink-3"> · tooth {l.tooth}</span>}
                    {l.qty > 1 && <span className="text-ink-3"> × {l.qty}</span>}
                  </td>
                  <td className="py-2 text-right tabular-nums text-ink-3">{l.gst_rate}%</td>
                  <td className="py-2 text-right tabular-nums text-ink">{money(l.amount_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
            <dt className="text-ink-3">Subtotal</dt>
            <dd className="text-right">{money(b.subtotal_paise)}</dd>
            {b.discount_paise > 0 && (
              <>
                <dt className="text-ink-3">Discount</dt>
                <dd className="text-right">−{money(b.discount_paise)}</dd>
              </>
            )}
            <dt className="text-ink-3">GST</dt>
            <dd className="text-right">{money(b.gst_paise)}</dd>
            <dt className="font-medium text-ink">Total</dt>
            <dd className="text-right font-medium text-ink">{money(b.total_paise)}</dd>
            <dt className="text-ink-3">Paid</dt>
            <dd className="text-right">{money(b.paid_paise)}</dd>
            {b.credited_paise > 0 && (
              <>
                <dt className="text-ink-3">Credited</dt>
                <dd className="text-right">{money(b.credited_paise)}</dd>
              </>
            )}
            <dt className="font-medium text-ink">{b.status === "void" ? "Cancelled" : "Still due"}</dt>
            <dd className="text-right font-medium text-ink">{b.status === "void" ? "—" : money(b.balance_paise)}</dd>
          </dl>
          {b.payments.length > 0 && (
            <div>
              <p className="mb-1 text-[13px] text-ink-3">Payments</p>
              <ul className="flex flex-col gap-1">
                {b.payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="text-ink-2">
                      {on(p.received_at, "Asia/Kolkata", true)} · {MODE[p.mode]}
                      {p.receipt_number && ` · receipt ${p.receipt_number}`}
                    </span>
                    <span className="tabular-nums text-ink">{money(p.amount_paise)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {b.status === "void" && b.void_reason && <p className="text-ink-3">Cancelled by the clinic: {b.void_reason}</p>}
        </div>
      )}
    </Sheet>
  );
}

/* ---------------- files and tests ---------------- */

const STAGE: Record<string, string> = { before: "before treatment", progress: "during treatment", after: "after treatment" };

function Files({ r }: { r: MyRecord }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {r.documents.map((d) => (
        <li key={d.id}>
          <a href={myRecords.fileUrl(d.id)} target="_blank" rel="noreferrer" className="app-panel flex h-full items-start gap-3 p-4 transition-colors hover:border-line-strong">
            <FileText aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
            <span className="min-w-0">
              <span className="block text-[14.5px] text-ink">{d.title}</span>
              <span className="block text-[13px] text-ink-3">
                {FILE_KINDS[d.kind] ?? "File"}
                {d.photo_stage && ` ${STAGE[d.photo_stage] ?? ""}`} · {on(d.taken_on ?? d.created_at, r.timezone)}
                {d.teeth.length > 0 && ` · teeth ${d.teeth.join(", ")}`}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Tests({ r }: { r: MyRecord }) {
  return (
    <List>
      {r.tests.map((t, i) => (
        <li key={`${t.created_at}-${i}`} className={`${li} !items-start`}>
          <div className="min-w-0">
            <p className="text-[14.5px] text-ink">
              {t.name}
              {t.teeth.length > 0 && <span className="text-ink-3"> · teeth {t.teeth.join(", ")}</span>}
            </p>
            <p className="text-[13px] text-ink-3">
              Ordered {on(t.created_at, r.timezone)} · {t.place === "in_clinic" ? "done at the clinic" : `at ${t.lab_name ?? "a lab or imaging centre"}`}
            </p>
            {t.patient_instructions && t.status !== "reviewed" && <p className="mt-1.5 text-[13.5px] text-ink-2">Before the test: {t.patient_instructions}</p>}
            {t.result_document_id && (
              <a href={myRecords.fileUrl(t.result_document_id)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[13.5px] font-medium text-ink underline-offset-4 hover:underline">
                View the result
              </a>
            )}
          </div>
          <Tag tone={t.status === "reviewed" || t.status === "result_in" ? "ok" : t.status === "cancelled" ? "muted" : "warn"}>{TEST_STATUS[t.status]}</Tag>
        </li>
      ))}
    </List>
  );
}
