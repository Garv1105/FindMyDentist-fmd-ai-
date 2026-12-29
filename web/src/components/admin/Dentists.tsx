"use client";

import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import Link from "@/components/Link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { admin, type DentistDetail, type DentistSummary, type Moderation } from "@/lib/adminApi";
import type { Item } from "@/lib/dentistApi";
import { STATUS } from "./Case";
import { eventLabel, when } from "./Queue";

const VERIFIED: Record<string, [string, Tone]> = { verified: ["Verified", "ok"], pending: ["In review", "accent"], unverified: ["Not verified", "muted"], rejected: ["Not approved", "bad"] };
const state = (d: DentistSummary): [string, Tone] => (!d.active ? ["Deactivated", "bad"] : d.suspended ? ["Suspended", "warn"] : VERIFIED[d.verification_status] ?? [d.verification_status, "muted"]);

/** Admin > Dentists: search by FMD Dentist ID, name, mobile or registration number. */
export function Dentists() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const [rows, setRows] = useState<{ q: string; list: DentistSummary[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    admin.dentists(q || undefined).then((list) => setRows({ q, list }), (e: Error) => setErr(e.message));
  }, [q]);
  return (
    <div className="grid grid-cols-1 gap-5">
      <header>
        <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">Dentists</h1>
        <p className="text-[14.5px] text-ink-3">Hide what breaks FMD&apos;s rules, suspend a profile, or deactivate an account. Every action is recorded and the dentist is told.</p>
      </header>
      <form
        role="search"
        className="relative max-w-[560px]"
        onSubmit={(e) => {
          e.preventDefault();
          router.replace(text.trim() ? `/admin/dentists?q=${encodeURIComponent(text.trim())}` : "/admin/dentists", { scroll: false });
        }}
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
        <input className={`${fieldCls} h-11 pl-10`} value={text} onChange={(e) => setText(e.target.value)} placeholder="FMD-D-…, name, mobile or registration no." aria-label="Search dentists" />
      </form>
      {err && <Notice kind="error">{err}</Notice>}
      {!rows || rows.q !== q ? (
        <div className="h-[240px] animate-pulse rounded-3xl border border-line bg-[var(--surface)]" aria-busy />
      ) : rows.list.length === 0 ? (
        <Panel className="p-8 text-center text-[length:calc(15px*var(--ts))] text-ink-2">{q ? `No dentist matches “${q}”.` : "No dentists yet."}</Panel>
      ) : (
        <Panel as="section" className="divide-y divide-[var(--border)] p-0">
          {rows.list.map((d) => {
            const [label, tone] = state(d);
            return (
              <Link key={d.user_id} href={`/admin/dentists/${d.user_id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 hover:bg-[var(--surface-glass)] sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{d.name}</span>
                  <span className="block text-[13.5px] text-ink-3">{[d.public_id, d.council_name, d.registration_no, d.phone].filter(Boolean).join(" · ")}</span>
                </span>
                <Tag tone={tone}>{label}</Tag>
                <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden />
              </Link>
            );
          })}
        </Panel>
      )}
    </div>
  );
}

type Ask = { title: string; label: string; act: (reason: string) => Promise<DentistDetail> };

/** One dentist: their profile as FMD holds it, what patients see, and moderation. */
export function DentistAdmin() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<DentistDetail | null>(null);
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    admin.dentist(id).then(setD, (e: Error) => setErr(e.message));
  }, [id]);
  if (err && !d) return <Notice kind="error">{err}</Notice>;
  if (!d) return <div className="h-[420px] animate-pulse rounded-3xl border border-line bg-[var(--surface)]" aria-busy />;
  const [label, tone] = state(d);
  const p = d.profile;
  const quick = async (fn: () => Promise<DentistDetail>) => {
    setErr("");
    try {
      setD(await fn());
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const moderate = (action: Moderation, title: string) => setAsk({ title, label: "Reason (the dentist sees it)", act: (r) => admin.moderate(d.user_id, action, r) });
  const sections: [string, Item[]][] = [
    ["Areas of practice", p.practice_areas],
    ["Treatments", p.treatments],
    ["Experience", p.experience],
    ["Awards", p.awards],
    ["Memberships", p.memberships],
  ];

  return (
    <div className="grid grid-cols-1 gap-5">
      <Link href="/admin/dentists" className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-[var(--accent)] hover:underline">
        <ArrowLeft className="size-4" strokeWidth={1.9} /> Dentists
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2.5 text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">
            {d.name} <Tag tone={tone}>{label}</Tag>
          </h1>
          <p className="text-[14.5px] text-ink-3">{[d.public_id, d.phone, d.email && `${d.email}${d.email_verified ? "" : " (not confirmed)"}`, d.city, `joined ${when(d.joined_at)}`].filter(Boolean).join(" · ")}</p>
          {d.suspended && d.suspended_reason && <p className="mt-1 text-[14px] text-[var(--tone-warn)]">Suspended: {d.suspended_reason}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {d.active &&
            (d.suspended ? (
              <Button variant="secondary" size="sm" onClick={() => moderate("reinstate", "Reinstate the profile")}>
                Reinstate
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => moderate("suspend", "Suspend the profile (hidden from patients; sign-in kept)")}>
                Suspend
              </Button>
            ))}
          {d.active ? (
            <Button variant="secondary" size="sm" onClick={() => moderate("deactivate", "Deactivate the account (signed out, sign-in blocked)")}>
              Deactivate
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => moderate("reactivate", "Reactivate the account")}>
              Reactivate
            </Button>
          )}
        </div>
      </header>
      {err && <Notice kind="error">{err}</Notice>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <Panel as="section" className="grid gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[length:calc(16px*var(--ts))] font-medium text-ink">About</h2>
              {p.about &&
                (p.about_hidden_reason ? (
                  <Button size="sm" variant="secondary" onClick={() => quick(() => admin.unhidePart(d.user_id, "about"))}>
                    Show again
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setAsk({ title: "Hide the About text", label: "Reason (the dentist sees it)", act: (r) => admin.hidePart(d.user_id, "about", r) })}>
                    Hide
                  </Button>
                ))}
            </div>
            {p.about_hidden_reason && <Tag tone="warn">Hidden: {p.about_hidden_reason}</Tag>}
            <p className="whitespace-pre-line text-[14.5px] text-ink-2">{p.about || "Nothing written."}</p>
            {d.has_photo && (
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[14px] text-ink-2">
                Profile photo {p.photo_hidden_reason ? <Tag tone="warn">Hidden: {p.photo_hidden_reason}</Tag> : <Tag tone="muted">Shown</Tag>}
                <span className="flex-1" />
                {p.photo_hidden_reason ? (
                  <Button size="sm" variant="secondary" onClick={() => quick(() => admin.unhidePart(d.user_id, "photo"))}>
                    Show again
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setAsk({ title: "Hide the photo", label: "Reason (the dentist sees it)", act: (r) => admin.hidePart(d.user_id, "photo", r) })}>
                    Hide photo
                  </Button>
                )}
              </div>
            )}
          </Panel>

          {sections.map(([title, items]) =>
            items.length ? (
              <Panel key={title} as="section" className="grid gap-2 p-5">
                <h2 className="text-[length:calc(16px*var(--ts))] font-medium text-ink">{title}</h2>
                <ul className="grid">
                  {items.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-3 border-t border-line py-2.5 first:border-0">
                      <span className="min-w-0 flex-1 text-[14.5px] text-ink">
                        {x.label}
                        {x.organisation ? <span className="text-ink-3"> · {x.organisation}</span> : null}
                        {x.hidden_reason && <span className="block text-[13px] text-[var(--tone-warn)]">Hidden: {x.hidden_reason}</span>}
                      </span>
                      {x.hidden_reason ? (
                        <Button size="sm" variant="secondary" onClick={() => quick(() => admin.unhideItem(d.user_id, x.id))}>
                          Show again
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => setAsk({ title: `Hide “${x.label}”`, label: "Reason (the dentist sees it)", act: (r) => admin.hideItem(d.user_id, x.id, r) })}>
                          Hide
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null,
          )}
        </div>

        <div className="grid gap-5">
          <Panel as="section" className="grid gap-2 p-5 text-[14px]">
            <h2 className="text-[length:calc(16px*var(--ts))] font-medium text-ink">Registration and degrees</h2>
            <p className="text-ink-2">
              {d.council_name ?? "No council"} · {d.registration_no ?? "no number"}
              {p.registration_year ? ` · ${p.registration_year}` : ""}
            </p>
            <ul className="grid gap-1 text-ink-2">
              {p.degrees.map((g) => (
                <li key={g.degree + (g.specialty ?? "")}>
                  {g.degree}
                  {g.specialty ? ` in ${g.specialty}` : ""}, {g.institute}, {g.year}
                </li>
              ))}
            </ul>
            {p.experience_years !== null && <p className="text-ink-3">{p.experience_years} years of experience counted from verified dates</p>}
          </Panel>
          <Panel as="section" className="grid gap-2 p-5 text-[14px]">
            <h2 className="text-[length:calc(16px*var(--ts))] font-medium text-ink">Verification cases</h2>
            {d.cases.length ? (
              d.cases.map((c) => (
                <Link key={c.id} href={`/admin/cases/${c.id}`} className="flex items-center justify-between gap-2 rounded-lg py-1 text-ink-2 hover:text-ink">
                  <span>{when(c.submitted_at)}</span>
                  <Tag tone={STATUS[c.status][1]}>{STATUS[c.status][0]}</Tag>
                </Link>
              ))
            ) : (
              <p className="text-ink-3">None yet.</p>
            )}
          </Panel>
          {d.moderation.length > 0 && (
            <Panel as="section" className="grid gap-2 p-5 text-[13.5px]">
              <h2 className="text-[length:calc(16px*var(--ts))] font-medium text-ink">Moderation history</h2>
              {d.moderation.map((m, i) => (
                <p key={i} className="text-ink-2">
                  <span className="text-ink-3">{when(m.at)}</span> · {eventLabel(m.event)}
                  {m.by ? ` by ${m.by}` : ""}
                  {m.note ? `: ${m.note}` : ""}
                </p>
              ))}
            </Panel>
          )}
        </div>
      </div>

      {ask && <ReasonSheet ask={ask} onClose={() => setAsk(null)} onDone={(x) => (setD(x), setAsk(null))} />}
    </div>
  );
}

function ReasonSheet({ ask, onClose, onDone }: { ask: Ask; onClose: () => void; onDone: (d: DentistDetail) => void }) {
  const [reason, setReason] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={ask.title} onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => onDone(await ask.act(reason.trim())));
        }}
      >
        {err && <Notice kind="error">{err}</Notice>}
        <Field label={ask.label} hint="5 to 300 characters">
          <textarea className={`${fieldCls} h-24 resize-none py-2.5`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required minLength={5} />
        </Field>
        <p className="text-[13px] text-ink-3">Recorded with your name, and emailed to the dentist.</p>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || reason.trim().length < 5}>
            {busy ? "Saving…" : "Confirm"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
