"use client";

import { Baby, BadgeCheck, CalendarCheck, CalendarClock, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock3, Grid2x2, HeartPulse, Languages, LoaderCircle, LocateFixed, MapPin, Maximize2, Search as SearchIcon, ShieldQuestion, SlidersHorizontal, Smile, Sparkles, Stethoscope, X } from "lucide-react";
import Image from "next/image";
import Link from "@/components/Link";
import { useRouter, useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink, Panel } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { Notice } from "@/components/Page";
import { SponsoredBadge } from "@/components/badges";
import { LANGUAGES, SERVICES, SPECIALTIES } from "@/lib/catalog";
import { feeRange, when } from "@/lib/format";
import { parseFilters } from "@/lib/dentistFilters";
import { isUpcoming, listBookings, type Booking } from "@/sample/bookings";
import { noteSearch } from "@/sample/content";
import { useMe } from "@/lib/me";
import { DentistCardsSkeleton } from "../Skeletons";
import { getProvider, PLACES, searchProviders, type ProviderCard, type ProviderProfile, type SearchResult } from "@/sample/providers";
import { track } from "@/lib/analytics";
import { DEMO_MODE } from "@/toggle";
import { SuggestInput } from "./Suggest";
import { coverOf } from "../explore/bits";


/* ---------------- URL ⇄ filters (every filter lives in the URL, so results can be shared and Back works) ---------------- */

type Opt = [value: string, label: string];
const any = (label = "Any"): Opt => ["", label];
const FILTERS: { key: string; label: string; options: Opt[]; needsLocation?: boolean }[] = [
  { key: "specialty", label: "Specialty", options: [any(), ...SPECIALTIES.map((s): Opt => [s, s])] },
  { key: "service", label: "Treatment", options: [any(), ...SERVICES.map((s): Opt => [s, s])] },
  { key: "available", label: "Available", options: [any("Any time"), ["today", "Today"], ["week", "This week"]] },
  { key: "language", label: "Language", options: [any(), ...LANGUAGES.map((s): Opt => [s, s])] },
  { key: "fee", label: "Consultation fee", options: [any(), ["500", "Up to ₹500"], ["750", "Up to ₹750"], ["1000", "Up to ₹1,000"]] },
  { key: "gender", label: "Dentist", options: [any("Any dentist"), ["female", "Woman"], ["male", "Man"]] },
  { key: "within", label: "Distance", options: [any(), ["5", "Within 5 km"], ["10", "Within 10 km"], ["25", "Within 25 km"]], needsLocation: true },
  { key: "sort", label: "Sort by", options: [["", "Recommended"], ["distance", "Nearest"], ["soonest", "Earliest available"]] },
];

/* ---------------- layout pieces (a food-delivery-style directory: search bar, tabs, circles, chips, photo cards) ---------------- */

/** The tabs under the search bar: when you want to be seen (the `available` filter) */
const WHEN_TABS: [value: string, label: string, Icon: typeof Stethoscope][] = [
  ["", "All dentists", Stethoscope],
  ["today", "Available today", CalendarCheck],
  ["week", "This week", CalendarDays],
];

/** Treatment circles: a photo where the demo has one, otherwise a soft gradient with an icon */
export const TREATMENT_ART: Partial<Record<string, string>> = {
  "Clear Aligners": "/img/tx-aligners.png",
  "Teeth Cleaning": "/img/tx-cleaning.png",
  "Dental Implants": "/img/tx-implants.png",
  "Teeth Whitening": "/img/tx-whitening.png",
};
export const TREATMENT_ICON: Partial<Record<string, typeof Stethoscope>> = {
  Consultation: Stethoscope,
  "Kids Dentistry": Baby,
  "Smile Design": Smile,
  Veneers: Sparkles,
  "Gum Treatment": HeartPulse,
  Braces: Grid2x2,
};
const TREATMENTS = SERVICES.filter((s) => s !== "Consultation");

/** One-tap filters, shown as chips before the drop-down ones */
const QUICK: [key: string, value: string, label: string][] = [
  ["available", "today", "Available today"],
  ["gender", "female", "Woman dentist"],
  ["fee", "500", "Up to ₹500"],
];

export const chip = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[13.5px] shadow-sm";
export const chipOff = "border-line bg-[var(--surface-elevated)] text-ink-2 hover:text-ink";
export const chipOn = "border-[rgb(var(--accent-rgb)/0.6)] bg-[rgb(var(--accent-rgb)/0.15)] text-ink";

