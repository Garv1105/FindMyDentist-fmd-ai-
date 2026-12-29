"use client";

import { ChevronLeft, Minus, Plus, Search as SearchIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "@/components/Link";
import { CITIES } from "@/lib/catalog";
import { openCaseCount } from "@/sample/consults";
import { spaceCounts } from "@/sample/jobs";
import { hy } from "../ProfileHybrid";

/** What every Jobs page shares: the head with its switch, one full-width line per job, and the parts of a summary. */

/** Changes the query without asking the server for the page again; useSearchParams follows. */
export const setQuery = (patch: Record<string, string>) => {
  const p = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(patch)) if (v) p.set(k, v);
  else p.delete(k);
  history.replaceState(null, "", `${location.pathname}${p.size ? `?${p}` : ""}`);
};

const SPACES_NAV = [
  ["dentist", "/jobs/dentists", "Dentist roles"],
  ["team", "/jobs/team", "Clinic team"],
  ["consult", "/jobs/consult", "Consultation"],
] as const;

export function JobsHead({ active, line, actions }: { active: "dentist" | "team" | "consult"; line: string; actions: ReactNode }) {
  const [n, setN] = useState<Record<string, number>>({});
  useEffect(() => void Promise.all([spaceCounts(), openCaseCount()]).then(([s, consult]) => setN({ ...s, consult })), []);
  return (
    <header className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="grid gap-1">
          <Link href="/jobs" className={`-ml-1 inline-flex h-11 w-fit items-center gap-1 rounded-lg pr-2 text-[15px] text-ink-2 hover:text-ink ${hy.focus}`}>
            <ChevronLeft aria-hidden className="size-4" strokeWidth={1.75} /> All jobs
          </Link>
          <h1 className="text-[length:calc(clamp(28px,4vw,48px)*var(--hs))] font-medium leading-[1.06] tracking-[-0.035em] text-ink">{SPACES_NAV.find(([k]) => k === active)![2]}</h1>
          <p className="max-w-[62ch] text-[length:calc(16px*var(--ts))] text-ink-2">{line}</p>
        </div>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      <nav aria-label="Kinds of work" className="flex w-fit max-w-full gap-0.5 overflow-x-auto sm:gap-1 rounded-xl bg-ink/[0.05] p-1 [scrollbar-width:none]">
        {SPACES_NAV.map(([k, href, label]) => (
          <Link
            key={k}
            href={href}
            aria-current={k === active ? "page" : undefined}
            className={`flex h-11 shrink-0 items-center gap-1.5 rounded-[9px] px-1.5 text-[15px] transition-colors min-[400px]:px-2.5 sm:px-4 ${hy.focus} ${k === active ? "bg-ink/[0.11] font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
          >
            {label} <span className="min-w-[1ch] tabular-nums text-ink-3">{n[k]}</span>
          </Link>
        ))}
      </nav>
    </header>
  );
}

export const pickCls = `h-11 min-w-0 rounded-[10px] border border-line-strong bg-[var(--surface)] px-3 text-[15px] text-ink max-sm:basis-[calc(50%-4px)] ${hy.focus}`;

/** A one-tap filter: "Any city" until something is picked. */
export function Pick({ label, any, value, options, onChange }: { label: string; any: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <label className="contents">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${pickCls} ${value ? "border-[var(--accent)]" : ""}`}>
        <option value="">{any}</option>
        {options.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export const CITY_OPTIONS = CITIES.map((c): [string, string] => [c, c]);

export function SearchBox({ value, label, onSearch }: { value: string; label: string; onSearch: (q: string) => void }) {
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(String(new FormData(e.currentTarget).get("q")).trim());
      }}
      className="flex h-11 min-w-0 flex-1 basis-full items-center gap-2.5 rounded-[10px] border border-line-strong bg-[var(--surface)] px-3.5 focus-within:border-[var(--accent)] sm:basis-[260px]"
    >
      <SearchIcon aria-hidden className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
      {/* keyed by the query, so Clear filters empties it too */}
      <input key={value} name="q" type="search" defaultValue={value} aria-label={label} placeholder={label} enterKeyHint="search" className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-3" />
    </form>
  );
}

/* ---------------- lines ---------------- */

const COLS = "lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_minmax(0,1fr)_24px]";

/** `heads`: the five column names (laptops); every line below fills the same columns, so they're easy to compare */
export function Lines({ heads, children }: { heads: [string, string, string, string, string]; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-[var(--surface)]">
      <div aria-hidden className={`hidden gap-[18px] px-6 py-3 text-[15px] text-ink-3 lg:grid ${COLS}`}>
        {heads.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      <ul>{children}</ul>
    </div>
  );
}

/** One job or case. A tap opens its summary right under it, and the tapped line stays where the finger is. */
export function Line({ title, by, pay, facts, open, onToggle, children }: { title: string; by: ReactNode; pay: ReactNode; facts: [ReactNode, ReactNode, ReactNode]; open: boolean; onToggle: () => void; children: ReactNode }) {
  const row = useRef<HTMLButtonElement>(null);
  const was = useRef<number | null>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open || was.current === null || !row.current) return;
    const moved = row.current.getBoundingClientRect().top - was.current;
    was.current = null;
    if (moved) window.scrollBy({ top: moved, behavior: "instant" });
  }, [open]);
  const Icon = open ? Minus : Plus;
  return (
    <li className="border-t border-line max-lg:first:border-t-0 [overflow-anchor:none]">
      <button
        ref={row}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          was.current = row.current!.getBoundingClientRect().top;
          onToggle();
        }}
        className={`grid w-full grid-cols-[minmax(0,1fr)_24px] items-center gap-x-[18px] gap-y-2 px-4 py-4 text-left text-[15px] text-ink-2 transition-colors hover:bg-ink/[0.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)] sm:px-6 ${COLS} ${open ? "bg-ink/[0.03]" : ""}`}
      >
        <span className="min-w-0">
          <span className="block text-[length:calc(16px*var(--ts))] font-semibold leading-snug text-ink">{title}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5">{by}</span>
        </span>
        <span className="text-[length:calc(16px*var(--ts))] text-ink max-lg:col-span-2">{pay}</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1 max-lg:col-span-2 lg:contents">
          {facts.map((f, i) => (
            <span key={i}>{f}</span>
          ))}
        </span>
        <Icon aria-hidden className="size-5 text-ink-3 max-lg:col-start-2 max-lg:row-start-1" strokeWidth={1.75} />
      </button>
      <div id={id} hidden={!open} className="border-t border-line bg-ink/[0.02] px-4 py-6 sm:px-8 sm:py-7">
        {open && children}
      </div>
    </li>
  );
}

