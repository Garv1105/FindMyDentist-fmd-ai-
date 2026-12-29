"use client";

import { Plus, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useState } from "react";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, Tabs, useLoad, useSay } from "@/components/clinic/patients/live/ui";
import { billing, type Bill } from "@/lib/api/billing";
import { inrPaise, shortDate } from "@/lib/api/patients";
import { todayIst, useClinic } from "../../Shell";
import { BillPanel, billTag } from "./BillPanel";
import { CashDay, FollowUps } from "./Desk";
import { NewBill } from "./NewBill";
import { OnlinePayments } from "./Online";
import { PriceList } from "./PriceList";

const TABS = [
  ["bills", "Bills"],
  ["today", "Today's cash"],
  ["follow", "Follow-ups"],
  ["online", "Online payments"],
] as const;
type Tab = (typeof TABS)[number][0];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const STATUS = [
  ["", "All"],
  ["open", "Due"],
  ["paid", "Paid"],
  ["void", "Void"],
] as const;

/** FMD Clinic billing on the FastAPI backend: bills with GST, payments, credit notes, cash close, follow-ups, online. */
export function LiveBilling() {
  const { clinic, base, user } = useClinic();
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const asked = params.get("tab") as Tab | null;
  const tab: Tab = asked && TABS.some(([t]) => t === asked) ? asked : "bills";
  const setParam = (k: string, v: string | null) => {
    const q = new URLSearchParams(params);
    if (v) q.set(k, v);
    else q.delete(k);
    router.replace(`${path}${q.size ? `?${q}` : ""}`, { scroll: false });
  };
  const [say, toast] = useSay();

  const month = todayIst().slice(0, 8) + "01";
  // totals are the owner's (his API refuses them to the front desk)
  const summary = useLoad(() => (user.role === "clinic_owner" ? billing.summary(clinic.id, month, todayIst()) : Promise.resolve(null)));
  const setup = useLoad(() => billing.setup(clinic.id));
  const acct = useLoad(() => billing.account(clinic.id));
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q.trim());
  const [status, setStatus] = useState<"" | "open" | "paid" | "void">("");
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState("");
  const [creating, setCreating] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [phoneBill, setPhoneBill] = useState<Bill | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    billing.bills(clinic.id, { q: dq, status: status || undefined }).then(
      (r) => live && (setBills(r.items), setTotal(r.total), setErr("")),
      (e: Error) => live && setErr(e.message),
    );
    return () => void (live = false);
  }, [clinic.id, dq, status, version]);

  const chosen = params.get("bill");
  const current = bills?.find((b) => b.id === chosen) ?? bills?.[0] ?? null;
  const replace = (b: Bill) => {
    setBills((l) => l?.map((x) => (x.id === b.id ? b : x)) ?? [b]);
    if (phoneBill?.id === b.id) setPhoneBill(b);
    void summary.reload();
  };
  const open = (b: Bill) => {
    setParam("bill", b.id);
    if (!window.matchMedia("(min-width: 1024px)").matches) setPhoneBill(b);
  };
  const s = summary.data;
  const panel = (b: Bill) => <BillPanel clinicId={clinic.id} bill={b} canVoid={!!setup.data?.can_manage} canCollectOnline={!!acct.data?.can_collect && !acct.data.paused} onChange={replace} say={say} />;

  return (
    <div className="flex flex-col gap-4">
      {s && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {(
            [
              ["Collected this month", inrPaise(s.collected_paise), `${plural(s.by_mode.reduce((n, m) => n + m.count, 0), "payment")} · ${plural(s.by_mode.filter((m) => m.count).length, "mode")}`],
              ["Billed this month", inrPaise(s.billed_paise), s.discount_paise ? `${inrPaise(s.discount_paise)} in discounts` : "No discounts"],
              ["Still due", inrPaise(s.outstanding_paise), plural(s.outstanding_bills, "bill")],
              ["Plans accepted", `${s.plans_accepted} of ${s.plans_presented}`, s.plans_declined ? `${s.plans_declined} declined` : "None declined"],
            ] as const
          ).map(([label, v, sub]) => (
            <Panel key={label} className="p-4 sm:p-5">
              <span className="block text-[13.5px] text-ink-3">{label}</span>
              <span className="mt-1 block text-[length:calc(26px*var(--hs))] font-light tracking-[-0.03em] text-ink sm:text-[length:calc(30px*var(--hs))]">{v}</span>
              <span className="block text-[13.5px] text-ink-2">{sub}</span>
            </Panel>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <Tabs label="Billing" tabs={TABS} value={tab} onChange={(t) => setParam("tab", t === "bills" ? null : t)} />
        {tab === "bills" && (
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Search bills</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, phone or bill number" className={`${fieldCls} rounded-full pl-11`} />
          </label>
        )}
        {setup.data?.can_manage && (
          <Button variant="secondary" className="ml-auto" onClick={() => setPricing(true)}>
            Price list
          </Button>
        )}
        <Button className={setup.data?.can_manage ? "" : "ml-auto"} onClick={() => setCreating(true)}>
          <Plus className="size-4" strokeWidth={2.25} />
          New bill
        </Button>
      </div>
      {toast}
      <ErrorLine>{err}</ErrorLine>

      {tab === "bills" && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter bills">
            {STATUS.map(([k, l]) => (
              <button
                key={k || "all"}
                type="button"
                aria-pressed={status === k}
                onClick={() => setStatus(k)}
                className={`rounded-full border px-3.5 py-1.5 text-[14px] ${status === k ? "border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2 hover:text-ink"}`}
              >
                {l}
                {status === k && bills ? <span className="text-ink-3"> {total}</span> : null}
              </button>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <Panel as="section" className="overflow-hidden">
              {!bills ? (
                <div className="h-[360px] motion-safe:animate-pulse" aria-busy />
              ) : bills.length === 0 ? (
                <div className="p-5">
                  <Empty title={dq || status ? "No bills match" : "No bills yet"} hint={dq ? "Search by name, phone or bill number." : "Create one from a patient's finished work or the price list."} />
                </div>
              ) : (
                <ul>
                  {bills.map((b) => {
                    const [tone, label] = billTag(b);
                    const on = current?.id === b.id;
                    return (
                      <li key={b.id} className="border-b border-line last:border-0">
                        <button
                          type="button"
                          onClick={() => open(b)}
                          aria-current={on ? "true" : undefined}
                          className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 text-left sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto_auto] sm:px-5 ${on ? "lg:bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-glass)]"}`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[length:calc(15px*var(--ts))] font-medium text-ink">{b.patient_name}</span>
                            <span className="block truncate text-[13px] text-ink-3">
                              #{b.patient_number}
                              {b.patient_phone ? ` · ${b.patient_phone}` : ""}
                            </span>
                          </span>
                          <span className="hidden min-w-0 sm:block">
                            <span className="block truncate text-[14.5px] text-ink">{b.invoice_number || `Bill #${b.number}`}</span>
                            <span className="block text-[13px] text-ink-3">{shortDate(b.created_at)}</span>
                          </span>
                          <span className={`text-right text-[length:calc(15px*var(--ts))] tabular-nums ${b.status === "void" ? "text-ink-3 line-through" : "text-ink"}`}>{inrPaise(b.total_paise)}</span>
                          <span className="col-start-2 row-start-2 text-right sm:col-start-auto sm:row-start-auto">
                            <Tag tone={tone}>{label}</Tag>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                  {total > bills.length && <li className="px-5 py-3 text-[13.5px] text-ink-3">Showing the latest {bills.length} of {total}. Search to find an older bill.</li>}
                </ul>
              )}
            </Panel>
            <Panel as="section" className="hidden self-start p-5 lg:sticky lg:top-5 lg:block">
              {current ? panel(current) : <Empty title="No bill selected" />}
            </Panel>
          </div>
        </>
      )}
      {tab === "today" && <CashDay clinicId={clinic.id} say={say} />}
      {tab === "follow" && <FollowUps clinicId={clinic.id} base={base} say={say} />}
      {tab === "online" && <OnlinePayments clinicId={clinic.id} say={say} />}

      {phoneBill && (
        <Sheet title="Bill" onClose={() => setPhoneBill(null)}>
          {panel(phoneBill)}
        </Sheet>
      )}
      {pricing && setup.data && (
        <PriceList
          clinicId={clinic.id}
          prices={setup.data.prices}
          settings={setup.data.settings}
          onSettings={(next) => setup.setData(next)}
          onClose={() => setPricing(false)}
          onSaved={(next) => {
            setup.setData(next);
            setPricing(false);
            say(`Price list saved: ${next.prices.filter((p) => p.active).length} treatments.`);
          }}
        />
      )}
      {creating && (
        <NewBill
          clinicId={clinic.id}
          canOneOff={!!setup.data?.can_manage}
          onClose={() => setCreating(false)}
          onSaved={(b) => {
            setCreating(false);
            setStatus("");
            setQ("");
            setVersion((v) => v + 1);
            setParam("bill", b.id);
            void summary.reload();
            say(`${b.invoice_number || `Bill #${b.number}`} created for ${b.patient_name}: ${inrPaise(b.total_paise)}${b.balance_paise ? `, ${inrPaise(b.balance_paise)} due` : ", paid in full"}.`);
          }}
        />
      )}
    </div>
  );
}
