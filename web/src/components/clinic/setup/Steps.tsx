"use client";

import { Check, ImagePlus, LocateFixed, Plus, Search } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Button, Chips, Empty, Tag } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { ErrorLine, Loading, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { WeekEditor } from "@/components/clinic/schedule/WeekEditor";
import { account, reference } from "@/lib/fmd";
import type { S } from "@/lib/api/patients";
import { lists, parsePin, setup, type ClinicFull } from "@/lib/api/setup";
import { sessionsOf, shortTime, toWeek, weekProblem, WEEKDAYS, type Week } from "@/lib/api/schedule";
import { StepActions, type StepProps } from "./LiveSetup";

const opt = <span className="text-ink-3"> (optional)</span>;
const legend = "mb-2 text-[13.5px] text-ink-3";
const t = (v: FormDataEntryValue | null) => String(v ?? "").trim();

function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-[13.5px] text-ink-3">{children}</span>;
}

/* ---------------- details ---------------- */

export function Details({ clinicId, profile, canEdit, isOwner, done, skip }: StepProps) {
  const c = profile.clinic;
  const lists_ = useLoad(() => Promise.all([lists.catalog(), lists.languages()]));
  const { busy, err, setErr, run } = useRun();
  const [type, setType] = useState(c.clinic_type ?? "");
  const [facilities, setFacilities] = useState<string[]>(c.facilities);
  const [langs, setLangs] = useState<string[]>(c.languages);
  if (lists_.err) return <ErrorLine>{lists_.err}</ErrorLine>;
  if (!lists_.data) return <Loading />;
  const [catalog, languages] = lists_.data;
  const langOptions = [...new Map([...c.language_options, ...languages].map((l) => [l.code, l.name])).entries()];

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!type) return setErr("Choose what kind of clinic this is.");
    const f = new FormData(e.currentTarget);
    const body: S["ClinicUpdate"] = {
      clinic_type: type as S["ClinicUpdate"]["clinic_type"],
      about: t(f.get("about")) || null,
      booking_terms: t(f.get("booking_terms")) || null,
      emergency_phone: t(f.get("emergency_phone")) || null,
      chairs: t(f.get("chairs")) ? Number(t(f.get("chairs"))) : null,
      facilities,
      languages: langs,
    };
    if (isOwner) Object.assign(body, { name: t(f.get("name")), phone: t(f.get("phone")), email: t(f.get("email")) || null, gstin: t(f.get("gstin")).toUpperCase() || null, hfr_id: t(f.get("hfr_id")).toUpperCase() || null });
    void run(async () => {
      await setup.details(clinicId, body);
      done();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <fieldset disabled={!canEdit} className="flex flex-col gap-6">
        <fieldset>
          <legend className={legend}>What kind of clinic is this?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {catalog.clinic_types.map((o) => (
              <label
                key={o.code}
                className="flex h-12 cursor-pointer items-center gap-3 rounded-2xl border border-line px-4 text-[14.5px] text-ink-2 transition-colors hover:border-line-strong has-checked:border-[color-mix(in_srgb,var(--accent)_55%,transparent)] has-checked:bg-[var(--accent-soft)] has-checked:text-ink"
              >
                <input type="radio" name="clinic_type" value={o.code} checked={type === o.code} onChange={() => setType(o.code)} className="accent-[var(--accent)]" />
                {o.name}
              </label>
            ))}
          </div>
        </fieldset>

        <Logo clinic={c} canEdit={canEdit} />

        {isOwner ? (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Clinic name, as on your signboard">
                <input name="name" required maxLength={200} defaultValue={c.name} className={fieldCls} />
              </Field>
            </div>
            <Field label="Clinic phone">
              <input name="phone" type="tel" inputMode="tel" required defaultValue={c.phone} className={fieldCls} />
            </Field>
            <label className="block">
              <Label>Clinic email{opt}</Label>
              <input name="email" type="email" defaultValue={c.email ?? ""} className={fieldCls} />
            </label>
            <label className="block">
              <Label>GSTIN{opt}</Label>
              <input name="gstin" maxLength={15} pattern="[0-9]{2}[A-Za-z0-9]{13}" title="15 characters, e.g. 23ABCDE1234F1Z5" defaultValue={c.gstin ?? ""} className={`${fieldCls} uppercase`} />
            </label>
            <label className="block">
              <Label>ABDM facility ID (HFR){opt}</Label>
              <input name="hfr_id" maxLength={12} pattern="[Ii][Nn][0-9]{10}" title="12 characters, e.g. IN2310000123" placeholder="IN2310000123" defaultValue={c.hfr_id ?? ""} className={`${fieldCls} uppercase`} />
            </label>
          </div>
        ) : (
          <p className="rounded-2xl bg-[var(--button-secondary)] px-4 py-3 text-[14px] text-ink-2">Only an owner can change the clinic&apos;s name, phone, email, GSTIN and ABDM ID.</p>
        )}

        <div className="grid gap-3.5 sm:grid-cols-[1fr_10rem]">
          <label className="block">
            <Label>About the clinic{opt}</Label>
            <textarea name="about" rows={4} maxLength={1500} defaultValue={c.about ?? ""} placeholder="Family dental clinic in Vijay Nagar since 2012. Evening appointments, child-friendly." className={`${fieldCls} h-auto py-2.5`} />
          </label>
          <label className="block">
            <Label>Dental chairs{opt}</Label>
            <input name="chairs" type="number" min={1} max={200} inputMode="numeric" defaultValue={c.chairs ?? ""} className={`${fieldCls} tabular-nums`} />
          </label>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <Label>Emergency number{opt}</Label>
            <input name="emergency_phone" type="tel" inputMode="tel" defaultValue={c.emergency_phone ?? ""} placeholder="98765 43210" className={fieldCls} />
            <span className="mt-1 block text-[12.5px] text-ink-3">For dental emergencies after hours. Shown on your FMD page and to your patients.</span>
          </label>
          <div>
            <Label>Currency</Label>
            <p className="flex h-11 items-center rounded-2xl border border-line px-3.5 text-[14.5px] text-ink-2">Indian rupee (₹)</p>
            <span className="mt-1 block text-[12.5px] text-ink-3">Bills and fees are in rupees. FMD is India-only for now.</span>
          </div>
        </div>

        <label className="block">
          <Label>Cancellation terms for patients{opt}</Label>
          <textarea name="booking_terms" rows={2} maxLength={500} defaultValue={c.booking_terms ?? ""} placeholder="Please cancel at least 4 hours before." className={`${fieldCls} h-auto py-2.5`} />
          <span className="mt-1 block text-[12.5px] text-ink-3">Patients see this before they request a time, and next to the cancel button.</span>
        </label>

        <Chips label="Facilities (optional)" options={catalog.facilities.map((f) => f.code)} labels={Object.fromEntries(catalog.facilities.map((f) => [f.code, f.name]))} value={facilities} onChange={setFacilities} />
        <Chips
          label="Languages your team speaks with patients (optional)"
          options={langOptions.map(([code]) => code)}
          labels={Object.fromEntries(langOptions)}
          value={langs}
          onChange={(v) => setLangs(v.slice(0, 15))}
        />
      </fieldset>
      <StepActions busy={busy} err={err} canEdit={canEdit} skip={skip} />
    </form>
  );
}

