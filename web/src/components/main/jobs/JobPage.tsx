"use client";

import Image from "next/image";
import Link from "@/components/Link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { Notice } from "@/components/Page";
import { Bookmark, Check, Minus } from "lucide-react";
import { Verified } from "@/components/main/explore/icons";
import { useViewer } from "@/lib/useViewer";
import { canApplyDentistRole, type Viewer } from "@/lib/viewer";
import { apply, fitFor, getProfile, myApplications, profileGaps, replySpeed, STATUS_LABEL, type Application, type ApplicantProfile } from "@/sample/applications";
import { employerById, EQUIPMENT, getJob, JOB_REPORTS, jobState, QUALIFICATIONS, reportJob, SPACES, TYPES, type Job } from "@/sample/jobs";
import { MEDIA } from "@/sample/media";
import { MessagesOff, openThread } from "@/sample/messages";
import { getSaved, toggleSaved } from "@/sample/saved";
import { hy } from "../ProfileHybrid";
import { experience, payText, postedAgo } from "./JobCard";
import { h3Cls, Keys, Points, SummaryTop } from "./Lines";

/** Apply: the career profile as it'll be sent, what's missing, and an optional note. */
function ApplySheet({ j, viewer, onClose, onDone }: { j: Job; viewer: Viewer; onClose: () => void; onDone: (a: Application) => void }) {
  const [p, setP] = useState<ApplicantProfile | null | undefined>(undefined);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getProfile(viewer.id).then(setP);
  }, [viewer.id]);
  const gaps = p === undefined ? [] : profileGaps(p, j.space);
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      onDone(await apply(viewer, j.id, note));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={`Apply: ${j.title}`} onClose={onClose}>
      {p === undefined ? (
        <div className="h-40 animate-pulse rounded-[18px] bg-[var(--background)]" aria-busy />
      ) : (
        <div className="grid gap-4">
          {gaps.length > 0 ? (
            <div className="grid gap-3 rounded-[18px] bg-[var(--accent-soft)] p-4">
              <p className="text-[15px] text-ink">Your career profile needs: {gaps.join(", ")}.</p>
              <ButtonLink href={`/account/career?next=${encodeURIComponent(`/jobs/${j.id}`)}`} size="sm" className="w-fit">
                Finish your profile
              </ButtonLink>
            </div>
          ) : (
            <div className="grid gap-1 rounded-[18px] border border-line p-4">
              <p className="text-[length:calc(15px*var(--ts))] font-bold text-ink">{p!.name}</p>
              <p className="text-[15px] text-ink-2">{p!.headline}</p>
              <p className="text-[14px] text-ink-3">
                {p!.qualifications.join(", ")} · {p!.city} · CV: {p!.cv?.name}
              </p>
              {p!.dentist && (
                <p className="text-[14px] text-ink-3">
                  {p!.dentist.council}, reg. {p!.dentist.registration_no}
                </p>
              )}
              <Link href={`/account/career?next=${encodeURIComponent(`/jobs/${j.id}`)}`} className="mt-1 w-fit text-[14px] font-semibold">
                Edit profile
              </Link>
            </div>
          )}
          <Field label="A note to the employer (optional)">
            <textarea className={`${fieldCls} h-24 resize-y py-2.5`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Why this role, and when you could start." />
          </Field>
          {err && <Notice kind="error">{err}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={send} disabled={busy || gaps.length > 0}>
              {busy ? "Sending…" : "Send application"}
            </Button>
          </div>
          <p className="text-[14px] text-ink-3">The employer sees this profile as it is now. A real employer never asks you to pay to apply.</p>
        </div>
      )}
    </Sheet>
  );
}

function ReportJob({ userId, id, onClose, onDone }: { userId: string | null; id: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState<keyof typeof JOB_REPORTS | "">("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Sheet title="Report this job" onClose={onClose}>
      <div className="grid gap-4">
        {err && <Notice kind="error">{err}</Notice>}
        <fieldset className="grid gap-1.5">
          <legend className="mb-1 text-[14px] text-ink-2">What&apos;s wrong with it?</legend>
          {(Object.entries(JOB_REPORTS) as [keyof typeof JOB_REPORTS, string][]).map(([k, v]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-[15px] text-ink hover:bg-[var(--background)]">
              <input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} className="size-4 accent-[var(--accent)]" />
              {v}
            </label>
          ))}
        </fieldset>
        <Field label={reason === "other" ? "Tell us what's wrong" : "Anything to add? (optional)"}>
          <textarea className={`${fieldCls} h-20 resize-y py-2.5`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => reportJob(userId, id, reason, note).then(onDone, (e: Error) => setErr(e.message))}>Send report</Button>
        </div>
      </div>
    </Sheet>
  );
}

