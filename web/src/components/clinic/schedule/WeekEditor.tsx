"use client";

import { Plus, X } from "lucide-react";
import { fieldCls } from "@/components/app/Sheet";
import { WEEKDAYS, type Chair, type Slot, type Week } from "@/lib/api/schedule";

const MAX = 3;
const timeCls = `${fieldCls} !w-[7.5rem] tabular-nums`;
const linkBtn = "inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-ink-2 transition-colors hover:bg-[var(--button-secondary)] hover:text-ink";

/**
 * Seven days of up to three sessions each. A day with no sessions is closed / not working. `chairs` adds a usual-chair
 * pick to each session (dentists' hours); `newDay` is what switching a day on starts with.
 */
export function WeekEditor({
  week,
  onChange,
  chairs,
  closedLabel = "Closed",
  newDay = { from: "10:00", to: "19:00", chair: "" },
}: {
  week: Week;
  onChange: (w: Week) => void;
  chairs?: Chair[];
  closedLabel?: string;
  newDay?: Slot;
}) {
  const setDay = (i: number, d: Slot[]) => onChange(week.map((x, j) => (j === i ? d : x)));
  const copyMonday = (days: number[]) => onChange(week.map((d, i) => (days.includes(i) ? week[0].map((s) => ({ ...s })) : d)));
  return (
    <div className="rounded-2xl border border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2 sm:px-4">
        <p className="text-[13px] text-ink-3">Times are in IST</p>
        <div className="flex flex-wrap">
          <button type="button" className={linkBtn} onClick={() => copyMonday([1, 2, 3, 4])}>
            Copy Monday to Tue–Fri
          </button>
          <button type="button" className={linkBtn} onClick={() => copyMonday([1, 2, 3, 4, 5, 6])}>
            Copy Monday to every day
          </button>
        </div>
      </div>
      <ul>
        {week.map((slots, day) => {
          const open = slots.length > 0;
          const name = WEEKDAYS[day];
          return (
            <li key={name} className="grid gap-x-4 gap-y-2 border-t border-line px-3 py-3 first:border-0 sm:grid-cols-[9.5rem_1fr] sm:items-center sm:px-4">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  role="switch"
                  checked={open}
                  onChange={() => setDay(day, open ? [] : [{ ...newDay }])}
                  className="size-4 accent-[var(--accent)]"
                />
                <span className={`text-[14.5px] ${open ? "font-medium text-ink" : "text-ink-3"}`}>{name}</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {!open && <span className="text-[14px] text-ink-3">{closedLabel}</span>}
                {slots.map((s, i) => {
                  const set = (p: Partial<Slot>) => setDay(day, slots.map((x, j) => (j === i ? { ...x, ...p } : x)));
                  return (
                    <div key={i} className="flex flex-wrap items-center gap-1.5">
                      <input type="time" aria-label={`${name} session ${i + 1} starts`} className={timeCls} value={s.from} onChange={(e) => set({ from: e.target.value })} />
                      <span aria-hidden className="text-ink-3">–</span>
                      <input type="time" aria-label={`${name} session ${i + 1} ends`} className={timeCls} value={s.to} onChange={(e) => set({ to: e.target.value })} />
                      {chairs && chairs.length > 0 && (
                        <select aria-label={`${name} session ${i + 1} usual chair`} className={`${fieldCls} !w-auto`} value={s.chair} onChange={(e) => set({ chair: e.target.value })}>
                          <option value="">Any chair</option>
                          {chairs
                            .filter((c) => c.active || c.id === s.chair)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                      )}
                      {slots.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${name} session ${i + 1}`}
                          onClick={() => setDay(day, slots.filter((_, j) => j !== i))}
                          className="grid size-9 place-items-center rounded-full text-ink-3 transition-colors hover:bg-[var(--button-secondary)] hover:text-[var(--tone-bad)]"
                        >
                          <X className="size-4" strokeWidth={2} />
                        </button>
                      )}
                    </div>
                  );
                })}
                {open && slots.length < MAX && (
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      const last = slots.at(-1)!;
                      setDay(day, [...slots, { from: last.to, to: last.to < "21:00" ? "21:00" : "23:00", chair: last.chair }]);
                    }}
                  >
                    <Plus className="size-3.5" strokeWidth={2} /> Add a session
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