export const LinesSkeleton = () => (
  <div className="overflow-hidden rounded-2xl border border-line" aria-busy aria-label="Loading">
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <div key={i} className="grid gap-2 border-t border-line px-6 py-[18px] first:border-t-0">
        <span className="h-5 w-[min(60%,280px)] animate-pulse rounded bg-ink/10" />
        <span className="h-4 w-[min(40%,180px)] animate-pulse rounded bg-ink/10" />
      </div>
    ))}
  </div>
);

export function NoLines({ text, onClear }: { text: string; onClear?: () => void }) {
  return (
    <div className={`${hy.card} grid justify-items-center gap-4 py-14 text-center`}>
      <p className="text-[length:calc(17px*var(--ts))] font-semibold text-ink">{text}</p>
      {onClear && (
        <button type="button" onClick={onClear} className={hy.secondary}>
          Clear filters
        </button>
      )}
    </div>
  );
}

/* ---------------- parts of a summary ---------------- */

/** Title and clinic on the left, what you can do on the right: always at the top, never below the text. */
export function SummaryTop({ as: H = "h2", title, by, children }: { as?: "h1" | "h2"; title: string; by: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
      <div className="min-w-0">
        <H className="text-[length:calc(clamp(22px,2.4vw,28px)*var(--hs))] font-semibold leading-[1.2] tracking-[-0.02em] text-ink [text-wrap:balance]">{title}</H>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[length:calc(16px*var(--ts))] text-ink-2">{by}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Keys({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-[18px] lg:flex lg:justify-between lg:gap-8">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[15px] text-ink-3">{k}</dt>
          <dd className="text-[length:calc(17px*var(--ts))] font-medium leading-snug text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const h3Cls = "text-[length:calc(17px*var(--ts))] font-semibold text-ink";
export function Points({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h3 className={h3Cls}>{title}</h3>
      <ul className="mt-2.5 grid list-disc gap-2 pl-5 text-[length:calc(16px*var(--ts))] leading-relaxed text-ink-2 marker:text-[var(--accent)]">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  );
}
