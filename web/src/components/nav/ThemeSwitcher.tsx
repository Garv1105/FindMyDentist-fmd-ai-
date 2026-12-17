"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, STORAGE_KEY, THEMES, resolveTheme, type ThemeId } from "@/lib/themes";

function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  if (root.dataset.theme === id) return;
  const swap = () => {
    root.dataset.theme = id;
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A whole-page crossfade reads as the lighting changing, not colours snapping.
  if (!reduced && "startViewTransition" in document && !document.hidden) {
    // CSS transitions off during the crossfade: otherwise the live "new" layer is still easing from the old colours
    // while the old snapshot fades over it - a double fade that reads as flicker (worst on the translucent navbar).
    root.classList.add("theme-swap");
    const t = document.startViewTransition(swap);
    t.ready.catch(() => undefined); // the tab was hidden or resized midway: the theme still changes, just without the fade
    t.finished.catch(() => undefined).finally(() => root.classList.remove("theme-swap"));
  } else {
    root.classList.add("theme-anim");
    swap();
    window.setTimeout(() => root.classList.remove("theme-anim"), 700);
  }
}

// The DOM attribute and localStorage are the source of truth; React just subscribes.
const CHANGE = "fmd-theme-change";
function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener(CHANGE, cb);
  window.addEventListener("storage", cb);
  return () => {
    mo.disconnect();
    window.removeEventListener(CHANGE, cb);
    window.removeEventListener("storage", cb);
  };
}
const readActive = () => resolveTheme(document.documentElement.dataset.theme ?? null);
const serverDefault = () => DEFAULT_THEME;

/** The light look paired with the default dark one: white with FMD's royal blue. */
export const LIGHT_THEME: ThemeId = "white-royal";

/** One-tap Dark / Light switch. Remembered on this device. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const active = useSyncExternalStore(subscribe, readActive, serverDefault);
  const dark = THEMES.find((t) => t.id === active)?.dark ?? true;
  const flip = () => {
    const next = dark ? LIGHT_THEME : DEFAULT_THEME;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {}
    window.dispatchEvent(new Event(CHANGE));
    applyTheme(next);
  };
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className={`grid size-10 shrink-0 place-items-center rounded-full border border-line bg-[var(--surface-glass)] text-ink-2 transition-colors hover:text-ink ${className}`}
    >
      {dark ? <Sun className="size-[18px]" strokeWidth={1.75} /> : <Moon className="size-[18px]" strokeWidth={1.75} />}
    </button>
  );
}
