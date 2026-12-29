import type { Filters } from "@/sample/providers";

/** /dentists: the URL's filters. Used by the server for the first page of results and by the page itself. */
const num = (v: string | null) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined);
export function parseFilters(p: URLSearchParams): Filters {
  const pick = <T extends string>(v: string | null, ok: readonly T[]) => (v && (ok as readonly string[]).includes(v) ? (v as T) : undefined);
  return {
    q: p.get("q") ?? undefined,
    loc: p.get("loc") ?? undefined,
    lat: num(p.get("lat")),
    lng: num(p.get("lng")),
    within: num(p.get("within")),
    specialty: p.get("specialty") ?? undefined,
    service: p.get("service") ?? undefined,
    language: p.get("language") ?? undefined,
    available: pick(p.get("available"), ["now", "today", "week"]),
    fee_max: num(p.get("fee")),
    gender: pick(p.get("gender"), ["female", "male"]),
    sort: pick(p.get("sort"), ["relevance", "distance", "soonest"]),
  };
}
