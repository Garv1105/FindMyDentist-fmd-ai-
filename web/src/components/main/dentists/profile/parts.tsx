"use client";

import { Building2, LayoutGrid, Star, UserRound } from "lucide-react";
import Link from "@/components/Link";
import { useId, useState, type FormEvent } from "react";
import { Button, ButtonLink, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { Notice } from "@/components/Page";
import { dayLabel, istDate, noonOf, timeLabel } from "@/lib/format";
import type { Me } from "@/lib/fmd";
import { submitClaim, type Claim, type ProviderProfile } from "@/sample/providers";
import { hy } from "../../ProfileHybrid";
import type { DentistView } from "./useDentistProfile";

/** The pieces of /dentists/[id] its layout uses. */

export type ProfileTab = "overview" | "posts" | "reviews" | "clinic";
export const PROFILE_TABS: [ProfileTab, string, typeof LayoutGrid][] = [
  ["overview", "Overview", UserRound],
  ["posts", "Posts", LayoutGrid],
  ["reviews", "Ratings", Star],
  ["clinic", "Clinic", Building2],
];

/** cards and buttons */
export const fbCard = "rounded-xl border border-line bg-[var(--surface)] p-4";

/* ---------------- by the name and under it ---------------- */

/** "Listed by FMD…; is this you?" for dentists who haven't joined */
export function ClaimNote({ v }: { v: DentistView }) {
  if (v.p.claimed) return null;
  return (
    <div className="rounded-2xl border border-line px-5 py-4 text-[15px] leading-relaxed text-ink-2">
      Listed by FMD from public information; this dentist hasn&apos;t joined FMD yet.{" "}
      {v.claim ? (
        <Tag tone="accent">Your claim is being reviewed</Tag>
      ) : (
        <button type="button" onClick={v.startClaim} className="font-medium text-ink underline underline-offset-4">
          Is this you? Claim this profile
        </button>
      )}
    </div>
  );
}

export function NoPosts({ name }: { name: string }) {
  return (
    <div className="grid justify-items-center gap-3 py-14 text-center">
      <span className="grid size-16 place-items-center rounded-3xl bg-[rgb(var(--accent-rgb)/0.15)] text-[var(--accent)]">
        <LayoutGrid className="size-7" strokeWidth={1.5} />
      </span>
      <p className="text-[length:calc(20px*var(--hs))] font-semibold text-ink">No posts yet</p>
      <p className="max-w-[44ch] text-[15px] leading-relaxed text-ink-3">When {name} shares dental tips on FMD, they&apos;ll show up here.</p>
    </div>
  );
}

/* ---------------- open times and claiming ---------------- */

/** The next two days that have open times, to tap straight into booking. */
export function Times({ p, slots }: { p: ProviderProfile; slots: number[] }) {
  const days = [...new Set(slots.map(istDate))].slice(0, 2);
  return (
    <div className="grid gap-4">
      {days.map((d) => (
        <div key={d} className="grid gap-2">
          <h3 className="text-[15px] text-ink-2">{dayLabel(noonOf(d))}</h3>
          <div className="grid grid-cols-3 gap-2">
            {slots
              .filter((t) => istDate(t) === d)
              .slice(0, 6)
              .map((t) => (
                <Link
                  key={t}
                  href={`/book/${p.id}?slot=${t}`}
                  className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-line text-[15px] font-medium tabular-nums text-ink transition-colors hover:border-[var(--accent)] hover:bg-[rgb(var(--accent-rgb)/0.12)] ${hy.focus}`}
                  aria-label={`Request ${dayLabel(t)} at ${timeLabel(t)}`}
                >
                  {timeLabel(t)}
                </Link>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- claim a profile ---------------- */

export function ClaimSheet({ me, p, onClose, onDone }: { me: Me | null; p: ProviderProfile; onClose: () => void; onDone: (c: Claim) => void }) {
  const reg = me?.dentist_profile;
  const [f, setF] = useState({ full_name: me?.full_name ?? "", council: reg?.council ?? "", registration_no: reg?.registration_no ?? "", confirm: false });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileId = useId();

  if (!me)
    return (
      <Sheet title="Claim this profile" onClose={onClose}>
        <div className="grid gap-4">
          <p className="text-[14.5px] text-ink-2">Log in or create an account first, so FMD knows who&apos;s asking.</p>
          <ButtonLink href={`/login?next=${encodeURIComponent(`/dentists/${p.id}`)}`}>Log in to claim</ButtonLink>
        </div>
      </Sheet>
    );

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      onDone(await submitClaim(me.id, p.id, f, file));
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={`Claim ${p.name}'s profile`} onClose={onClose}>
      <form onSubmit={send} className="grid gap-4">
        <p className="text-[14px] text-ink-2">FMD checks your registration before the profile becomes yours. Only FMD&apos;s verification team sees your certificate.</p>
        {err && <Notice kind="error">{err}</Notice>}
        <Field label="Your full name">
          <input className={fieldCls} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} maxLength={200} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Dental council">
            <input className={fieldCls} value={f.council} onChange={(e) => setF({ ...f, council: e.target.value })} maxLength={100} required />
          </Field>
          <Field label="Registration number">
            <input className={fieldCls} value={f.registration_no} onChange={(e) => setF({ ...f, registration_no: e.target.value })} maxLength={50} required />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={fileId}
            className="inline-flex h-9 cursor-pointer items-center rounded-full border border-line bg-[var(--button-secondary)] px-4 text-[13px] font-semibold text-ink hover:border-line-strong focus-within:border-[var(--accent)]"
          >
            {file ? "Replace certificate" : "Upload registration certificate"}
          </label>
          <input id={fileId} type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {file && <span className="break-all text-[13.5px] text-ink-2">{file.name}</span>}
        </div>
        <label className="flex items-start gap-2.5 text-[14px] text-ink">
          <input type="checkbox" checked={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.checked })} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
          I am {p.name}, and the details I&apos;ve given are true.
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Sending…" : "Send claim"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
