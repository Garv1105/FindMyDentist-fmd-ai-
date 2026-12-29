"use client";

import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

export type SelectOption = { value: string; label: string; hint?: string | null; group?: string | null };

/** Lists longer than this get a search box. */
const SEARCH_FROM = 8;
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/**
 * The floating list. Rendered in a portal so it is never clipped by a card, and so a click inside it never reaches a
 * wrapping <label> (which would re-click the trigger). Sits under the trigger, or above it when there's no room.
 */
function Popover({ anchor, onClose, children, minWidth = 280 }: { anchor: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode; minWidth?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxH: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const below = innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const up = below < 280 && above > below;
      const width = Math.min(Math.max(r.width, minWidth), innerWidth - 16);
      const left = Math.min(Math.max(8, r.left), innerWidth - width - 8);
      setPos(up ? { left, width, bottom: innerHeight - r.top + 6, maxH: Math.min(400, above) } : { left, width, top: r.bottom + 6, maxH: Math.min(400, below) });
    };
    place();
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => {
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
    };
  }, [anchor, minWidth]);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !anchor.current?.contains(t)) onClose();
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [anchor, onClose]);
  if (!pos) return null;
  return createPortal(
    <div
      ref={box}
      style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }}
      className="fmd-pop fixed z-[80] flex flex-col overflow-hidden rounded-2xl border border-line-strong bg-[var(--surface-elevated)] shadow-[0_18px_50px_var(--shadow)]"
    >
      {children}
    </div>,
    document.body,
  );
}

/** keyboard movement over the visible options; returns the handler and the active index */
function useActive(count: number, start: number) {
  const [active, setActive] = useState(start);
  const move = (d: number) => setActive((a) => (count ? (a + d + count) % count : 0));
  return { active: Math.min(active, Math.max(0, count - 1)), setActive, move };
}

function SearchBox({ value, onChange, onKeyDown, label, controls, active }: { value: string; onChange: (v: string) => void; onKeyDown: (e: KeyboardEvent) => void; label: string; controls: string; active?: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-line px-3.5">
      <Search className="size-4 shrink-0 text-ink-3" strokeWidth={1.9} aria-hidden />
      <input
        autoFocus
        role="combobox"
        aria-expanded
        aria-controls={controls}
        aria-activedescendant={active}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Type to search"
        className="h-12 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-3"
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange("")} className="grid size-7 place-items-center rounded-full text-ink-3 hover:bg-[var(--surface-glass)] hover:text-ink">
          <X className="size-3.5" strokeWidth={2} />
        </button>
      )}
    </div>
  );
}

