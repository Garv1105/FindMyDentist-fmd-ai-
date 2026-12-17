/**
 * Find a dentist on the FastAPI backend (main-websie: GET /providers, /providers/{public_id}), in the shapes the
 * search and profile screens already use (sample/providers.ts). Used when the demo is off.
 *
 * What the backend doesn't have yet stays empty, and the screens leave it out: clinic and address, fees, distance,
 * next open slot, cover picture. Payment never changes the order there, so nothing is sponsored.
 */
import { fmd } from "./fmd.ts";
import type { components } from "./api/schema";
import type { Filters, ProviderCard, ProviderProfile, SearchResult } from "../sample/providers.ts";

/** ProviderCard in server/app/schemas/providers.py */
type ApiCard = {
  public_id: string;
  name: string;
  photo_url: string | null;
  council_name: string | null;
  degrees: string[];
  specialties: string[];
  experience_years: number | null;
  specialist_years: number | null;
  languages: string[];
  practice_areas: string[];
  reasons: string[];
  new_on_fmd: boolean;
};
type ApiSearch = {
  items: ApiCard[];
  total: number;
  page: number;
  pages: number;
  interpreted_as: string[];
  corrected_query: string | null;
  relax: { drop: string; total: number }[];
  search_id: string | null;
};
/** ProviderDetail: PublicDentistProfile plus photo_url */
type ApiDetail = Omit<ApiCard, "degrees" | "reasons" | "new_on_fmd"> & {
  has_photo: boolean;
  registration_no: string | null;
  registration_year: number | null;
  clinics?: { id: string; name: string; locality: string | null; city: string }[];
  degrees: { degree: "BDS" | "MDS"; specialty: string | null; institute: string; year: number }[];
  about: string | null;
  treatments: string[];
};

const dr = (name: string) => (/^dr\.?\s/i.test(name) ? name : `Dr. ${name}`);
const checks = (council: string | null) => (council ? `Registration verified with ${council}` : "Registration verified by FMD");

/** The backend lists verified dentists only. */
function card(c: Omit<ApiCard, "reasons" | "new_on_fmd" | "degrees">): ProviderCard {
  return {
    id: c.public_id,
    name: dr(c.name),
    photo: c.photo_url ?? "",
    specialty: c.specialties[0] ?? "Dentist",
    experienceYears: c.experience_years,
    languages: c.languages,
    services: c.practice_areas,
    clinic: null,
    distanceKm: null,
    fee: null,
    verification: { status: "verified", checks: checks(c.council_name) },
    sponsored: null,
    nextAvailable: null,
    demo: false,
  };
}

/** ISO codes for the language filter, looked up by name once */
let languages: Promise<{ code: string; name: string }[]> | null = null;
const languageCode = async (name: string) =>
  (await (languages ??= fmd<{ code: string; name: string }[]>("/reference/languages").catch(() => ((languages = null), []))))
    .find((l) => l.name.toLowerCase() === name.toLowerCase())?.code;

const RELAX: Record<string, string> = { q: "your search words", specialty: "the specialty", treatment: "the treatment", language: "the language" };

export async function searchLive(f: Filters): Promise<SearchResult & { searchId: string | null }> {
  // The backend reads specialties, treatments and concerns out of plain words ("orthodontist", "braces"), so the
  // specialty and treatment filters join the search text instead of needing its codes.
  const q = [f.q, f.specialty, f.service].filter(Boolean).join(" ").trim();
  const params = new URLSearchParams();
  if (q) params.set("q", q.slice(0, 200));
  const lang = f.language ? await languageCode(f.language) : undefined;
  if (lang) params.set("language", lang);
  if (f.page && f.page > 1) params.set("page", String(f.page));
  const r = await fmd<ApiSearch>(`/providers?${params}`);
  const suggestions = [
    ...(r.corrected_query ? [`Searched for “${r.corrected_query}”.`] : []),
    ...r.relax.map((x) => `${x.total} ${x.total === 1 ? "dentist matches" : "dentists match"} without ${RELAX[x.drop] ?? x.drop}.`),
  ];
  return { items: r.items.map(card), sponsored: [], total: r.total, page: r.page, pages: r.pages, suggestions, searchId: r.search_id };
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hhmm = (t: string) => t.slice(0, 5);
/** the dentist's first clinic on FMD, as the profile and booking pages show it; null when they list none */
async function clinicLive(id: string): Promise<ProviderProfile["clinicDetails"]> {
  const c = await fmd<components["schemas"]["PublicClinic"]>(`/public/clinics/${id}`).catch(() => null);
  if (!c) return null;
  const address = [c.address_line1, c.address_line2, c.landmark].filter(Boolean).join(", ");
  const days = [...new Set(c.hours.map((h) => `${hhmm(h.opens)}–${hhmm(h.closes)}`))];
  const hours = days.length === 1 ? `${c.hours.map((h) => DAYS[h.weekday] ?? "").join(", ")}: ${days[0]}` : c.hours.map((h) => `${DAYS[h.weekday] ?? ""} ${hhmm(h.opens)}–${hhmm(h.closes)}`).join(" · ");
  const q = c.lat != null && c.lng != null ? `${c.lat},${c.lng}` : encodeURIComponent(`${c.name}, ${address}, ${c.city}`);
  return {
    id: c.id,
    name: c.name,
    area: c.locality ?? "",
    city: c.city,
    address,
    hours: hours || "Hours not listed",
    lat: c.lat ?? 0,
    lng: c.lng ?? 0,
    live: true,
    facilities: c.facilities.map((f) => f.name),
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${q}`,
  };
}

/** `from` records which search result was opened (search logs: no user, session or IP). */
export async function providerLive(id: string, from?: { sid: string; pos: number }): Promise<ProviderProfile | null> {
  const qs = from ? `?sid=${encodeURIComponent(from.sid)}&pos=${from.pos}` : "";
  try {
    const d = await fmd<ApiDetail>(`/providers/${encodeURIComponent(id)}${qs}`);
    return {
      ...card(d),
      // the treatments a dentist lists are what patients search for; areas of practice are broader
      services: [...new Set([...d.treatments, ...d.practice_areas])],
      qualifications: d.degrees.map((g) => [g.specialty ? `${g.degree} (${g.specialty})` : g.degree, g.institute, g.year].join(", ")),
      bio: d.about ?? "",
      claimed: true,
      clinicDetails: d.clinics?.[0] ? await clinicLive(d.clinics[0].id) : null,
      serviceFees: [],
      cover: "",
    };
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}

/** Suggestion in server/app/schemas/providers.py: what to offer while the patient types (GET /providers/suggest) */
export type Suggestion = {
  kind: "specialty" | "concern" | "treatment" | "practice_area" | "dentist";
  label: string;
  hint: string | null;
  params: Record<string, string>;
  public_id: string | null;
};
/** 2 to 60 characters; [] for anything shorter or when the backend can't answer (typing must never error) */
export const suggestLive = (q: string): Promise<Suggestion[]> =>
  q.trim().length < 2 ? Promise.resolve([]) : fmd<Suggestion[]>(`/providers/suggest?q=${encodeURIComponent(q.trim().slice(0, 60))}`).catch(() => []);