const LOGOS = [
  { key: "light", label: "For light backgrounds", hint: "Your FMD page and Clinic OS", bg: "bg-white" },
  { key: "dark", label: "For dark backgrounds", hint: "Optional: a white or light version", bg: "bg-[#0d1117]" },
] as const;

/** The logo saves as soon as it's picked, separately from the form. */
function Logo({ clinic, canEdit }: { clinic: ClinicFull; canEdit: boolean }) {
  const [urls, setUrls] = useState({ light: clinic.logo_light_url, dark: clinic.logo_dark_url });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const send = async (v: "light" | "dark", file: File | null) => {
    setErr("");
    setBusy(v);
    try {
      const c = file ? await setup.setLogo(clinic.id, v, file) : await setup.removeLogo(clinic.id, v);
      setUrls({ light: c.logo_light_url, dark: c.logo_dark_url });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <fieldset>
      <legend className={legend}>Clinic logo (optional)</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {LOGOS.map((v) => {
          const url = urls[v.key] ?? (v.key === "dark" ? urls.light : null);
          return (
            <div key={v.key} className="flex items-center gap-3 rounded-2xl border border-line p-3">
              <div className={`grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-line ${v.bg}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- members-only image, sent with the session cookie */}
                {url ? <img src={url} alt="" className="max-h-12 max-w-12 object-contain" /> : <ImagePlus className="size-5 text-[#8a94a6]" strokeWidth={1.75} />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] text-ink">{v.label}</p>
                <p className="text-[12.5px] text-ink-3">{v.key === "dark" && !urls.dark && urls.light ? "Using the light one for now" : v.hint}</p>
              </div>
              {canEdit && (
                <div className="flex flex-col items-end gap-1">
                  <label className="inline-flex h-9 cursor-pointer items-center rounded-full border border-line bg-[var(--button-secondary)] px-4 text-[13px] font-semibold text-ink transition-colors hover:border-line-strong has-disabled:opacity-50">
                    {busy === v.key ? "Uploading…" : urls[v.key] ? "Replace" : "Upload"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={busy !== null}
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        e.target.value = "";
                        if (file) void send(v.key, file);
                      }}
                    />
                  </label>
                  {urls[v.key] && (
                    <button type="button" disabled={busy !== null} onClick={() => void send(v.key, null)} className="text-[12.5px] text-ink-3 hover:text-[var(--tone-bad)]">
                      Remove
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2">
        <ErrorLine>{err}</ErrorLine>
      </div>
    </fieldset>
  );
}

/* ---------------- location ---------------- */

type Pin = { lat: number; lng: number };

export function Location({ clinicId, profile, isOwner, done, skip }: StepProps) {
  const c = profile.clinic;
  const states = useLoad(() => reference.states());
  const { busy, err, setErr, run } = useRun();
  const [a, setA] = useState({
    address_line1: c.address_line1 ?? "",
    address_line2: c.address_line2 ?? "",
    landmark: c.landmark ?? "",
    locality: c.locality ?? "",
    city: c.city,
    state: c.state ?? "",
    postal_code: c.postal_code ?? "",
  });
  const [pin, setPin] = useState<Pin | null>(c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : null);
  const [note, setNote] = useState("");
  const [locating, setLocating] = useState(false);
  const set = (k: keyof typeof a) => (e: { target: { value: string } }) => setA((x) => ({ ...x, [k]: e.target.value }));

  if (!isOwner) {
    const line = [c.address_line1, c.address_line2, c.locality, c.city, c.state_name, c.postal_code].filter(Boolean).join(", ");
    return (
      <div className="flex flex-col gap-4 text-[14.5px] text-ink-2">
        <p>Only an owner can set the clinic&apos;s address, because it&apos;s what FMD verifies.</p>
        {line && <p className="text-ink">{line}</p>}
        <StepActions busy={false} err="" canEdit={false} skip={skip} />
      </div>
    );
  }

  /** a full PIN code fills in its city and state (still editable) */
  const onPin = async (v: string) => {
    setA((x) => ({ ...x, postal_code: v }));
    if (!/^\d{6}$/.test(v)) return;
    try {
      const p = await account.pincode(v);
      setA((x) => ({ ...x, city: x.city || p.city, state: p.state ?? x.state, locality: x.locality || p.localities[0] || "" }));
    } catch {
      /* unknown PIN: the user types the rest */
    }
  };
  const locate = () => {
    if (!navigator.geolocation) return setNote("This browser can't share a location. Paste a map link instead.");
    setLocating(true);
    setNote("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPin({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)) });
        setNote("Pin placed where you are. Check it in Google Maps: it should be on your clinic's building.");
        setLocating(false);
      },
      () => {
        setNote("We couldn't get your location. Paste a map link instead.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  const paste = (v: string) => {
    if (!v.trim()) return;
    const p = parsePin(v);
    if (p) {
      setPin(p);
      setNote("Pin placed from your link.");
    } else setNote(/goo\.gl|maps\.app/.test(v) ? "Short links can't be read. Open the link, then copy the full address from the browser bar." : "We couldn't find a location in that. Paste a Google Maps link or “latitude, longitude”.");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!a.address_line1.trim() || !a.city.trim() || !a.state || !/^\d{6}$/.test(a.postal_code)) return setErr("Add the building and street, city, state and a 6-digit PIN code.");
    if (!pin) return setErr("Place the pin on your clinic, so patients see how far you are.");
    void run(async () => {
      await setup.location(clinicId, {
        address_line1: a.address_line1.trim(),
        address_line2: a.address_line2.trim() || null,
        landmark: a.landmark.trim() || null,
        locality: a.locality.trim() || null,
        city: a.city.trim(),
        state: a.state,
        postal_code: a.postal_code,
        lat: pin.lat,
        lng: pin.lng,
      });
      done();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Building, shop number and street">
            <input required maxLength={200} value={a.address_line1} onChange={set("address_line1")} className={fieldCls} autoComplete="address-line1" />
          </Field>
        </div>
        <label className="block">
          <Label>Area or road{opt}</Label>
          <input maxLength={200} value={a.address_line2} onChange={set("address_line2")} className={fieldCls} autoComplete="address-line2" />
        </label>
        <label className="block">
          <Label>Landmark{opt}</Label>
          <input maxLength={120} value={a.landmark} onChange={set("landmark")} placeholder="Opposite City Mall" className={fieldCls} />
        </label>
        <Field label="PIN code" hint="Fills in the city and state">
          <input required inputMode="numeric" maxLength={6} value={a.postal_code} onChange={(e) => void onPin(e.target.value.replace(/\D/g, ""))} className={`${fieldCls} tabular-nums`} autoComplete="postal-code" />
        </Field>
        <Field label="City">
          <input required maxLength={100} value={a.city} onChange={set("city")} className={fieldCls} autoComplete="address-level2" />
        </Field>
        <Field label="State">
          <select required value={a.state} onChange={set("state")} className={fieldCls}>
            <option value="">Choose a state</option>
            {(states.data ?? []).map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <label className="block">
          <Label>Locality patients search for{opt}</Label>
          <input maxLength={100} value={a.locality} onChange={set("locality")} placeholder="Vijay Nagar" className={fieldCls} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-2xl border border-line p-4">
        <legend className="px-1 text-[13.5px] text-ink-3">Map pin</legend>
        <p className="text-[14px] text-ink-2">At the clinic now? Use your location. Otherwise open your clinic in Google Maps and paste the link.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={locate} disabled={locating}>
            <LocateFixed className="size-4" strokeWidth={2} />
            {locating ? "Finding you…" : "I'm at the clinic: use my location"}
          </Button>
        </div>
        <Field label="Or paste a map link, or “latitude, longitude”">
          <input onChange={(e) => paste(e.target.value)} placeholder="https://www.google.com/maps/place/…/@22.7533,75.8937,17z" className={fieldCls} />
        </Field>
        {note && (
          <p role="status" className="text-[13.5px] text-ink-2">
            {note}
          </p>
        )}
        {pin ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-ink-2">
            <Tag tone="ok">Pin placed</Tag>
            <span className="tabular-nums">
              {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
            </span>
            <a href={`https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}`} target="_blank" rel="noreferrer" className="font-medium text-[var(--headline-accent)] underline-offset-4 hover:underline">
              Check it in Google Maps
            </a>
          </p>
        ) : (
          <p className="text-[13.5px] text-ink-3">No pin yet.</p>
        )}
      </fieldset>
      <StepActions busy={busy} err={err} skip={skip} />
    </form>
  );
}

/* ---------------- hours ---------------- */

const day = (from: string, to: string) => ({ from, to, chair: "" });
const PRESETS: { label: string; hint: string; week: () => Week }[] = [
  { label: "Morning and evening", hint: "10–2 and 5–9, Sunday closed", week: () => WEEKDAYS.map((_, i) => (i === 6 ? [] : [day("10:00", "14:00"), day("17:00", "21:00")])) },
  { label: "Full day", hint: "10–7, Sunday closed", week: () => WEEKDAYS.map((_, i) => (i === 6 ? [] : [day("10:00", "19:00")])) },
  { label: "Open 24 hours", hint: "Every day", week: () => WEEKDAYS.map(() => [day("00:00", "23:59")]) },
];
const same = (a: Week, b: Week) => JSON.stringify(a) === JSON.stringify(b);

export function Hours({ clinicId, profile, canEdit, done, skip }: StepProps) {
  const saved = profile.hours.map((h) => ({ weekday: h.weekday, from: h.opens, to: h.closes }));
  const [week, setWeek] = useState<Week>(() => (saved.length ? toWeek(saved) : PRESETS[0].week()));
  const { busy, err, setErr, run } = useRun();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = weekProblem(week);
    if (problem) return setErr(problem);
    void run(async () => {
      await setup.hours(clinicId, sessionsOf(week).map((s) => ({ weekday: s.weekday, opens: s.starts, closes: s.ends })));
      done();
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <fieldset disabled={!canEdit} className="flex flex-col gap-5">
        <div>
          <p className={legend}>{saved.length ? "Replace with a common pattern" : "Start from a common pattern, then adjust"}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {PRESETS.map((p) => {
              const on = same(week, p.week());
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setWeek(p.week())}
                  className={`flex flex-col items-start rounded-2xl border px-4 py-3 text-left transition-colors ${on ? "border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[var(--accent-soft)]" : "border-line hover:border-line-strong"}`}
                >
                  <span className="text-[14.5px] font-medium text-ink">{p.label}</span>
                  <span className="text-[12.5px] text-ink-3">{p.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
        <WeekEditor week={week} onChange={setWeek} />
        <div className="rounded-2xl bg-[var(--button-secondary)] px-4 py-3">
          <p className="mb-2 text-[13px] text-ink-3">Patients will see</p>
          <dl className="grid gap-x-6 gap-y-1 text-[14px] sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-4">
            {week.map((d, i) => (
              <div key={i} className="flex gap-3">
                <dt className="w-10 shrink-0 font-medium text-ink">{WEEKDAYS[i].slice(0, 3)}</dt>
                <dd className={d.length ? "text-ink-2" : "text-ink-3"}>{d.length ? d.map((s) => (s.from === "00:00" && s.to === "23:59" ? "Open 24 hours" : `${shortTime(s.from)} – ${shortTime(s.to)}`)).join(", ") : "Closed"}</dd>
              </div>
            ))}
          </dl>
        </div>
      </fieldset>
      <StepActions busy={busy} err={err} canEdit={canEdit} label="Save hours and continue" skip={skip} />
    </form>
  );
}

/* ---------------- treatments ---------------- */

/** the only fee patients see on FMD; any other cost is explained after the check-up */
const CONSULT = "consultation";
const MAX_TREATMENTS = 80;
const ALL = "All";

export function Treatments({ clinicId, profile, canEdit, done, skip }: StepProps) {
  const catalog = useLoad(() => lists.treatments());
  const { busy, err, setErr, run } = useRun();
  const [picked, setPicked] = useState<string[]>(profile.treatments.map((x) => x.code));
  const consult = profile.treatments.find((x) => x.code === CONSULT);
  const [lo, setLo] = useState(consult?.fee_min?.toString() ?? "");
  const [hi, setHi] = useState(consult?.fee_max?.toString() ?? "");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState(ALL);
  const options = useMemo(() => catalog.data ?? [], [catalog.data]);
  const names = useMemo(() => new Map([...profile.treatments.map((x) => [x.code, x.name] as const), ...options.map((o) => [o.code, o.name] as const)]), [options, profile.treatments]);
  const groups = useMemo(() => [...new Set(options.map((o) => o.group ?? "Other"))], [options]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out = new Map<string, S["CatalogOption"][]>();
    for (const o of options) {
      const g = o.group ?? "Other";
      if (s ? !o.name.toLowerCase().includes(s) : group !== ALL && g !== group) continue;
      out.set(g, [...(out.get(g) ?? []), o]);
    }
    return [...out.entries()];
  }, [options, q, group]);
  if (catalog.err) return <ErrorLine>{catalog.err}</ErrorLine>;
  if (!catalog.data) return <Loading />;

  const toggle = (code: string) => setPicked((p) => (p.includes(code) ? p.filter((x) => x !== code) : p.length < MAX_TREATMENTS ? [...p, code] : p));
  const feeMin = lo.trim() ? Number(lo) : null;
  const feeMax = hi.trim() ? Number(hi) : null;
  const feeText = feeMin == null ? "Ask the clinic" : feeMax != null && feeMax !== feeMin ? `₹${feeMin.toLocaleString("en-IN")} – ₹${feeMax.toLocaleString("en-IN")}` : `₹${feeMin.toLocaleString("en-IN")}`;
  const others = picked.filter((x) => x !== CONSULT);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (feeMin == null && feeMax != null) return setErr("Consultation fee: add the lowest fee too, or clear the highest.");
    if (feeMin != null && feeMax != null && feeMax < feeMin) return setErr("Consultation fee: the highest can't be less than the lowest.");
    // a consultation fee needs the consultation on the list: it's what patients request as a check-up
    const list = feeMin != null && !picked.includes(CONSULT) ? [CONSULT, ...picked] : picked;
    void run(async () => {
      await setup.treatments(clinicId, { treatments: list.map((code) => (code === CONSULT ? { code, fee_min: feeMin, fee_max: feeMax } : { code })) });
      done();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <fieldset disabled={!canEdit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="pick-h" className="flex min-w-0 flex-col gap-3">
          <div>
            <h3 id="pick-h" className="text-[15px] font-medium text-ink">
              Pick what you offer
            </h3>
            <p className="text-[13.5px] text-ink-3">Tap to add. Tap again to remove.</p>
          </div>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={2} />
            <input type="search" aria-label="Search treatments" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, e.g. root canal, braces, cleaning" className={`${fieldCls} pl-10`} />
          </div>
          {!q.trim() && (
            <div className="flex flex-wrap gap-1.5">
              {[ALL, ...groups].map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={g === group}
                  onClick={() => setGroup(g)}
                  className={`h-8 rounded-full px-3 text-[12.5px] font-medium capitalize transition-colors ${g === group ? "bg-[var(--button-primary)] text-[var(--button-primary-fg)]" : "bg-[var(--button-secondary)] text-ink-2 hover:text-ink"}`}
                >
                  {g.toLowerCase()}
                </button>
              ))}
            </div>
          )}
          <div className="flex max-h-[26rem] flex-col gap-4 overflow-y-auto rounded-2xl border border-line p-3 sm:p-4">
            {shown.map(([g, list]) => (
              <div key={g}>
                {(group === ALL || q.trim()) && <p className="mb-2 text-[12.5px] font-medium capitalize text-ink-3">{g.toLowerCase()}</p>}
                <div className="flex flex-wrap gap-2">
                  {list.map((o) => {
                    const on = picked.includes(o.code);
                    return (
                      <button
                        key={o.code}
                        type="button"
                        aria-pressed={on}
                        disabled={!on && picked.length >= MAX_TREATMENTS}
                        onClick={() => toggle(o.code)}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-left text-[13.5px] transition-colors disabled:opacity-50 ${on ? "border-[color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2 hover:border-line-strong hover:text-ink"}`}
                      >
                        {on ? <Check className="size-3.5" strokeWidth={2} /> : <Plus className="size-3.5" strokeWidth={2} />}
                        {o.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {!shown.length && <p className="text-[14px] text-ink-3">No treatment matches “{q.trim()}”.</p>}
          </div>
        </section>

        <section aria-labelledby="fee-h" className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
          <div className="rounded-2xl border border-line p-4">
            <h3 id="fee-h" className="text-[15px] font-medium text-ink">
              Consultation fee
            </h3>
            <p className="mt-1 text-[13.5px] text-ink-2">The only fee patients see on FMD: the first visit and check-up. You explain the cost of any treatment after the check-up.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input aria-label="Consultation fee: lowest, in rupees" inputMode="numeric" value={lo} onChange={(e) => setLo(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="From ₹" className={`${fieldCls} !w-28 tabular-nums`} />
              <span aria-hidden className="text-ink-3">–</span>
              <input aria-label="Consultation fee: highest, in rupees (optional)" inputMode="numeric" value={hi} onChange={(e) => setHi(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="To ₹" className={`${fieldCls} !w-28 tabular-nums`} />
              <span className="text-[13px] text-ink-3">
                Patients see <span className="font-medium text-ink">{feeText}</span>
              </span>
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-medium text-ink">Your treatments</h3>
              <p className="text-[13.5px] text-ink-3">Patients see what you offer, without prices.</p>
            </div>
            {others.length > 0 && <span className="shrink-0 text-[13px] tabular-nums text-ink-3">{others.length} chosen</span>}
          </div>
          {others.length === 0 ? (
            <Empty title="No treatments yet" hint="Pick from the list to add them here." />
          ) : (
            <Chips label="Tap one to remove it" options={others} labels={Object.fromEntries(others.map((x) => [x, names.get(x) ?? x]))} value={others} onChange={(v) => setPicked((p) => p.filter((x) => x === CONSULT || v.includes(x)))} />
          )}
        </section>
      </fieldset>
      <StepActions busy={busy} err={err} canEdit={canEdit} skip={skip} />
    </form>
  );
}
