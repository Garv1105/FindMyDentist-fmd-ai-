/**
 * The "Edit profile" screen's public profile (sample/dentist.ts PublicProfile) on the FastAPI backend:
 *   about, languages        ↔ PATCH /me/dentist-profile/details (language codes)
 *   treatments              ↔ items/treatment (codes from /reference/treatments; anything else as typed)
 *   areas of practice       ↔ items/practice_area
 *   work experience         ↔ items/experience
 *   memberships and awards  ↔ items/membership (+ awards, shown together; saved as memberships)
 *   photo                   ↔ PUT/DELETE /me/photo
 *   education               ↔ read from the verification case's degrees (the verification steps edit them)
 *   years of experience     ← computed by the backend from verified dates (read only)
 * Fees and clinics aren't on the backend yet: they stay empty.
 */
import { account, auth } from "./fmd.ts";
import { dataUrlToFile, dentistProfile, referenceList, verification, type Item, type ItemWrite, type Option } from "./dentistApi.ts";
import type { PublicProfile } from "../sample/dentist.ts";

const byName = (list: Option[], name: string) => list.find((o) => o.name.toLowerCase() === name.trim().toLowerCase());
const byCode = (list: Option[], code: string) => list.find((o) => o.code === code)?.name ?? code;

/** an entry's place in a section: keep the existing id when the same thing is saved again */
const keep = (old: Item[], i: number, match?: (x: Item) => boolean) => (match ? old.find(match) : old[i])?.id;

export async function loadPublicLive(): Promise<PublicProfile> {
  const [me, own, state, languages] = await Promise.all([auth.me(), dentistProfile.get(), verification.state().catch(() => null), referenceList("languages")]);
  const quals = state?.case?.qualifications ?? [];
  return {
    photo: me.photo_url ?? null,
    about: own?.about ?? "",
    years_experience: own?.experience_years ?? null,
    languages: (own?.languages ?? []).map((c) => byCode(languages, c)),
    services: (own?.treatments ?? []).map((t) => t.label),
    areas: (own?.practice_areas ?? []).map((t) => t.label),
    clinics: [],
    fee_min: null,
    fee_max: null,
    education: quals.map((q) => ({ degree: q.degree, specialisation: q.specialty_name ?? "", college: q.university, university: "", year: q.year })),
    experience: (own?.experience ?? []).map((x) => ({
      role: x.title ?? x.label,
      place: x.organisation ?? "",
      city: x.city ?? "",
      from: x.start_year,
      to: x.end_year,
      current: x.end_year === null,
      about: "",
    })),
    memberships: [...(own?.memberships ?? []), ...(own?.awards ?? [])].map((m) => m.label).join("\n"),
  };
}

export async function savePublicLive(prev: PublicProfile, next: PublicProfile): Promise<PublicProfile> {
  const [own, treatments, areas, languages] = await Promise.all([dentistProfile.get(), referenceList("treatments"), referenceList("practice-areas"), referenceList("languages")]);
  if (!own) throw new Error("Save your dental registration first: it creates your dentist profile.");
  // check what the backend would refuse before saving anything, so a save is never half done
  const jobs = next.experience.filter((x) => x.role.trim() || x.place.trim());
  const noStart = jobs.findIndex((x) => x.from === null);
  if (noStart >= 0) throw new Error(`Work experience, entry ${noStart + 1}: add the year you started.`);
  const backwards = jobs.findIndex((x) => !x.current && x.to !== null && x.from !== null && x.to < x.from);
  if (backwards >= 0) throw new Error(`Work experience, entry ${backwards + 1}: the end year is before the start year.`);

  const codes = next.languages.map((n) => byName(languages, n)?.code).filter((c): c is string => !!c);
  await dentistProfile.details(next.about.trim() || null, codes);

  const picked = (names: string[], list: Option[], old: Item[]): ItemWrite[] =>
    names.map((n) => {
      const o = byName(list, n);
      return o ? { id: keep(old, 0, (x) => x.code === o.code), code: o.code } : { id: keep(old, 0, (x) => x.label === n), title: n.trim() };
    });
  await dentistProfile.items("treatment", picked(next.services, treatments, own.treatments));
  await dentistProfile.items("practice_area", picked(next.areas ?? [], areas, own.practice_areas));
  await dentistProfile.items(
    "experience",
    jobs.map((x, i) => ({
        id: keep(own.experience, i),
        title: x.role.trim() || null,
        organisation: x.place.trim() || null,
        city: x.city.trim() || null,
        start_year: x.from,
        end_year: x.current ? null : x.to,
      })),
  );
  if (next.memberships.trim() !== prev.memberships.trim()) {
    const lines = next.memberships.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    await dentistProfile.items("membership", lines.map((title, i) => ({ id: keep(own.memberships, i), title })));
    if (own.awards.length) await dentistProfile.items("award", []); // they're in the memberships text now
  }

  if (next.photo !== prev.photo) {
    if (!next.photo) await account.removePhoto();
    else if (next.photo.startsWith("data:")) await account.setPhoto(await dataUrlToFile(next.photo));
  }
  return loadPublicLive();
}
