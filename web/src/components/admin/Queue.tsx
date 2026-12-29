"use client";

import { AlertTriangle, ChevronRight, Clock3, Search } from "lucide-react";
import Link from "@/components/Link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Panel, Tag } from "@/components/app/kit";
import { fieldCls } from "@/components/app/Sheet";
import { admin, type CaseSummary, type Counts, type QueueTab } from "@/lib/adminApi";

const TABS: [QueueTab, string, keyof Counts][] = [
  ["submitted", "To review", "to_review"],
  ["needs_info", "Waiting on dentist", "needs_info"],
  ["approved", "Approved", "approved"],
  ["rejected", "Not approved", "rejected"],
];
/** "verification.document_added" → "Document added": the backend's event names, in words */
export const eventLabel = (e: string) => {
  const w = (e.split(".").pop() ?? e).replace(/_/g, " ");
  return w.charAt(0).toUpperCase() + w.slice(1);
};
export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "–";

/** The verification queue, oldest first, one tab per state; the tab and search live in the URL. */
export function Queue() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([t]) => t === params.get("tab"))?.[0] ?? "submitted") as QueueTab;
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [rows, setRows] = useState<{ key: string; list: CaseSummary[] } | null>(null);
  const [err, setErr] = useState("");
  const key = `${tab}|${q}`;
  useEffect(() => {
    admin.counts().then(setCounts, () => undefined);
  }, []);
  useEffect(() => {
    admin.queue(tab, q || undefined).then((list) => setRows({ key, list }), (e: Error) => setErr(e.message));
  }, [tab, q, key]);
  const go = (t: QueueTab, query = q) => router.replace(`/admin?${new URLSearchParams({ ...(t !== "submitted" && { tab: t }), ...(query && { q: query }) })}`, { scroll: false });

  return (
    <div className="grid grid-cols-1 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">Verifications</h1>
          <p className="text-[14.5px] text-ink-3">Oldest first. Flags are things to weigh, never blocks; any one admin decides a case.</p>
        </div>
        {counts && counts.overdue > 0 && (
          <Tag tone="bad">
            {counts.overdue} overdue
          </Tag>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Queue" className="flex gap-1 overflow-x-auto rounded-full border border-line bg-[var(--surface-glass)] p-1 [scrollbar-width:none]">
          {TABS.map(([t, label, c]) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => go(t)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] transition-colors ${tab === t ? "bg-[var(--surface-elevated)] font-medium text-ink shadow-[inset_0_0_0_1px_var(--border-strong)]" : "text-ink-3 hover:text-ink"}`}
            >
              {label}
              {counts && <span className="ml-1.5 text-ink-3 [font-variant-numeric:tabular-nums]">{counts[c]}</span>}
            </button>
          ))}
        </div>
        <form
          role="search"
          className="relative min-w-[220px] flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            go(tab, text.trim());
          }}
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
          <input className={`${fieldCls} h-10 pl-10`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, registration no. or mobile" aria-label="Search this tab" />
        </form>
      </div>

      {err && <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p>}
      {!rows || rows.key !== key ? (
        <Panel className="h-[240px] motion-safe:animate-pulse" aria-busy />
      ) : rows.list.length === 0 ? (
        <Panel className="grid place-items-center p-10 text-center">
          <p className="text-[length:calc(16px*var(--ts))] font-medium text-ink">{q ? `Nothing matches “${q}” here` : tab === "submitted" ? "Nothing to review" : "Nothing here yet"}</p>
          <p className="text-[14px] text-ink-3">{tab === "submitted" ? "New submissions show up here, oldest first." : "Cases move here as they're decided."}</p>
        </Panel>
      ) : (
        <Panel as="section" className="divide-y divide-[var(--border)] p-0">
          {rows.list.map((c) => (
            <Link key={c.id} href={`/admin/cases/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors hover:bg-[var(--surface-glass)] sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{c.dentist_name}</span>
                  {c.resubmitted && <Tag tone="accent">Sent again</Tag>}
                  {c.overdue && (
                    <Tag tone="bad">
                      <Clock3 className="size-3" strokeWidth={2} /> Overdue
                    </Tag>
                  )}
                </span>
                <span className="block text-[13.5px] text-ink-3">
                  {c.council_name}
                  {c.registration_no ? ` · ${c.registration_no}` : ""}
                </span>
                {c.flags.length > 0 && (
                  <span className="mt-1 flex items-start gap-1.5 text-[13px] text-[var(--tone-warn)]">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} /> {c.flags.length === 1 ? c.flags[0] : `${c.flags.length} things to check: ${c.flags[0]}…`}
                  </span>
                )}
              </span>
              <span className="text-right text-[13px] text-ink-3">
                {tab === "submitted" || tab === "needs_info" ? `Sent ${when(c.submitted_at)}` : `Decided ${when(c.decided_at)}`}
                {c.reviewer_name && <span className="block">by {c.reviewer_name}</span>}
              </span>
              <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden />
            </Link>
          ))}
        </Panel>
      )}
    </div>
  );
}