/** Your own career profile against this job. Nobody else sees it. */
function Fit({ j, viewer }: { j: Job; viewer: Viewer | null }) {
  const [p, setP] = useState<ApplicantProfile | null | undefined>(undefined);
  useEffect(() => void (viewer ? getProfile(viewer.id) : Promise.resolve(null)).then(setP), [viewer]);
  if (p === undefined) return <div className="h-24 animate-pulse rounded-xl bg-ink/[0.05]" aria-busy />;
  const next = encodeURIComponent(`/jobs/${j.id}`);
  return (
    <section>
      <h3 className={h3Cls}>Do I fit?</h3>
      {p ? (
        <ul className="mt-2.5 grid gap-2 text-[15px] leading-relaxed text-ink-2">
          {fitFor(j, p).map((x) => (
            <li key={x.text} className="flex gap-2.5">
              {x.ok ? <Check aria-label="Fits:" className="mt-1 size-4 shrink-0 text-[var(--accent)]" strokeWidth={2} /> : <Minus aria-label="Doesn't fit:" className="mt-1 size-4 shrink-0 text-ink-3" strokeWidth={2} />}
              {x.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
          <Link href={viewer ? `/account/career?next=${next}` : `/login?next=${next}`} className="font-medium text-[var(--headline-accent)] hover:underline">
            {viewer ? "Fill in your career profile" : "Log in"}
          </Link>{" "}
          to see how your degree, years and city compare.
        </p>
      )}
    </section>
  );
}

/** One job, summed up the same way everywhere: `job` opens it under its line on the board; without it, /jobs/[id]. */
export function JobPage({ job }: { job?: Job }) {
  const params = useParams<{ id: string }>();
  const id = job?.id ?? params.id;
  const router = useRouter();
  const viewer = useViewer();
  const [j, setJ] = useState<Job | null | undefined>(job);
  const [mine, setMine] = useState<Application | null>(null);
  const [saved, setSaved] = useState(false);
  const [applying, setApplying] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [speed, setSpeed] = useState<string | null>(null);
  const ready = viewer !== undefined;
  const load = useCallback(() => {
    if (!ready) return;
    void getJob(viewer?.id ?? null, id).then((x) => {
      setJ(x);
      if (x) void replySpeed(x.employer.id).then(setSpeed);
    });
    if (viewer) {
      void myApplications(viewer.id).then((as) => setMine(as.find((a) => a.jobId === id) ?? null));
      void getSaved(viewer.id, "job").then((l) => setSaved(l.includes(id)));
    }
  }, [ready, viewer, id]);
  useEffect(load, [load]);

  if (j === undefined) return <div className="card h-[420px] animate-pulse" aria-busy />;
  if (j === null)
    return (
      <div className={`${hy.card} grid justify-items-center gap-4 py-14 text-center`}>
        <p className="text-[length:calc(17px*var(--ts))] font-semibold text-ink">This job isn&apos;t listed any more</p>
        <Link href="/jobs" className={hy.secondary}>
          Browse jobs
        </Link>
      </div>
    );

  const e = j.employer;
  const state = jobState(j);
  const blocked = j.space === "dentist" && viewer && !canApplyDentistRole(viewer);
  const login = () => router.push(`/login?next=${encodeURIComponent(`/jobs/${j.id}`)}`);
  const message = async () => {
    if (!viewer) return login();
    try {
      const t = await openThread(viewer, { id: e.id, name: e.name, avatar: null, kind: e.kind === "company" ? "company" : e.kind === "dentist" ? "dentist" : "clinic", verified: e.verified }, { jobId: j.id });
      router.push(`/messages/${t.id}`);
    } catch (x) {
      setNote(x instanceof MessagesOff ? x.message : "Couldn't open a chat. Try again.");
    }
  };
  const photo = MEDIA[e.photos[0] ?? ""];
  const own = j.equipment?.includes("own_kit");
  const kit = (j.equipment ?? []).filter((k) => k !== "own_kit").map((k) => EQUIPMENT[k]);
  const link = "font-medium text-[var(--headline-accent)] hover:underline";

  const summary = (
    <article aria-label={j.title} className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <SummaryTop
        as={job ? "h2" : "h1"}
        title={j.title}
        by={
          <>
            {e.name} {e.verified ? <Verified size={16} /> : "(not yet checked by FMD)"}
            <span className="text-ink-3">{[j.area, j.city].filter(Boolean).join(", ")}</span>
          </>
        }
      >
        <button type="button" onClick={() => (viewer ? toggleSaved(viewer.id, "job", j.id).then(setSaved) : login())} aria-pressed={saved} className={hy.secondary}>
          <Bookmark aria-hidden className={`size-4 ${saved ? "fill-current text-[var(--accent)]" : ""}`} strokeWidth={1.75} /> {saved ? "Saved" : "Save"}
        </button>
        <button type="button" onClick={message} className={hy.secondary}>
          Message
        </button>
        {!mine && !blocked && state === "active" && (
          <button type="button" onClick={() => (viewer ? setApplying(true) : login())} className={hy.primary}>
            Apply
          </button>
        )}
      </SummaryTop>
      {(mine || blocked || state !== "active" || note) && (
        <p role="status" className="rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-[15px] text-ink">
          {note ??
            (mine ? (
              <>
                You applied. Status: {STATUS_LABEL[mine.status]}.{" "}
                <Link href="/jobs/applications" className={link}>
                  See your applications
                </Link>
              </>
            ) : state !== "active" ? (
              `This job is ${state === "closed" ? "closed" : "no longer open"}. It stays here so saved links still work.`
            ) : (
              <>
                Dentist roles open once FMD has checked your registration.{" "}
                <Link href="/account/dentist" className={link}>
                  Get verified
                </Link>
              </>
            ))}
        </p>
      )}
      <Keys
        rows={[
          ["Pay", payText(j)],
          ["Hours", j.hours ? `${TYPES[j.type]}, ${j.hours}` : TYPES[j.type]],
          ["Experience", experience(j)],
          ["Degree", j.qualification === "Any" ? "Any degree" : [QUALIFICATIONS[j.qualification], j.specialization].filter(Boolean).join(", ")],
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_272px] lg:gap-10">
        <div className="grid content-start gap-6">
          <p className="max-w-[62ch] text-[length:calc(17px*var(--ts))] leading-[1.65] text-ink-2">{j.description}</p>
          <Points title="What you'll do" items={j.day_to_day.filter((x) => x !== "-")} />
          <Points title="What you need" items={own ? [...j.requirements.filter((x) => !/\bkit\b/i.test(x)), EQUIPMENT.own_kit] : j.requirements} />
          <Points title="What you get" items={j.benefits} />
        </div>
        <aside className="grid content-start gap-6">
          <Fit j={j} viewer={viewer ?? null} />
          {kit.length > 0 && <Points title="Equipment there" items={kit} />}
          <section className="grid gap-1.5 text-[15px] leading-relaxed text-ink-2">
            {photo && <Image src={photo.src} alt={photo.alt} width={544} height={272} sizes="(min-width: 1024px) 272px, 100vw" className="mb-1.5 h-[136px] w-full rounded-xl object-cover" />}
            <h3 className={h3Cls}>{e.name}</h3>
            {e.about && <p>{e.about}</p>}
            {speed && <p className="text-ink">{speed}</p>}
            {employerById(e.id) && (
              <Link href={`/jobs/employers/${e.id}`} className={`${link} w-fit`}>
                All jobs here
              </Link>
            )}
          </section>
          <p className="text-[15px] leading-relaxed text-ink-3">
            Posted {postedAgo(j.posted_at).toLowerCase()}. A real employer never asks you to pay to apply.{" "}
            <button type="button" onClick={() => (viewer ? setReporting(true) : login())} className="text-ink-2 underline underline-offset-4 hover:text-ink">
              Report this job
            </button>
            {job && (
              <>
                {" or "}
                <Link href={`/jobs/${j.id}`} className="text-ink-2 underline underline-offset-4 hover:text-ink">
                  open its own page
                </Link>
              </>
            )}
          </p>
        </aside>
      </div>
      {applying && viewer && (
        <ApplySheet
          j={j}
          viewer={viewer}
          onClose={() => setApplying(false)}
          onDone={(a) => {
            setApplying(false);
            setMine(a);
          }}
        />
      )}
      {reporting && <ReportJob userId={viewer?.id ?? null} id={j.id} onClose={() => setReporting(false)} onDone={() => (setReporting(false), setNote("Thanks, FMD's team will review this job."))} />}
    </article>
  );
  if (job) return summary;
  return (
    <div className="mx-auto grid w-full max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-4 pb-10">
      <Link href={j.space === "dentist" ? "/jobs/dentists" : "/jobs/team"} className="flex min-h-11 w-fit items-center text-[15px] font-medium text-ink-2 hover:text-ink">
        ← {SPACES[j.space].title}
      </Link>
      <div className="rounded-2xl border border-line bg-[var(--surface)] px-4 py-6 sm:p-8">{summary}</div>
    </div>
  );
}