/** rows, with group headings that stay in view while their group scrolls */
function Rows({ id, items, active, setActive, isOn, onPick, multi }: { id: string; items: SelectOption[]; active: number; setActive: (i: number) => void; isOn: (v: string) => boolean; onPick: (o: SelectOption) => void; multi?: boolean }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  if (!items.length) return <p className="px-4 py-6 text-center text-[14px] text-ink-3">Nothing matches that.</p>;
  return (
    <ul ref={list} id={id} role="listbox" aria-multiselectable={multi || undefined} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
      {items.map((o, i) => {
        const head = o.group && o.group !== items[i - 1]?.group ? o.group : null;
        const on = isOn(o.value);
        return (
          <li key={o.value} role="presentation">
            {head && <p className="sticky top-0 z-[1] bg-[var(--surface-elevated)] px-2.5 pb-1 pt-2.5 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-ink-3">{head}</p>}
            <div
              id={`${id}-${i}`}
              data-i={i}
              role="option"
              aria-selected={on}
              onPointerMove={() => setActive(i)}
              onClick={() => onPick(o)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 text-[14.5px] leading-snug ${i === active ? "bg-[var(--surface-glass)]" : ""} ${on ? "text-ink" : "text-ink-2"}`}
            >
              {multi && (
                <span className={`grid size-[18px] shrink-0 place-items-center rounded-[6px] border ${on ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-line-strong"}`}>
                  {on && <Check className="size-3" strokeWidth={3} />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className={on && !multi ? "font-medium" : ""}>{o.label}</span>
                {o.hint && <span className="ml-2 text-[13px] text-ink-3">{o.hint}</span>}
              </span>
              {!multi && on && <Check className="size-4 shrink-0 text-[var(--accent)]" strokeWidth={2.4} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const filterBy = (options: SelectOption[], q: string) => {
  const n = norm(q.trim());
  return n ? options.filter((o) => norm(`${o.label} ${o.hint ?? ""} ${o.group ?? ""}`).includes(n)) : options;
};

/** A dropdown that matches the app: one choice, search for long lists, full keyboard support. */
export function Select({
  value,
  onChange,
  options,
  placeholder = "Choose",
  disabled,
  label,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  /** the accessible name, when the Select isn't inside a Field */
  label?: string;
  className?: string;
}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const items = useMemo(() => filterBy(options, q), [options, q]);
  const current = options.find((o) => o.value === value);
  const { active, setActive, move } = useActive(items.length, 0);
  const show = () => {
    setQ("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    btn.current?.focus();
  };
  const pick = (o: SelectOption) => {
    onChange(o.value);
    close();
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Tab") return setOpen(false);
    if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter", "Escape"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") move(e.key === "ArrowDown" ? 1 : -1);
    else if (e.key === "Home" || e.key === "End") setActive(e.key === "Home" ? 0 : items.length - 1);
    else if (e.key === "Enter") {
      if (items[active]) pick(items[active]);
    } else {
      e.stopPropagation();
      close();
    }
  };
  const searchable = options.length > SEARCH_FROM;

  return (
    <>
      <button
        ref={btn}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            show();
          } else if (open && !searchable) keys(e);
        }}
        className={`flex h-11 w-full items-center gap-2 rounded-2xl border bg-[var(--surface-glass)] px-3.5 text-left text-[length:calc(15px*var(--ts))] transition-colors disabled:opacity-60 ${open ? "border-[var(--accent)]" : "border-line-strong hover:border-[color-mix(in_srgb,var(--accent)_45%,var(--line-strong))]"} ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate ${current ? "text-ink" : "text-ink-3"}`}>{current?.label ?? placeholder}</span>
        <ChevronDown className={`size-4 shrink-0 text-ink-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`} strokeWidth={2} aria-hidden />
      </button>
      {open && (
        <Popover anchor={btn} onClose={() => setOpen(false)}>
          {searchable && <SearchBox value={q} onChange={(v) => (setQ(v), setActive(0))} onKeyDown={keys} label={label ?? placeholder} controls={id} active={items[active] ? `${id}-${active}` : undefined} />}
          <Rows id={id} items={items} active={active} setActive={setActive} isOn={(v) => v === value} onPick={pick} />
        </Popover>
      )}
    </>
  );
}

/**
 * Pick several from a long list: what's chosen shows as removable chips, the rest sits behind "Add", in a searchable,
 * grouped list. Replaces a wall of 60 pills.
 */
export function MultiSelect({
  value,
  onChange,
  options,
  addLabel,
  empty,
  max,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  options: SelectOption[];
  addLabel: string;
  /** shown when nothing is chosen yet */
  empty: string;
  max?: number;
}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const items = useMemo(() => filterBy(options, q), [options, q]);
  const { active, setActive, move } = useActive(items.length, 0);
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const full = max !== undefined && value.length >= max;
  const toggle = (o: SelectOption) => {
    if (value.includes(o.value)) onChange(value.filter((x) => x !== o.value));
    else if (!full) onChange([...value, o.value]);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Tab") return setOpen(false);
    if (!["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") move(e.key === "ArrowDown" ? 1 : -1);
    else if (e.key === "Enter") {
      if (items[active]) toggle(items[active]);
    } else {
      e.stopPropagation();
      setOpen(false);
      btn.current?.focus();
    }
  };

  return (
    <div className="grid gap-3">
      {value.length ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((v) => (
            <li key={v}>
              <span className="inline-flex h-9 items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent-soft)] pl-3.5 pr-1 text-[14px] text-ink">
                {labelOf(v)}
                <button type="button" aria-label={`Remove ${labelOf(v)}`} onClick={() => onChange(value.filter((x) => x !== v))} className="tap grid size-7 place-items-center rounded-full text-ink-3 hover:bg-[var(--surface-glass)] hover:text-ink">
                  <X className="size-3.5" strokeWidth={2} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-ink-3">{empty}</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          ref={btn}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => (setQ(""), setActive(0), setOpen((o) => !o))}
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong px-4 text-[14px] font-medium text-ink hover:border-[color-mix(in_srgb,var(--accent)_45%,var(--line-strong))] hover:bg-[var(--surface-glass)]"
        >
          <Plus className="size-4" strokeWidth={2} /> {addLabel}
        </button>
        {value.length > 1 && (
          <button type="button" onClick={() => onChange([])} className="tap text-[13.5px] text-ink-3 hover:text-ink">
            Clear all
          </button>
        )}
      </div>
      {open && (
        <Popover anchor={btn} onClose={() => setOpen(false)} minWidth={340}>
          <SearchBox value={q} onChange={(v) => (setQ(v), setActive(0))} onKeyDown={keys} label={addLabel} controls={id} active={items[active] ? `${id}-${active}` : undefined} />
          <Rows id={id} items={items} active={active} setActive={setActive} isOn={(v) => value.includes(v)} onPick={toggle} multi />
          <div className="flex items-center justify-between gap-3 border-t border-line px-3.5 py-2.5">
            <span className="text-[13px] text-ink-3">
              {value.length} chosen{max !== undefined ? ` of ${max}` : ""}
            </span>
            <button type="button" onClick={() => (setOpen(false), btn.current?.focus())} className="h-9 rounded-full bg-[var(--accent)] px-4 text-[14px] font-semibold text-white hover:brightness-110">
              Done
            </button>
          </div>
        </Popover>
      )}
    </div>
  );
}
