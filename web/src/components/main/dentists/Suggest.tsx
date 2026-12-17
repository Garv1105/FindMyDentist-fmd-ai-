"use client";

import { Search as SearchIcon, Stethoscope, UserRound } from "lucide-react";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { suggestLive, type Suggestion } from "@/lib/providersApi";

const KIND: Record<Suggestion["kind"], string> = { specialty: "Specialty", concern: "Concern", treatment: "Treatment", practice_area: "Area of practice", dentist: "Dentist" };

/**
 * The search box's input with the backend's suggestions under it (specialties, concerns, treatments, areas of
 * practice, then dentists by name). A combobox: arrows move, Enter picks, Escape closes.
 */
export function SuggestInput({ value, onChange, onPick, className, placeholder }: { value: string; onChange: (v: string) => void; onPick: (s: Suggestion) => void; className: string; placeholder: string }) {
  const [items, setItems] = useState<{ q: string; list: Suggestion[] }>({ q: "", list: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const q = value.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(() => suggestLive(q).then((list) => live && (setItems({ q, list }), setActive(-1))), 180);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  const list = items.q === q && q.length >= 2 ? items.list : [];
  const shown = open && list.length > 0;
  const pick = (s: Suggestion) => {
    setOpen(false);
    onPick(s);
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!shown) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % list.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? list.length - 1 : i - 1));
    } else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pick(list[active]);
    }
  };
  return (
    <span className="relative block w-full">
      <input
        role="combobox"
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
        className={className}
        value={value}
        onChange={(e) => (onChange(e.target.value), setOpen(true))}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={key}
        placeholder={placeholder}
        maxLength={80}
        autoComplete="off"
      />
      {shown && (
        <ul id={`${id}-list`} role="listbox" aria-label="Suggestions" className="app-panel absolute left-[-44px] right-[-12px] top-[calc(100%+8px)] z-30 max-h-[340px] overflow-y-auto p-1.5 sm:right-0">
          {list.map((s, i) => {
            const Icon = s.kind === "dentist" ? UserRound : s.kind === "specialty" ? Stethoscope : SearchIcon;
            return (
              <li
                key={`${s.kind}-${s.label}-${s.public_id ?? ""}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => (e.preventDefault(), pick(s))}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] ${i === active ? "bg-[var(--surface-glass)] text-ink" : "text-ink-2"}`}
              >
                <Icon className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0 flex-1 truncate">
                  {s.label}
                  {s.hint && <span className="text-ink-3"> · {s.hint}</span>}
                </span>
                <span className="shrink-0 text-[12px] text-ink-3">{KIND[s.kind]}</span>
              </li>
            );
          })}
        </ul>
      )}
    </span>
  );
}
