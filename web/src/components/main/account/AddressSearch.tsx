"use client";

import { MapPin, Search } from "lucide-react";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { fieldCls } from "@/components/app/Sheet";
import { fmd } from "@/lib/fmd";

export type Place = { address_line1: string | null; address_line2: string | null; locality: string | null; city: string | null; state: string | null; postal_code: string | null; lat: number | null; lng: number | null };
type Hit = { place_id: string; main: string; secondary: string };

/**
 * Address search on Keshav's backend (Google Places through /me/address/places). Shown only when the backend has it
 * switched on (/me/address/search). One session token from the first keystroke to the pick, so Google bills one search.
 */
export function AddressSearch({ onPick }: { onPick: (p: Place) => void }) {
  const [on, setOn] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q.trim());
  const [hits, setHits] = useState<Hit[]>([]);
  const [err, setErr] = useState("");
  const session = useRef("");
  useEffect(() => {
    fmd<{ available: boolean }>("/me/address/search").then((r) => setOn(r.available), () => setOn(false));
  }, []);
  useEffect(() => {
    if (!on || dq.length < 3) return;
    session.current ||= crypto.randomUUID();
    let live = true;
    const t = setTimeout(() => {
      fmd<Hit[]>(`/me/address/places?q=${encodeURIComponent(dq)}&session=${session.current}`).then(
        (r) => live && (setHits(r), setErr("")),
        (e: Error) => live && (setHits([]), setErr(e.message)),
      );
    }, 250);
    return () => ((live = false), clearTimeout(t));
  }, [dq, on]);
  if (!on) return null;
  const pick = (h: Hit) =>
    fmd<Place>(`/me/address/places/${encodeURIComponent(h.place_id)}?session=${session.current}`).then(
      (p) => (onPick(p), setQ(""), setHits([]), (session.current = "")),
      (e: Error) => setErr(e.message),
    );
  return (
    <div className="relative">
      <label className="relative block">
        <span className="sr-only">Search your address</span>
        <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
        <input className={`${fieldCls} pl-11`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your address, or fill it in below" autoComplete="off" role="combobox" aria-expanded={hits.length > 0 && q.trim().length >= 3} aria-controls="addr-hits" />
      </label>
      {hits.length > 0 && q.trim().length >= 3 && (
        <ul id="addr-hits" role="listbox" className="glossy absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-72 overflow-y-auto rounded-2xl p-1.5">
          {hits.map((h) => (
            <li key={h.place_id} role="option" aria-selected={false}>
              <button type="button" onClick={() => void pick(h)} className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-[var(--accent-soft)]">
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
                <span className="min-w-0">
                  <span className="block truncate text-[14.5px] text-ink">{h.main}</span>
                  <span className="block truncate text-[12.5px] text-ink-3">{h.secondary}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {err && <p className="mt-1.5 text-[13px] text-[var(--tone-bad)]">{err}</p>}
    </div>
  );
}
