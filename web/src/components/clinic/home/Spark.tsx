"use client";

import { useState } from "react";

export type Point = { date: string; n: number };
const day = (d: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));

/** Seven small bars under a number, the chosen day in full colour. Hovering or tapping a bar says its day and value. */
export function Spark({ points, date, title, format = String }: { points: Point[]; date: string; title: string; format?: (n: number) => string }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(1, ...points.map((p) => p.n));
  const shown = at === null ? null : points[at];
  return (
    <span className="mt-3 block" onMouseLeave={() => setAt(null)}>
      <span className="flex h-8 items-end gap-0.5" role="img" aria-label={`${title}: ${points.map((p) => `${day(p.date)} ${format(p.n)}`).join(", ")}`}>
        {points.map((p, i) => (
          <span key={p.date} className="flex h-full flex-1 items-end" onMouseEnter={() => setAt(i)}>
            <i
              className={`block w-full rounded-t transition-opacity ${p.n ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"} ${at === i || (at === null && p.date === date) ? "" : "opacity-40"}`}
              style={{ height: p.n ? `${Math.max(12, (p.n / top) * 100)}%` : 2 }}
            />
          </span>
        ))}
      </span>
      <span aria-hidden className="mt-1.5 block truncate text-[12px] text-ink-3">
        {shown ? `${day(shown.date)} · ${format(shown.n)}` : title}
      </span>
    </span>
  );
}