/** /dentists */
type Results = { key: string; r: SearchResult; items: ProviderCard[] };
export function DentistSearch({ first }: { first: Results | null }) {
  const params = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const key = params.toString();
  const f = parseFilters(params);
  const hasLocation = f.lat !== undefined && f.lng !== undefined;

  // the search boxes follow the URL (Back, shared links) and are applied on submit
  const [q, setQ] = useState(f.q ?? "");
  const [loc, setLoc] = useState(f.loc ?? "");
  const [seenKey, setSeenKey] = useState(key);
  if (key !== seenKey) {
    setSeenKey(key);
    setQ(f.q ?? "");
    setLoc(f.loc ?? "");
  }

  const [res, setRes] = useState<Results | null>(first);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [locOpen, setLocOpen] = useState(false);
  // the dentist previewed in the right margin (very wide screens); `shown` keeps the content while it slides away
  const [preview, setPreview] = useState<string | null>(null);
  const [shown, setShown] = useState<ProviderProfile | null>(null);
  // every result's full profile, loaded with the results, so a tap opens the preview at once
  const profiles = useRef(new Map<string, ProviderProfile>());
  const toggle = useCallback((id: string) => {
    setPreview((cur) => (cur === id ? null : id));
    const hit = profiles.current.get(id);
    if (hit) setShown(hit);
    else getProvider(id).then((x) => x && (profiles.current.set(id, x), setShown(x)));
  }, []);
  useEffect(() => {
    if (!preview) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPreview(null);
    const narrow = () => !matchMedia(WIDE).matches && !matchMedia(PHONE).matches && setPreview(null);
    window.addEventListener("keydown", esc);
    window.addEventListener("resize", narrow);
    return () => (window.removeEventListener("keydown", esc), window.removeEventListener("resize", narrow));
  }, [preview]);
  const circles = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let live = true;
    const q = new URLSearchParams(key);
    searchProviders({ ...parseFilters(q), page: 1 }).then(
      (r) => {
        if (!live) return;
        setRes({ key, r, items: r.items });
        // the demo loads every mini profile up front; the backend's are fetched when one is opened (its per-visitor
        // limit is 120 profiles a minute, and 20 results a page would use that up in a few searches)
        if (DEMO_MODE) for (const d of [...r.items, ...r.sponsored]) if (!profiles.current.has(d.id)) getProvider(d.id).then((x) => x && profiles.current.set(d.id, x));
        setErr(null);
        // counts only: never the search words or the concern
        track("dentist_search", { filters: [...q.keys()].filter((k) => k !== "lat" && k !== "lng").length, near_me: q.has("lat"), results: r.total });
      },
      () => live && setErr("Search isn't working right now. Please try again."),
    );
    return () => {
      live = false;
    };
  }, [key]);

  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    router.replace(p.size ? `/dentists?${p}` : "/dentists", { scroll: false });
  };
  /** typing or picking a place replaces "near me" */
  const placePatch = (where: string): Record<string, string | null> => (where ? { lat: null, lng: null, within: null, sort: f.sort === "distance" ? null : (f.sort ?? null) } : {});
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const where = loc.trim();
    noteSearch(me?.id ?? null, q);
    setLocOpen(false);
    set({ q: q.trim() || null, loc: where || null, ...placePatch(where) });
  };
  const pickPlace = (where: string) => {
    setLoc(where);
    setLocOpen(false);
    set({ loc: where, ...placePatch(where) });
  };
  const locate = () => {
    setGeoErr(null);
    setLocOpen(false);
    if (!navigator.geolocation) return setGeoErr("This browser can't share your location. Type your city or area instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        // ~100 m is plenty for "near me" and keeps the URL from carrying an exact position
        set({ lat: pos.coords.latitude.toFixed(3), lng: pos.coords.longitude.toFixed(3), loc: null, sort: "distance" });
      },
      () => {
        setLocating(false);
        setGeoErr("Couldn't get your location. Type your city or area instead.");
      },
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };
  const stopLocation = () => set({ lat: null, lng: null, within: null, sort: null });
  const more = async () => {
    if (!res) return;
    const r = await searchProviders({ ...f, page: res.r.page + 1 });
    // positions count from the first page's search, which is the one the backend logs
    setRes({ ...res, r: { ...r, sponsored: res.r.sponsored, searchId: res.r.searchId }, items: [...res.items, ...r.items] });
  };

  const loading = !res || res.key !== key;
  const active = FILTERS.filter((x) => params.get(x.key) && x.key !== "sort");
  const where = f.loc ? ` in ${f.loc}` : hasLocation ? " near you" : "";
  const places = PLACES.filter((p) => p.toLowerCase().includes(loc.trim().toLowerCase())).slice(0, 8);
  const tabLabel = WHEN_TABS.find(([v]) => v === (f.available ?? ""))?.[1] ?? "All dentists";

  const fields = (
    <div className="grid gap-3 sm:grid-cols-2">
      {FILTERS.map((x) => {
        const off = x.needsLocation && !hasLocation;
        return (
          <Field key={x.key} label={x.label} hint={off ? "Use your location first" : undefined}>
            <select className={fieldCls} value={params.get(x.key) ?? ""} disabled={off} onChange={(e) => set({ [x.key]: e.target.value || null })}>
              {x.options.map(([v, l]) => (
                <option key={v} value={v} disabled={v === "distance" && !hasLocation}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        );
      })}
    </div>
  );

  return (
    <div
      className={`mx-auto grid w-full max-w-[1240px] grid-cols-[minmax(0,1fr)] gap-6 transition-[padding] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
        preview ? "min-[115rem]:pr-[88px]" : ""
      }`}
    >
      {/* both open on the tap itself; until the dentist's details are in, they show a skeleton */}
      <DentistPreview open={!!preview} p={preview && shown?.id === preview ? shown : null} last={shown} onClose={() => setPreview(null)} />
      <DentistSheet open={!!preview} p={preview && shown?.id === preview ? shown : null} last={shown} onClose={() => setPreview(null)} />
      <div className="find-top grid grid-cols-[minmax(0,1fr)] gap-4 lg:flex lg:items-stretch">
      <div className="jewel-light jewel relative grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-center gap-5 lg:pr-[250px]">
        {/* clipped by its own box: the list of places may hang below the panel */}
        <div aria-hidden className="light-only pointer-events-none absolute inset-0 hidden overflow-hidden rounded-[28px] lg:block">
          {/* eslint-disable-next-line @next/next/no-img-element -- already sized, optimised WebP */}
          <img src="/models/stills/hero-sitting.webp?v=2" alt="" decoding="async" className="jewel-mascot absolute -right-[92px] bottom-0 h-[230px] w-auto max-w-none" />
        </div>
        <div className="relative">
          <h1 className="text-[length:calc(clamp(28px,4vw,48px)*var(--hs))] font-medium leading-[1.06] tracking-[-0.035em] text-ink">Find a dentist</h1>
          <p className="mt-1 text-[14.5px] text-ink-3">Search by problem, treatment, dentist or clinic. Suggestions are based on what you search for; they are not a diagnosis.</p>
        </div>

        {/* one bar: where | what */}
        <form
          onSubmit={submit}
          role="search"
          className="jewel-white relative flex flex-col rounded-2xl border border-line bg-[var(--surface-elevated)] shadow-[0_6px_28px_var(--shadow)] sm:h-14 sm:flex-row sm:items-center"
        >
          <div
            className="relative flex h-14 items-center gap-2 border-b border-line px-4 sm:h-full sm:w-[36%] sm:border-b-0 sm:border-r"
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setLocOpen(false)}
            onKeyDown={(e) => e.key === "Escape" && setLocOpen(false)}
          >
            <MapPin className="size-5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
            <label className="min-w-0 flex-1">
              <span className="sr-only">City or area</span>
              <input
                className="h-12 w-full bg-transparent text-[length:calc(15px*var(--ts))] text-ink outline-none placeholder:text-ink-3"
                value={loc}
                onChange={(e) => (setLoc(e.target.value), setLocOpen(true))}
                onFocus={() => setLocOpen(true)}
                placeholder={hasLocation ? "Near your location" : "City or area"}
                autoComplete="address-level2"
                maxLength={60}
                role="combobox"
                aria-expanded={locOpen}
                aria-controls="fmd-places"
                aria-autocomplete="list"
              />
            </label>
            <button type="button" onClick={() => setLocOpen((o) => !o)} aria-label="Show places" className="text-ink-3 hover:text-ink">
              <ChevronDown className={`size-5 transition-transform ${locOpen ? "rotate-180" : ""}`} strokeWidth={1.75} />
            </button>
            {locOpen && (
              <ul id="fmd-places" className="fmd-enter absolute inset-x-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-xl border border-line bg-[var(--surface-elevated)] py-1.5 shadow-[0_12px_40px_var(--shadow)]">
                <li>
                  <button type="button" onClick={locate} disabled={locating} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[var(--surface-glass)]">
                    {locating ? <LoaderCircle className="mt-0.5 size-5 animate-spin text-[var(--accent)]" strokeWidth={1.75} /> : <LocateFixed className="mt-0.5 size-5 text-[var(--accent)]" strokeWidth={1.75} />}
                    <span>
                      <span className="block text-[14.5px] font-medium text-[var(--accent)]">Use my location</span>
                      <span className="block text-[12.5px] text-ink-3">Using your device&apos;s GPS</span>
                    </span>
                  </button>
                </li>
                {places.map((p) => (
                  <li key={p} className="border-t border-line">
                    <button type="button" onClick={() => pickPlace(p)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[14.5px] text-ink hover:bg-[var(--surface-glass)]">
                      <MapPin className="size-4 text-ink-3" strokeWidth={1.75} /> {p}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="flex h-14 min-w-0 flex-1 items-center gap-3 px-4 sm:h-full">
            <span className="sr-only">Problem, treatment, dentist or clinic</span>
            <SearchIcon className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
            {DEMO_MODE ? (
              <input className="h-12 w-full bg-transparent text-[length:calc(15px*var(--ts))] text-ink outline-none placeholder:text-ink-3" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. bleeding gums, braces, Dr. Iyer" maxLength={80} />
            ) : (
              <SuggestInput
                className="h-12 w-full bg-transparent text-[length:calc(15px*var(--ts))] text-ink outline-none placeholder:text-ink-3"
                value={q}
                onChange={setQ}
                placeholder="e.g. bleeding gums, braces, Dr. Iyer"
                onPick={(s) => {
                  // a dentist opens their profile; anything else runs that search (the backend reads its own words)
                  if (s.public_id) return router.push(`/dentists/${s.public_id}`);
                  const text = s.params.q ?? s.label;
                  setQ(text);
                  noteSearch(me?.id ?? null, text);
                  set({ q: text });
                }}
              />
            )}
          </label>
          <div className="px-2 pb-2 sm:pb-0">
            <Button type="submit" className="w-full sm:w-auto">
              Search
            </Button>
          </div>
        </form>
        {geoErr && <Notice kind="error">{geoErr}</Notice>}
        {hasLocation && (
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
            <LocateFixed className="size-3.5" strokeWidth={1.75} /> Showing dentists near your location.
            <button type="button" onClick={stopLocation} className="font-medium text-ink underline underline-offset-4">
              Stop using it
            </button>
          </p>
        )}
      </div>
      <NextVisit userId={me?.id} />
      </div>

      {/* tabs */}
      <div role="tablist" aria-label="When" className="flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none] sm:gap-10">
        {WHEN_TABS.map(([v, label, Icon]) => {
          const on = (f.available ?? "") === v;
          return (
            <button key={label} role="tab" aria-selected={on} onClick={() => set({ available: v || null })} className={`-mb-px flex shrink-0 items-center gap-3 border-b-2 pb-3 pt-1 ${on ? "border-[var(--accent)]" : "border-transparent"}`}>
              <span className={`grid size-12 place-items-center rounded-full transition-colors sm:size-14 ${on ? "bg-[rgb(var(--accent-rgb)/0.2)] text-[var(--accent)]" : "bg-[var(--surface-glass)] text-ink-3"}`}>
                <Icon className="size-6" strokeWidth={1.5} />
              </span>
              <span className={`text-[length:calc(16px*var(--ts))] sm:text-[length:calc(18px*var(--hs))] ${on ? "font-semibold text-[var(--accent)]" : "text-ink-3"}`}>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8 min-[115rem]:grid-cols-[minmax(0,1fr)]">
        {/* treatments: a row of big circles on smaller screens, a sidebar on desktop, and on very wide screens a sidebar in the empty left margin */}
        <aside aria-label="Find by treatment" className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:sticky lg:top-[92px] lg:max-h-[calc(100dvh-110px)] lg:gap-3 lg:overflow-y-auto lg:pr-1 lg:[scrollbar-width:none] min-[115rem]:fixed min-[115rem]:left-5 min-[115rem]:w-[250px]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[length:calc(22px*var(--hs))] font-semibold text-ink sm:text-[length:calc(26px*var(--hs))] lg:text-[length:calc(18px*var(--hs))]">Find by treatment</h2>
            <div className="hidden gap-2 sm:flex lg:hidden">
              {([-1, 1] as const).map((d) => (
                <button key={d} type="button" aria-label={d < 0 ? "Scroll left" : "Scroll right"} onClick={() => circles.current?.scrollBy({ left: d * 480, behavior: "smooth" })} className="grid size-9 place-items-center rounded-full border border-line bg-[var(--surface-elevated)] text-ink hover:bg-[var(--surface-glass)]">
                  {d < 0 ? <ChevronLeft className="size-5" strokeWidth={1.75} /> : <ChevronRight className="size-5" strokeWidth={1.75} />}
                </button>
              ))}
            </div>
          </div>
          <ul ref={circles} className="-mx-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto scroll-smooth px-4 py-2 [scrollbar-width:none] sm:mx-0 sm:gap-8 sm:px-2 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0 lg:py-0">
            {[null, ...TREATMENTS].map((t) => {
              const on = (f.service ?? null) === t;
              const art = t && TREATMENT_ART[t];
              const Icon = t ? (TREATMENT_ICON[t] ?? Sparkles) : Stethoscope;
              return (
                <li key={t ?? "all"} className="shrink-0 snap-start">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ service: t && !on ? t : null })}
                    className={`group grid w-[84px] justify-items-center gap-2 text-center sm:w-36 sm:gap-2.5 lg:flex lg:w-full lg:items-center lg:gap-3 lg:rounded-xl lg:px-2 lg:py-1.5 lg:text-left ${on ? "lg:bg-[rgb(var(--accent-rgb)/0.15)]" : "lg:hover:bg-[var(--surface-glass)]"}`}
                  >
                    <span
                      className={`relative grid size-[76px] shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br ${coverOf(t ?? "All")} to-[var(--surface-elevated)] ring-offset-[3px] ring-offset-[var(--background)] transition-shadow sm:ring-offset-4 sm:size-36 lg:size-11 lg:ring-offset-2 ${on ? "ring-2 ring-[var(--accent)]" : ""}`}
                    >
                      {art ? (
                        <Image src={art} alt="" fill sizes="(min-width: 1024px) 44px, 144px" className="object-cover transition-transform duration-500 group-hover:scale-110" />
                      ) : (
                        <Icon className="size-8 text-ink transition-transform duration-500 group-hover:scale-110 sm:size-12 lg:size-5" strokeWidth={1.5} />
                      )}
                    </span>
                    <span className={`text-[12.5px] leading-tight sm:text-[length:calc(16px*var(--ts))] sm:leading-normal lg:text-[14.5px] ${on ? "font-semibold text-[var(--accent)]" : "font-medium text-ink-2 group-hover:text-ink"}`}>{t ?? "All treatments"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          {/* chips: every filter, one tap away */}
          <div className="sticky top-[84px] z-20 -mx-3 bg-[color-mix(in_srgb,var(--background)_85%,transparent)] px-3 py-2 backdrop-blur sm:-mx-5 sm:px-5 lg:mx-0 lg:px-0">
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
              <button type="button" onClick={() => setSheet(true)} className={`${chip} ${active.length ? chipOn : chipOff}`}>
                <SlidersHorizontal className="size-4" strokeWidth={1.75} /> Filters
                {active.length > 0 && <span className="grid size-5 place-items-center rounded-full bg-[color-mix(in_srgb,var(--accent)_78%,black)] text-[11px] font-semibold text-white">{active.length}</span>}
              </button>
              <button type="button" onClick={hasLocation ? stopLocation : locate} disabled={locating} aria-pressed={hasLocation} className={`${chip} ${hasLocation ? chipOn : chipOff}`}>
                {locating ? <LoaderCircle className="size-4 animate-spin" strokeWidth={1.75} /> : <LocateFixed className="size-4" strokeWidth={1.75} />} Near me
                {hasLocation && <X className="size-3.5" strokeWidth={2} />}
              </button>
              {QUICK.map(([k, v, label]) => {
                const on = params.get(k) === v;
                return (
                  <button key={k + v} type="button" aria-pressed={on} onClick={() => set({ [k]: on ? null : v })} className={`${chip} ${on ? chipOn : chipOff}`}>
                    {label}
                    {on && <X className="size-3.5" strokeWidth={2} />}
                  </button>
                );
              })}
              {FILTERS.map((x) => {
                const v = params.get(x.key) ?? "";
                if (QUICK.some(([k, qv]) => k === x.key && qv === v && v)) return null; // already shown as a quick chip
                const off = x.needsLocation && !hasLocation;
                const shown = x.options.find(([o]) => o === v)?.[1];
                return (
                  <span key={x.key} className={`${chip} relative ${v ? chipOn : chipOff} ${off ? "opacity-50" : ""}`}>
                    {v && x.key !== "sort" ? shown : x.key === "sort" ? `Sort: ${shown ?? "Recommended"}` : x.label}
                    <ChevronDown className="size-3.5" strokeWidth={2} />
                    {/* the real control: a native select over the chip, so it works with keyboards and screen readers */}
                    <select aria-label={x.label} value={v} disabled={off} onChange={(e) => set({ [x.key]: e.target.value || null })} className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed [&>option]:bg-[var(--surface)]">
                      {x.options.map(([o, l]) => (
                        <option key={o} value={o} disabled={o === "distance" && !hasLocation}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </span>
                );
              })}
              {(active.length > 0 || f.q || f.loc || hasLocation) && (
                <button type="button" onClick={() => router.replace("/dentists", { scroll: false })} className="shrink-0 px-2 text-[13.5px] font-medium text-[var(--accent)] hover:text-[var(--headline-accent)]">
                  Clear all
                </button>
              )}
            </div>
            {active.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {active.map((x) => (
                  <button key={x.key} type="button" onClick={() => set({ [x.key]: null })} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[rgb(var(--accent-rgb)/0.5)] bg-[var(--accent-soft)] px-3 text-[12.5px] text-ink">
                    {x.options.find(([v]) => v === params.get(x.key))?.[1] ?? params.get(x.key)}
                    <X className="size-3.5" strokeWidth={2} />
                    <span className="sr-only">Remove filter</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[length:calc(22px*var(--hs))] font-semibold text-ink sm:text-[length:calc(26px*var(--hs))]">
              {tabLabel === "All dentists" ? "Dentists" : `Dentists ${tabLabel.toLowerCase()}`}
              {where}
            </h2>
            <p aria-live="polite" className="text-[13.5px] text-ink-3">
              {res && !loading ? `${res.r.total} ${res.r.total === 1 ? "dentist" : "dentists"}${where}` : "Searching…"}
            </p>
          </div>

          {err && <Notice kind="error">{err}</Notice>}

          {loading && !err ? (
            <DentistCardsSkeleton />
          ) : res && res.r.total === 0 ? (
            <Panel className="grid justify-items-start gap-3 p-6">
              <h2 className="text-[length:calc(17px*var(--ts))] font-medium text-ink">No dentists match{where} yet</h2>
              <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink-2">
                {res.r.suggestions.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="secondary" onClick={() => router.replace("/dentists", { scroll: false })}>
                  Clear filters
                </Button>
                <ButtonLink href="/concierge" variant="secondary">
                  Ask FMD Edge to help
                </ButtonLink>
              </div>
            </Panel>
          ) : (
            res && (
              <div key={key} className="fmd-enter grid grid-cols-[minmax(0,1fr)] gap-6">
                {res.r.sponsored.length > 0 && (
                  <section aria-label="Sponsored" className="grid grid-cols-[minmax(0,1fr)] gap-2">
                    <p className="text-[12px] uppercase tracking-[0.14em] text-ink-3">Sponsored</p>
                    <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                      {res.r.sponsored.map((p) => (
                        <DentistCard key={p.id} p={p} selected={preview === p.id} onSelect={toggle} />
                      ))}
                    </div>
                  </section>
                )}
                <section aria-label="Results" className="grid gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                  {res.items.map((p, i) => (
                    <DentistCard
                      key={p.id}
                      p={p}
                      selected={preview === p.id}
                      onSelect={toggle}
                      href={res.r.searchId ? `/dentists/${p.id}?sid=${res.r.searchId}&pos=${i + 1}` : undefined}
                    />
                  ))}
                </section>
                <div className="flex flex-wrap items-center justify-center gap-3 text-[13.5px] text-ink-3">
                  <span>
                    Showing {res.items.length} of {res.r.total}
                  </span>
                  {res.items.length < res.r.total && (
                    <Button variant="secondary" size="sm" onClick={more}>
                      Show more
                    </Button>
                  )}
                </div>
              </div>
            )
          )}

          {DEMO_MODE ? (
            <p className="text-[12.5px] text-ink-3">
              Sponsored results are paid placements and are always labelled. Other results are ordered by how well they match your search and whether FMD has verified the
              dentist. All profiles here are demo profiles, not real practitioners.
            </p>
          ) : (
            <p className="text-[12.5px] text-ink-3">
              No dentist can pay to appear higher.{" "}
              <Link href="/dentists/how-results-work" className="font-medium text-[var(--accent)] underline-offset-4 hover:underline">
                How FMD orders results
              </Link>
            </p>
          )}
        </div>
      </div>

      {sheet && (
        <Sheet title="Filters" onClose={() => setSheet(false)}>
          <div className="grid gap-4">
            {fields}
            <Button onClick={() => setSheet(false)}>{res && !loading ? `Show ${res.r.total} ${res.r.total === 1 ? "dentist" : "dentists"}` : "Show results"}</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** The signed-in person's next visit, beside the search panel (light look; nothing when there is none) */
function NextVisit({ userId }: { userId?: string }) {
  const [b, setB] = useState<Booking | null>(null);
  useEffect(() => {
    if (userId && DEMO_MODE) void listBookings(userId).then((l) => setB(l.filter((x) => isUpcoming(x) && x.start).sort((x, y) => x.start! - y.start!)[0] ?? null));
  }, [userId]);
  if (!userId || !b?.start) return null;
  const at = (o: Intl.DateTimeFormatOptions) => new Date(b.start!).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...o });
  return (
    <aside aria-label="Your next visit" className="next-visit light-only card flex shrink-0 flex-col gap-1 !rounded-[28px] p-6 lg:w-[248px]">
      <p className="text-[14.5px] text-ink-3">Your next visit</p>
      <p className="text-[length:calc(30px*var(--hs))] font-medium leading-tight tracking-[-0.03em] text-ink">{at({ weekday: "short", day: "numeric", month: "short" })}</p>
      <p className="text-[length:calc(18px*var(--hs))] font-semibold text-ink">{at({ hour: "numeric", minute: "2-digit" })}</p>
      <p className="text-[14.5px] text-ink-2">{b.dentist.name}</p>
      <ButtonLink href={`/appointments/${b.id}`} className="mt-4 w-full lg:mt-auto">
        View visit
      </ButtonLink>
    </aside>
  );
}

/** `want`, one frame late: a panel that appears already open has nothing to slide from, so it first draws closed */
function useOpenLate(want: boolean) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOpen(want)));
    return () => cancelAnimationFrame(id);
  }, [want]);
  return open;
}

/** A dentist's mini profile: photo, details, consultation fee and the two actions. In the wide-screen panel and the phone's sheet. */
function PreviewContent({ d, onClose, photo = "aspect-[4/3]" }: { d: ProviderProfile; onClose: () => void; photo?: string }) {
  const c = d.clinicDetails;
  return (
    <>
    <div className={`relative ${photo} shrink-0 bg-[var(--surface-elevated)]`}>
      {d.photo ? (
        <Image key={d.id} src={d.photo} unoptimized={d.photo.startsWith("/api/")} alt={`${d.name}${d.demo ? " (demo profile)" : ""}`} fill sizes="340px" className="object-cover object-[center_22%]" />
      ) : (
        <span className="grid size-full place-items-center text-[length:calc(44px*var(--hs))] font-light text-ink-3">{d.name.replace(/^Dr\.?\s*/, "").split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
      <div className="absolute right-3 top-3 flex gap-2">
        <Link href={`/dentists/${d.id}`} aria-label="Open the full profile" title="Open the full profile" className="grid size-9 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/70">
          <Maximize2 className="size-[18px]" strokeWidth={2} />
        </Link>
        <button type="button" onClick={onClose} aria-label="Close preview" title="Close" className="grid size-9 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/70">
          <X className="size-5" strokeWidth={2} />
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 grid gap-0.5 p-4 text-white">
        <p className="flex items-center gap-1.5 text-[length:calc(19px*var(--hs))] font-semibold">
          {d.name}
          {d.verification.status === "verified" && <BadgeCheck className="size-5 text-[var(--accent)]" strokeWidth={2} aria-label="Verified" />}
        </p>
        <p className="text-[13.5px] text-white/80">
          {d.specialty}
          {d.experienceYears ? ` · ${d.experienceYears} yrs experience` : ""}
        </p>
      </div>
    </div>

    <div key={d.id} className="fmd-enter grid min-h-0 auto-rows-max gap-4 overflow-y-auto p-4">
      <div className="flex flex-wrap gap-1.5">
        <VerifiedBadge v={d.verification} />
        {d.sponsored && <SponsoredBadge />}
        {d.demo && <span className="rounded-md bg-ink/[0.08] px-1.5 py-0.5 text-[12px] text-ink-3">Demo</span>}
      </div>
      <dl className="grid gap-2.5 text-[13.5px]">
        {c && (
          <>
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
              <dd className="text-ink-2">
                <span className="font-medium text-ink">{c.name}</span>
                <br />
                {c.address}, {c.city}
              </dd>
            </div>
            <div className="flex items-start gap-2.5">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
              <dd className="text-ink-2">{d.nextAvailable ? `Next: ${when(d.nextAvailable)}` : "Clinic will confirm a time"}</dd>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock3 className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
              <dd className="text-ink-2">{c.hours}</dd>
            </div>
          </>
        )}
        <div className="flex items-start gap-2.5">
          <Languages className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
          <dd className="text-ink-2">{d.languages.join(", ")}</dd>
        </div>
      </dl>
      <p className="line-clamp-4 text-[13.5px] leading-relaxed text-ink-2">{d.bio}</p>
      <div className="grid gap-1.5">
        <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Consultation and treatments</p>
        <ul className="divide-y divide-[var(--border)] rounded-xl border border-line text-[13px]">
          <li className="flex justify-between gap-2 px-3 py-2">
            <span className="text-ink">Consultation</span>
            <span className="text-ink-2">{d.fee ? feeRange(d.fee) : "Confirmed by the clinic"}</span>
          </li>
          {d.serviceFees.slice(0, 4).map((f) => (
            <li key={f.service} className="flex justify-between gap-2 px-3 py-2">
              <span className="truncate text-ink">{f.service}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-[12.5px] text-ink-3">{d.qualifications.join(", ")}</p>
    </div>

    <div className={`grid shrink-0 gap-2 border-t border-line p-3 ${c ? "grid-cols-2" : "grid-cols-1"}`}>
      <Link href={`/dentists/${d.id}`} className="inline-flex h-10 items-center justify-center rounded-xl bg-ink/[0.08] text-[13.5px] font-semibold text-ink hover:bg-ink/[0.12]">
        Full profile
      </Link>
      {c && (
      <Link href={`/book/${d.id}`} className="inline-flex h-10 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--accent)_78%,black)] text-[13.5px] font-semibold text-white hover:bg-[color-mix(in_srgb,var(--accent)_90%,black)]">
        Book
      </Link>
      )}
    </div>
    </>
  );
}

/** The mini profile's shape while the details load: the panel and the sheet open on the tap, never waiting. */
function PreviewSkeleton({ photo = "aspect-[4/3]", onClose }: { photo?: string; onClose: () => void }) {
  const bar = "animate-pulse rounded-md bg-ink/[0.08]";
  return (
    <div aria-busy aria-label="Loading the dentist's details" className="flex min-h-0 flex-1 flex-col">
      <div className={`relative ${photo} shrink-0 animate-pulse bg-ink/[0.06]`}>
        <button type="button" onClick={onClose} aria-label="Close preview" className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/70">
          <X className="size-5" strokeWidth={2} />
        </button>
        <div className="absolute inset-x-0 bottom-0 grid gap-2 p-4">
          <span className={`h-5 w-2/3 ${bar}`} />
          <span className={`h-3.5 w-1/2 ${bar}`} />
        </div>
      </div>
      <div className="grid gap-4 p-4">
        <span className={`h-5 w-24 ${bar}`} />
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="flex items-center gap-2.5">
            <span className={`size-4 shrink-0 ${bar}`} />
            <span className={`h-3.5 ${bar}`} style={{ width: `${[78, 55, 48, 62][i]}%` }} />
          </span>
        ))}
        <span className="grid gap-2">
          <span className={`h-3.5 w-full ${bar}`} />
          <span className={`h-3.5 w-11/12 ${bar}`} />
          <span className={`h-3.5 w-3/4 ${bar}`} />
        </span>
        <span className={`h-28 w-full ${bar}`} />
      </div>
    </div>
  );
}

/** A dentist's mini profile, in the empty right margin of very wide screens; slides in, and away again on close. */
function DentistPreview({ open: want, p, last, onClose }: { open: boolean; p: ProviderProfile | null; last: ProviderProfile | null; onClose: () => void }) {
  const open = useOpenLate(want);
  // open: this dentist, or a skeleton until they load; closing: the last one, while it slides away
  const d = want ? p : (p ?? last);
  if (!want && !d) return null;
  return (
    <aside
      aria-label={d ? `${d.name}, preview` : "Dentist preview"}
      aria-hidden={!open}
      inert={!open}
      className={`fixed right-5 top-[92px] z-30 hidden max-h-[calc(100dvh-110px)] w-[340px] flex-col overflow-hidden rounded-2xl border border-line bg-[var(--surface)] shadow-[0_16px_50px_var(--shadow)] transition-[opacity,translate] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none min-[115rem]:flex ${
        open ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-8 opacity-0"
      }`}
    >
      {d ? <PreviewContent d={d} onClose={onClose} /> : <PreviewSkeleton onClose={onClose} />}
    </aside>
  );
}

/**
 * On phones, the same mini profile as a sheet that rises from the bottom over 2/3 of the screen (LinkedIn's profile
 * preview), slowly and smoothly: a grab handle,
 * drag it down (or tap outside, or Esc) to close.
 */
function DentistSheet({ open: want, p, last, onClose }: { open: boolean; p: ProviderProfile | null; last: ProviderProfile | null; onClose: () => void }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const open = useOpenLate(want);
  useEffect(() => {
    if (!open || !matchMedia(PHONE).matches) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [open]);
  const d = want ? p : (p ?? last);
  if (!want && !d) return null;
  const down = (e: React.PointerEvent) => {
    start.current = e.clientY;
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  // down: follows the finger, closes past 110px; up: grows with the finger, past 70px fills the screen and opens the page
  const move = (e: React.PointerEvent) => start.current !== null && setDrag(Math.max(-window.innerHeight * 0.33, e.clientY - start.current));
  const expand = () => {
    if (!d) return; // still loading: nothing to open yet
    setExpanded(true);
    setTimeout(() => {
      router.push(`/dentists/${d.id}`);
    }, 480);
  };
  const up = () => {
    if (drag > 110) onClose();
    else if (drag < -70) expand();
    start.current = null;
    setDragging(false);
    setDrag(0);
  };
  const grow = expanded ? null : Math.max(0, -drag);
  return (
    <div className="md:hidden" aria-hidden={!open} inert={!open}>
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className={`fixed inset-0 z-[60] bg-black/60 backdrop-blur-[2px] transition-opacity duration-[700ms] ease-out ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <section
        role="dialog"
        aria-modal={open}
        aria-label={d ? `${d.name}, preview` : "Dentist preview"}
        style={{
          translate: open ? `0 ${Math.max(0, drag)}px` : "0 100%",
          height: grow === null ? "100dvh" : `calc(67dvh + ${grow}px)`,
          borderRadius: expanded ? 0 : undefined,
          transitionDuration: dragging ? "0ms" : expanded ? "480ms" : undefined,
        }}
        className="fixed inset-x-0 bottom-0 z-[61] flex flex-col overflow-hidden rounded-t-[28px] border-t border-line-strong bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] shadow-[0_-20px_60px_var(--shadow)] transition-[translate,height,border-radius] duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[translate,height] motion-reduce:transition-none"
      >
        {/* the grab handle: drag down to close, up to open the full profile */}
        <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="grid shrink-0 cursor-grab touch-none place-items-center py-2.5 active:cursor-grabbing">
          <span className="h-1.5 w-11 rounded-full bg-white/25" />
          <span className={`mt-1 text-[11px] text-ink-3 transition-opacity ${drag < -20 ? "opacity-100" : "opacity-0"}`}>{drag < -70 ? "Release to open the profile" : "Pull up for the full profile"}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {d ? (
            <PreviewContent d={d} onClose={onClose} photo="mx-3 aspect-[16/10] overflow-hidden rounded-2xl" />
          ) : (
            <PreviewSkeleton onClose={onClose} photo="mx-3 aspect-[16/10] overflow-hidden rounded-2xl" />
          )}
        </div>
      </section>
    </div>
  );
}

/** Verification as the card's rating-style badge: solid green when FMD has checked the dentist. */
function VerifiedBadge({ v }: { v: ProviderCard["verification"] }) {
  if (v.status === "verified")
    return (
      <span title={v.checks || "Checked by FMD"} className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[12.5px] font-semibold text-white">
        Verified <BadgeCheck className="size-3.5" strokeWidth={2.25} />
      </span>
    );
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--surface-glass)] px-1.5 py-0.5 text-[12px] text-ink-3 ring-1 ring-line">
      {v.status === "pending" ? <Clock3 className="size-3.5" strokeWidth={1.75} /> : <ShieldQuestion className="size-3.5" strokeWidth={1.75} />}
      {v.status === "pending" ? "Verification pending" : "Not verified"}
    </span>
  );
}

/** wide enough for the preview panel in the right margin (the treatments sidebar takes the left one) */
const WIDE = "(min-width: 115rem)";
/** phones: the preview rises from the bottom instead */
const PHONE = "(max-width: 767px)";

/** memo: tapping one card re-renders only the cards whose selection changed, not the whole list */
export const DentistCard = memo(function DentistCard({
  p,
  selected = false,
  onSelect,
  href = `/dentists/${p.id}`,
}: {
  p: ProviderCard;
  selected?: boolean;
  onSelect?: (id: string) => void;
  /** the profile link; from a backend search it carries ?sid=&pos= so the opening is counted */
  href?: string;
}) {
  const extra = p.services.filter((s) => s !== "Consultation");
  const router = useRouter();
  // on very wide screens one click opens a preview beside the results (another closes it), on phones a sheet from the
  // bottom; a double click opens the page
  const open = (e: React.MouseEvent) => {
    if (onSelect && (matchMedia(WIDE).matches || matchMedia(PHONE).matches)) {
      e.preventDefault();
      onSelect(p.id);
    }
  };
  return (
    <section
      className={`group relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 rounded-3xl p-3 transition-[background-color,box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:bg-[var(--surface-elevated)] hover:shadow-[0_10px_36px_var(--shadow)] ${
        selected ? "bg-[var(--surface-elevated)] ring-2 ring-[rgb(var(--accent-rgb)/0.7)]" : ""
      }`}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[var(--surface-elevated)]">
        {p.photo ? (
          <Image src={p.photo} unoptimized={p.photo.startsWith("/api/")} alt={`${p.name}${p.demo ? " (demo profile)" : ""}`} fill sizes="(min-width: 1280px) 340px, (min-width: 640px) 45vw, 92vw" className="object-cover object-[center_22%] transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <span className={`grid size-full place-items-center bg-gradient-to-br ${coverOf(p.specialty)} to-transparent text-[length:calc(48px*var(--hs))] font-light text-ink-2`}>{p.name.replace(/^Dr\.?\s*/, "").split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent" />
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {p.sponsored && (
            <span className="rounded-full bg-black/60 backdrop-blur">
              <SponsoredBadge />
            </span>
          )}
          {p.demo && <span className="rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur">Demo</span>}
        </div>
        {/* the offer-style banner: when they can see you */}
        {p.clinic && (
        <span className="absolute bottom-3 left-0 flex items-center gap-1.5 rounded-r-md bg-[color-mix(in_srgb,var(--accent)_78%,black)] py-1 pl-2.5 pr-3 text-[12.5px] font-semibold text-white">
          {p.nextAvailable ? (
            <>
              <CalendarClock className="size-3.5" strokeWidth={2} /> Next: {when(p.nextAvailable)}
            </>
          ) : (
            <>
              <Clock3 className="size-3.5" strokeWidth={2} /> Clinic will confirm a time
            </>
          )}
        </span>
        )}
        {(p.distanceKm !== null || p.experienceYears) && (
          <span className="absolute bottom-3 right-3 rounded-md bg-white px-2 py-0.5 text-[12px] font-semibold text-black">
            {p.distanceKm !== null ? `${p.distanceKm} km` : `${p.experienceYears} yrs`}
          </span>
        )}
      </div>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 px-1">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-[length:calc(17px*var(--ts))] font-semibold text-ink">
            {/* the whole card opens the profile */}
            <Link href={href} onClick={open} onDoubleClick={() => onSelect && router.push(href)} aria-label={`View profile: ${p.name}`} aria-pressed={onSelect ? selected : undefined} className="after:absolute after:inset-0 after:rounded-3xl after:content-['']">
              {p.name}
            </Link>
          </h2>
          <VerifiedBadge v={p.verification} />
        </div>
        <div className="flex items-center justify-between gap-3 text-[14px] text-ink-3">
          <span className="min-w-0 truncate">
            {p.specialty}
            {p.experienceYears ? ` · ${p.experienceYears} yrs experience` : ""}
          </span>
          {(p.fee || p.clinic) && <span className="shrink-0 text-ink-2">{p.fee ? `${feeRange(p.fee)} consultation` : "Fee confirmed by the clinic"}</span>}
        </div>
        <div className="flex items-center justify-between gap-3 text-[13.5px] text-ink-3">
          {p.clinic ? (
            <span className="flex min-w-0 items-center gap-1">
              <MapPin className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">
                {p.clinic.name} · {p.clinic.area}, {p.clinic.city}
              </span>
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-1">
              <BadgeCheck className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{p.verification.checks}</span>
            </span>
          )}
          {p.distanceKm !== null && <span className="shrink-0">{p.distanceKm} km away</span>}
        </div>
        <p className="flex items-center gap-1 text-[13px] text-ink-3">
          <Languages className="size-3.5 shrink-0" strokeWidth={1.75} />
          <span className="truncate">{p.languages.join(", ")}</span>
        </p>
        <div className="flex items-center justify-between gap-3 border-t border-dashed border-line pt-2 text-[13px]">
          <span className="min-w-0 truncate text-ink-3">
            {extra.slice(0, 3).join(" · ")}
            {extra.length > 3 && ` · +${extra.length - 3} more`}
          </span>
          <span aria-hidden className="shrink-0 font-medium text-[var(--accent)] group-hover:underline">
            View profile ›
          </span>
        </div>
      </div>
    </section>
  );
});
