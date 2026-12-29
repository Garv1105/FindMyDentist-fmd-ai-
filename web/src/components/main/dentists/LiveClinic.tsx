"use client";

import { BadgeCheck, CalendarClock, Clock3, ExternalLink, Flag, Languages, MapPin, Phone, UserPlus } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import Link from "@/components/Link";
import { Button, ButtonLink, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { Notice } from "@/components/Page";
import type { components } from "@/lib/api/schema";
import { fmd, fmtPhone, upload } from "@/lib/fmd";
import { useMe } from "@/lib/me";
import { Back, NotFound } from "./common";

type S = components["schemas"];
type Clinic = S["PublicClinic"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};
const istDay = (t = Date.now()) => new Date(t + 5.5 * 3_600_000).toISOString().slice(0, 10);
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const fee = (t: S["TreatmentRead"]) => (t.fee_min == null ? null : t.fee_max && t.fee_max !== t.fee_min ? `${rupees(t.fee_min)} – ${rupees(t.fee_max)}` : `from ${rupees(t.fee_min)}`);

/**
 * A listed clinic on Keshav's backend (GET /public/clinics/{id}): details, photos, hours, treatments with fees, and its
 * dentists with their next free time (GET /public/clinics/{id}/availability). Visits are requested, never booked
 * outright. Dentists can ask to join; anyone signed in can report a problem with the listing.
 */
export function LiveClinic() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const c = useLoad(() => fmd<Clinic>(`/public/clinics/${id}`));
  const avail = useLoad(() => fmd<S["Availability"]>(`/public/clinics/${id}/availability?start=${istDay()}&days=14`));
  const [open, setOpen] = useState<"join" | "report" | null>(null);
  const [note, setNote] = useState("");
  if (c.err) return <NotFound what="clinic" />;
  if (!c.data) return <div className="app-panel h-64 animate-pulse" aria-busy />;
  const d = c.data;
  const address = [d.address_line1, d.address_line2, d.landmark, d.locality].filter(Boolean).join(", ");
  const q = d.lat != null && d.lng != null ? `${d.lat},${d.lng}` : encodeURIComponent(`${d.name}, ${address}, ${d.city}`);
  const next = new Map((avail.data?.times ?? []).map((t) => [t.dentist.public_id, t.next_available]));
  const byDay = DAYS.map((label, i) => [label, d.hours.filter((h) => h.weekday === i).map((h) => `${hm(h.opens)}–${hm(h.closes)}`).join(", ")] as const);

  return (
    <div className="mx-auto grid w-full max-w-[1120px] grid-cols-[minmax(0,1fr)] gap-6">
      <Back />
      {note && <Notice kind="success">{note}</Notice>}

      <header className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {d.logo_dark_url && (
            // eslint-disable-next-line @next/next/no-img-element -- the clinic's own logo from the backend
            <img src={d.logo_dark_url} alt="" className="size-12 rounded-xl object-contain" />
          )}
          <h1 className="text-[length:calc(26px*var(--hs))] font-semibold text-ink sm:text-[length:calc(30px*var(--hs))]">{d.name}</h1>
          {d.verified_at && (
            <Tag tone="ok">
              <BadgeCheck className="size-3.5" strokeWidth={2} /> Verified by FMD
            </Tag>
          )}
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink/[0.06] px-3 text-[13px] font-semibold text-ink-2">
            <CalendarClock aria-hidden className="size-4" strokeWidth={1.9} /> Confirms times by request
          </span>
        </div>
        {d.clinic_type_label && <p className="-mt-2 text-[14px] text-ink-3">{d.clinic_type_label}</p>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[14.5px] text-ink-2">
          <span className="inline-flex items-start gap-2">
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
            {[address, d.city, d.postal_code].filter(Boolean).join(", ")}
          </span>
          <a href={`tel:${d.phone}`} className="inline-flex items-center gap-2 tabular-nums hover:text-ink">
            <Phone aria-hidden className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} /> {fmtPhone(d.phone)}
          </a>
          <a href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg font-medium text-[var(--accent)] hover:underline">
            Open in Google Maps <ExternalLink aria-hidden className="size-3.5" strokeWidth={1.9} />
          </a>
        </div>
        {d.about && <p className="max-w-[70ch] text-[15px] leading-relaxed text-ink-2">{d.about}</p>}
        {d.facilities.length > 0 && (
          <ul aria-label="Facilities" className="flex flex-wrap gap-2">
            {d.facilities.map((x) => (
              <li key={x.code} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-[var(--surface-elevated)] px-3 text-[13.5px] text-ink-2">
                <BadgeCheck aria-hidden className="size-4 text-ink-3" strokeWidth={1.75} /> {x.name}
              </li>
            ))}
          </ul>
        )}
      </header>

      {d.photos.length > 0 && (
        <section aria-label="Photos" className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
          {d.photos.map((p) => (
            <figure key={p.id} className="shrink-0 snap-start">
              {/* eslint-disable-next-line @next/next/no-img-element -- photos served by the backend */}
              <img src={p.url} alt={`${d.name}: ${p.kind_label}`} loading="lazy" className="h-44 w-64 rounded-2xl border border-line object-cover sm:h-52 sm:w-80" />
              <figcaption className="mt-1.5 text-[12.5px] text-ink-3">{p.kind_label}</figcaption>
            </figure>
          ))}
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-6">
          <section aria-labelledby="dentists" className="grid gap-3">
            <h2 id="dentists" className="text-[length:calc(22px*var(--hs))] font-semibold text-ink">
              Dentists here <span className="text-[14px] font-normal text-ink-3">{d.dentists.length}</span>
            </h2>
            {d.dentists.length === 0 ? (
              <p className="text-[14.5px] text-ink-3">No dentists listed yet. Call the clinic to ask for a visit.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {d.dentists.map((x) => {
                  const n = next.get(x.public_id);
                  return (
                    <li key={x.public_id}>
                      <Panel className="flex h-full flex-col gap-3 p-4">
                        <Link href={`/dentists/${x.public_id}`} className="flex items-center gap-3 hover:opacity-90">
                          {x.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element -- the dentist's photo from the backend
                            <img src={x.photo_url} alt="" className="size-14 shrink-0 rounded-full object-cover" />
                          ) : (
                            <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-[17px] font-semibold text-ink">
                              {x.name.replace(/^Dr\.?\s*/i, "").charAt(0)}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block truncate text-[15.5px] font-medium text-ink">{x.name}</span>
                            <span className="block truncate text-[13px] text-ink-3">
                              {[x.specialties.join(", ") || "General dentist", x.experience_years != null && `${x.experience_years} yrs`, x.visiting && "visiting"].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </Link>
                        <p className="text-[13.5px] text-ink-2">{avail.data ? (n ? `Next free: ${when(n)}` : "No free times in the next 2 weeks") : avail.err ? "" : "Checking times…"}</p>
                        <ButtonLink href={`/book/${x.public_id}`} size="sm" className="mt-auto self-start">
                          Request a visit
                        </ButtonLink>
                      </Panel>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {d.treatments.length > 0 && (
            <section aria-labelledby="treatments" className="grid gap-3">
              <h2 id="treatments" className="text-[length:calc(22px*var(--hs))] font-semibold text-ink">
                Treatments and fees
              </h2>
              <Panel className="px-4 sm:px-5">
                <ul>
                  {d.treatments.map((t) => (
                    <li key={t.code} className="flex items-baseline justify-between gap-4 border-t border-line py-3 first:border-0">
                      <span className="text-[14.5px] text-ink">{t.name}</span>
                      <span className="shrink-0 text-[14px] tabular-nums text-ink-2">{fee(t) ?? "Ask the clinic"}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
              <p className="text-[13px] text-ink-3">Fees are the clinic&apos;s estimates. The dentist confirms the cost after checking.</p>
            </section>
          )}
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-[92px]">
          <Panel className="grid gap-3 p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-[16px] font-medium text-ink">
              <Clock3 aria-hidden className="size-4 text-ink-3" strokeWidth={1.75} /> Hours
            </h2>
            <dl className="grid grid-cols-[3rem_1fr] gap-x-3 gap-y-1.5 text-[14px]">
              {byDay.map(([day, hours]) => (
                <div key={day} className="contents">
                  <dt className="text-ink-3">{day}</dt>
                  <dd className={`tabular-nums ${hours ? "text-ink" : "text-ink-3"}`}>{hours || "Closed"}</dd>
                </div>
              ))}
            </dl>
            {d.emergency_phone && (
              <p className="text-[13.5px] text-ink-2">
                In an emergency: <a href={`tel:${d.emergency_phone}`} className="tabular-nums underline-offset-4 hover:underline">{fmtPhone(d.emergency_phone)}</a>
              </p>
            )}
          </Panel>
          {d.languages.length > 0 && (
            <Panel className="flex items-start gap-2 p-4 text-[14px] text-ink-2 sm:p-5">
              <Languages aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
              Speaks {d.languages.map((l) => l.name).join(", ")}
            </Panel>
          )}
          {d.booking_terms && <Panel className="p-4 text-[13.5px] text-ink-2 sm:p-5">{d.booking_terms}</Panel>}
          <div className="flex flex-wrap gap-2">
            {me ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => (setNote(""), setOpen("join"))}>
                  <UserPlus className="size-4" strokeWidth={1.75} /> I work here
                </Button>
                <Button variant="secondary" size="sm" onClick={() => (setNote(""), setOpen("report"))}>
                  <Flag className="size-4" strokeWidth={1.75} /> Report a problem
                </Button>
              </>
            ) : (
              <p className="text-[13px] text-ink-3">
                <Link href={`/login?next=${encodeURIComponent(`/clinics/${id}`)}`} className="underline-offset-4 hover:underline">
                  Log in
                </Link>{" "}
                to ask to join this clinic or report a problem with this listing.
              </p>
            )}
          </div>
        </aside>
      </div>

      {open === "join" && <JoinSheet clinic={d} onClose={() => setOpen(null)} onDone={() => (setOpen(null), setNote(`Request sent. ${d.name}'s owner will approve or decline it, and you'll get a notification.`))} />}
      {open === "report" && <ReportSheet clinic={d} onClose={() => setOpen(null)} onDone={() => (setOpen(null), setNote("Thanks. FMD will look into it; the listing doesn't change until we have. You'll hear back by notification."))} />}
    </div>
  );
}

/** A verified dentist asks to join (POST /public/clinics/{id}/join-requests); the clinic's owners approve or decline. */
function JoinSheet({ clinic, onClose, onDone }: { clinic: Clinic; onClose: () => void; onDone: () => void }) {
  const [engagement, setEngagement] = useState<"associate" | "consultant">("associate");
  const [note, setNote] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={`Join ${clinic.name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => (await fmd(`/public/clinics/${clinic.id}/join-requests`, { body: { engagement, note: note.trim() || null } }), onDone()));
        }}
      >
        <p className="text-[14px] text-ink-2">For dentists with a verified FMD profile. Once the owner approves, you appear on this clinic&apos;s page and can use its Clinic OS.</p>
        <Field label="You work here as">
          <select className={fieldCls} value={engagement} onChange={(e) => setEngagement(e.target.value as typeof engagement)}>
            <option value="associate">Associate: regularly</option>
            <option value="consultant">Consultant: for some cases</option>
          </select>
        </Field>
        <Field label="Note to the owner (optional)">
          <textarea className={`${fieldCls} h-24 py-3`} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. I see patients here on Tuesdays and Fridays" />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Sending…" : "Send request"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

type Reason = { code: string; label: string; hint: string; needs_proof: boolean };
/** Report a problem with the listing (POST /public/clinics/{id}/reports, multipart); FMD Admin reviews it. */
function ReportSheet({ clinic, onClose, onDone }: { clinic: Clinic; onClose: () => void; onDone: () => void }) {
  const reasons = useLoad(() => fmd<Reason[]>("/clinic-reports/reasons"));
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const { busy, err, run } = useRun();
  const picked = reasons.data?.find((r) => r.code === reason);
  return (
    <Sheet title={`Report a problem with ${clinic.name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => (await upload(`/public/clinics/${clinic.id}/reports`, "POST", { reason, message: message.trim(), ...(file ? { files: file } : {}) }), onDone()));
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13.5px] text-ink-3">What&apos;s wrong?</legend>
          {(reasons.data ?? []).map((r) => (
            <label key={r.code} className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 text-[14px] ${reason === r.code ? "border-[var(--accent)]" : "border-line"}`}>
              <input type="radio" name="reason" value={r.code} checked={reason === r.code} onChange={() => setReason(r.code)} className="mt-1 accent-[var(--accent)]" />
              <span>
                <span className="block text-ink">{r.label}</span>
                <span className="block text-[13px] text-ink-3">{r.hint}</span>
              </span>
            </label>
          ))}
          <ErrorLine>{reasons.err}</ErrorLine>
        </fieldset>
        <Field label="Tell us more">
          <textarea required className={`${fieldCls} h-28 py-3`} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        <Field label={picked?.needs_proof ? "Proof (needed for this)" : "A photo or document (optional)"} hint="For example, a registration certificate or a photo of the closed clinic. One file.">
          <input type="file" accept="image/*,application/pdf" required={picked?.needs_proof} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-[14px] text-ink-2 file:mr-3 file:rounded-full file:border-0 file:bg-[var(--button-secondary)] file:px-4 file:py-2 file:text-ink" />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !reason || message.trim().length < 1}>
            {busy ? "Sending…" : "Send report"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
