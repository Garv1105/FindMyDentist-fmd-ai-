"use client";

import { Check, FileText, Video } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, ButtonLink, Tag } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { ErrorLine, Loading, useLoad } from "@/components/clinic/patients/live/ui";
import type { S } from "@/lib/api/patients";
import { setup, type DocKind, type Setup, type Verification } from "@/lib/api/setup";
import type { StepProps } from "./LiveSetup";

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const box = "rounded-2xl border px-4 py-3 text-[14px]";
const TONE = {
  ok: "border-[color-mix(in_srgb,var(--tone-ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-ok)_8%,transparent)]",
  warn: "border-[color-mix(in_srgb,var(--tone-warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)]",
  bad: "border-[color-mix(in_srgb,var(--tone-bad)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-bad)_8%,transparent)]",
  info: "border-line bg-[var(--button-secondary)]",
};

/** Getting listed: documents and the clinic video, then FMD's answer. Only an owner sends them. */
export function VerificationStep({ clinicId, isOwner, setup: status }: StepProps & { setup: Setup }) {
  if (!isOwner)
    return (
      <p className="text-[14.5px] text-ink-2">
        {status.listing_status === "listed" ? "Your clinic is verified and listed on FMD." : "An owner or manager sends the clinic's documents to FMD. Once FMD approves them, patients can find the clinic on FMD."}
      </p>
    );
  return <OwnerVerification clinicId={clinicId} />;
}

function Banner({ v }: { v: Verification }) {
  const c = v.case;
  if (v.listing_status === "listed" && (!c || c.status === "approved"))
    return (
      <div className={`${box} ${TONE.ok}`}>
        <p className="font-medium text-ink">Verified and listed.</p>
        <p className="mt-1 text-ink-2">Patients can find your clinic on FMD. If you change the name, phone, GSTIN or address, FMD checks it first; patients see the approved details until then.</p>
      </div>
    );
  if (!c || c.status === "draft") return null;
  const changed = c.reason === "changed";
  const TEXT: Record<Exclude<typeof c.status, "draft">, [string, keyof typeof TONE]> = {
    submitted: [changed ? "FMD is checking your changes. You stay listed with the approved details until then." : "FMD is checking your documents. This usually takes up to 2 working days; we'll email you.", "info"],
    needs_info: ["FMD needs something more from you:", "warn"],
    rejected: [changed ? "FMD couldn't approve your changes. You stay listed with the details approved before:" : "FMD couldn't approve your clinic:", "bad"],
    revoked: ["FMD removed your clinic from its listings:", "bad"],
    approved: ["Approved.", "ok"],
  };
  const [text, tone] = TEXT[c.status];
  return (
    <div className={`${box} ${TONE[tone]}`}>
      <p className="font-medium text-ink">{text}</p>
      {c.reason_label && <p className="mt-1 text-ink-2">{c.reason_label}</p>}
      {c.decision_note && c.decision_note !== c.reason_label && <p className="mt-1 whitespace-pre-wrap text-ink-2">“{c.decision_note}”</p>}
      {(c.status === "rejected" || c.status === "revoked") && v.can_edit_documents && <p className="mt-2 text-ink-2">You can fix this and send your documents again below.</p>}
    </div>
  );
}

/** Where the owner's own dentist check stands, when it isn't finished: it goes to FMD alongside the clinic's documents. */
function OwnerCheck({ v, clinicId }: { v: Verification; clinicId: string }) {
  if (v.owner_status === "verified") return null;
  const who = v.owner_name ?? "The owner";
  const [title, text] = {
    none: ["Add the dentist who owns the clinic.", "FMD verifies a clinic together with its owner, so invite them before you send this."],
    unverified: [`${who}'s dentist check hasn't been sent yet.`, "Send it first. Then FMD can look at the dentist and the clinic together."],
    pending: [`FMD is checking ${who}.`, "You don't have to wait: send the clinic's documents now and FMD checks both. The clinic is approved after the dentist."],
    rejected: [`FMD couldn't verify ${who} yet.`, "See what FMD needs and send the check again."],
  }[v.owner_status ?? "none"];
  return (
    <div role="status" className={`${box} ${v.owner_status === "pending" ? TONE.info : TONE.warn}`}>
      <p className="font-medium text-ink">{title}</p>
      <p className="mt-1 text-ink-2">{text}</p>
      {v.owner_status !== "pending" && (
        <ButtonLink href={`/clinic/register?clinic=${clinicId}&step=dentist`} variant="secondary" size="sm" className="mt-3">
          {v.owner_status === "none" ? "Invite the dentist" : "See the dentist check"}
        </ButtonLink>
      )}
    </div>
  );
}

/**
 * The documents and the video, then sending them. Registering a clinic (register/Register.tsx) shows these as two
 * steps: `part` picks one, and `onChange` tells it when something was added or sent.
 */
export function OwnerVerification({ clinicId, part, onChange }: { clinicId: string; part?: "documents" | "send"; onChange?: () => void }) {
  const load = useLoad(() => setup.verification(clinicId));
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (load.err) return <ErrorLine>{load.err}</ErrorLine>;
  if (!load.data) return <Loading />;
  const v = load.data;
  const open = v.case && ["draft", "needs_info"].includes(v.case.status) ? v.case : null;
  const docs = open?.documents ?? [];

  const act = async (tag: string, fn: () => Promise<Verification | void>) => {
    setErr("");
    setBusy(tag);
    try {
      const next = await fn();
      if (next) load.setData(next);
      else await load.reload();
      onChange?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void act("submit", () => setup.submit(clinicId, { registration_no: String(f.get("registration_no") ?? "").trim() || null, note: String(f.get("note") ?? "").trim() || null }));
  };
  const missing = v.requirements.filter((r) => !r.met);

  return (
    <div className="flex flex-col gap-5">
      <Banner v={v} />
      {part !== "documents" && <OwnerCheck v={v} clinicId={clinicId} />}
      {!part && v.can_edit_documents && !v.profile_ready && (
        <div className={`${box} ${TONE.info}`}>
          <p className="font-medium text-ink">Finish these before sending:</p>
          <ul className="mt-1 list-disc pl-5 text-ink-2">
            {v.missing_steps.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <p className="mt-1 text-[13px] text-ink-3">You can upload documents now and send them once these are done.</p>
        </div>
      )}

      {v.can_edit_documents && (
        <>
          {part !== "send" && <>
          <div>
            <h3 className="text-[15px] font-medium text-ink">Documents FMD needs</h3>
            <p className="mt-1 max-w-[68ch] text-[14px] text-ink-2">
              Clear photos or PDFs, up to 10 MB each, and one short video from the clinic. Only FMD&apos;s verification team sees them.
              {" The dentist's own check covers their ID, so there's no separate one here."}
            </p>
          </div>
          <ul className="flex flex-col rounded-2xl border border-line">
            {v.document_kinds.map((k) => {
              const mine = docs.filter((d) => d.kind === k.code);
              if (k.code === "clinic_video") return <VideoItem key={k.code} clinicId={clinicId} kind={k} video={v.video} current={mine[0]} onChange={(x) => (load.setData(x), onChange?.())} />;
              const alt = v.requirements.some((r) => r.kinds.length > 1 && r.kinds.includes(k.code));
              const altMet = alt && !mine.length && v.requirements.some((r) => r.met && r.kinds.includes(k.code));
              return (
                <li key={k.code} className="flex flex-col gap-2 border-t border-line px-4 py-3.5 first:border-0">
                  <div className="flex flex-wrap items-start gap-3">
                    <Done on={mine.length > 0} />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-medium text-ink">
                        {k.name}
                        {k.required ? alt ? <Tag tone="muted">This or the other</Tag> : <Tag tone="warn">Required</Tag> : <Tag tone="muted">Optional</Tag>}
                        {altMet && <Tag tone="ok">Not needed: you sent the other</Tag>}
                      </p>
                      <p className="text-[13px] text-ink-3">{k.why}</p>
                    </div>
                    <UploadButton
                      label={busy === k.code ? "Uploading…" : mine.length ? "Add another" : "Upload"}
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      disabled={busy !== null}
                      onFile={(file) => void act(k.code, () => setup.addDocument(clinicId, k.code as DocKind, file))}
                    />
                  </div>
                  {mine.length > 0 && (
                    <ul className="ml-8 flex flex-col gap-1">
                      {mine.map((d) => (
                        <li key={d.id} className="flex flex-wrap items-center gap-3 text-[13.5px]">
                          <FileText aria-hidden className="size-4 text-ink-3" strokeWidth={1.75} />
                          <a href={setup.documentUrl(clinicId, d.id)} target="_blank" rel="noreferrer" className="text-ink underline-offset-4 hover:underline">
                            {d.filename}
                          </a>
                          <span className="text-[12.5px] tabular-nums text-ink-3">{size(d.size_bytes)}</span>
                          <button type="button" disabled={busy !== null} onClick={() => void act(d.id, () => setup.removeDocument(clinicId, d.id))} className="text-[12.5px] text-ink-3 hover:text-[var(--tone-bad)]">
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {part === "documents" && <ErrorLine>{err}</ErrorLine>}
          </>}

          {part !== "documents" && <form onSubmit={submit} className="flex flex-col gap-3.5">
            <label className="block">
              <span className="mb-1.5 block text-[13.5px] text-ink-3">
                Registration or licence number <span>(optional, speeds up the check)</span>
              </span>
              <input name="registration_no" maxLength={60} defaultValue={open?.registration_no ?? ""} className={fieldCls} />
            </label>
            <Field label="Anything FMD should know (optional)">
              <textarea name="note" rows={2} maxLength={1000} defaultValue={open?.note ?? ""} className={`${fieldCls} h-auto py-2.5`} />
            </Field>
            <ErrorLine>{err}</ErrorLine>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!v.can_submit || busy !== null}>
                {busy === "submit" ? "Sending…" : v.case?.status === "needs_info" ? "Send again to FMD" : "Send to FMD for verification"}
              </Button>
              {!v.can_submit && <span className="text-[13.5px] text-ink-3">{missing.length ? `Still needed: ${missing.map((r) => r.label).join("; ")}.` : v.profile_ready ? "The dentist's check has to be sent first." : "Finish your clinic's details first."}</span>}
            </div>
            <p className="text-[12.5px] text-ink-3">By sending, you confirm you run this clinic and the documents are genuine. FMD checks documents and the address; it does not certify clinical quality.</p>
          </form>}
        </>
      )}
      {!v.can_edit_documents && <ErrorLine>{err}</ErrorLine>}
    </div>
  );
}

function Done({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${on ? "bg-[color-mix(in_srgb,var(--tone-ok)_16%,transparent)] text-[var(--tone-ok)]" : "border-2 border-line"}`}>
      {on && <Check className="size-3" strokeWidth={2.5} />}
    </span>
  );
}

function UploadButton({ label, accept, disabled, onFile, capture }: { label: string; accept: string; disabled: boolean; onFile: (f: File) => void; capture?: "environment" }) {
  return (
    <label className={`inline-flex h-9 shrink-0 cursor-pointer items-center rounded-full border border-line bg-[var(--button-secondary)] px-4 text-[13px] font-semibold text-ink transition-colors hover:border-line-strong ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      {label}
      <input
        type="file"
        accept={accept}
        capture={capture}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
    </label>
  );
}

/* ---------------- the clinic video ---------------- */

/** a little over the 2 minutes asked for, so a slow walk-through isn't refused */
const MAX_SECONDS = 180;
const BY_EXT: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", "3gp": "video/3gpp", webm: "video/webm" };
const mb = (b: number) => `${Math.round(b / 1024 / 1024)} MB`;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** the phone's type, or a guess from the name when the browser doesn't say (some Androids) */
const videoType = (f: File, ok: string[]) => (ok.includes(f.type) ? f.type : ok.find((t) => t === BY_EXT[f.name.split(".").pop()?.toLowerCase() ?? ""]) ?? null);

/** seconds, or null when the browser can't tell (the server's size limit still applies) */
const duration = (f: File) =>
  new Promise<number | null>((resolve) => {
    const url = URL.createObjectURL(f);
    const v = document.createElement("video");
    const end = (x: number | null) => {
      URL.revokeObjectURL(url);
      resolve(x);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () => end(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => end(null);
    setTimeout(() => end(null), 5000);
    v.src = url;
  });

/** PUT with upload progress; a direct storage link must not carry FMD's cookies, the API's own endpoint needs them */
const put = (t: S["VideoTicket"], file: File, onProgress: (p: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", t.upload_url);
    x.withCredentials = !t.direct;
    for (const [k, v] of Object.entries(t.headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error("The upload was refused. Get a new code and try again.")));
    x.onerror = () => reject(new Error("The upload stopped. Check your connection (Wi-Fi is best for a video) and try again."));
    x.send(file);
  });

/**
 * Get a one-time code, film one take at the clinic following the script, upload. The file goes straight from the phone to
 * storage, so a large video doesn't pass through the API.
 */
function VideoItem({ clinicId, kind, video, current, onChange }: { clinicId: string; kind: S["DocumentKindOption"]; video: S["VideoInstructions"]; current?: S["ClinicDocumentRead"]; onChange: (v: Verification) => void }) {
  const [busy, setBusy] = useState<"code" | "upload" | null>(null);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState("");
  const code = async () => {
    setErr("");
    setBusy("code");
    try {
      onChange(await setup.videoCode(clinicId));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const upload = async (file: File) => {
    setErr("");
    const type = videoType(file, video.content_types);
    if (!type) return setErr("That isn't a video we can take. Upload it as your phone's camera recorded it (MP4 or MOV).");
    if (file.size > video.max_bytes) return setErr(`The video is ${mb(file.size)}; the limit is ${mb(video.max_bytes)}. Record a shorter take, or set the camera to 1080p instead of 4K.`);
    const secs = await duration(file);
    if (secs !== null && secs > MAX_SECONDS) return setErr("The video is longer than 3 minutes. Record one take of about 2 minutes.");
    setBusy("upload");
    setProgress(0);
    try {
      const ticket = await setup.videoStart(clinicId, { content_type: type, size_bytes: file.size });
      await put(ticket, file, setProgress);
      onChange(await setup.videoFinish(clinicId, { key: ticket.key, filename: file.name.slice(0, 200) || "clinic video" }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <li className="flex flex-col gap-3 border-t border-line px-4 py-3.5 first:border-0">
      <div className="flex flex-wrap items-start gap-3">
        <Done on={!!current} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-medium text-ink">
            {kind.name} <Tag tone="warn">Required</Tag>
          </p>
          <p className="text-[13px] text-ink-3">{kind.why}</p>
        </div>
      </div>
      {current && (
        <p className="ml-8 flex flex-wrap items-center gap-3 text-[13.5px]">
          <Video aria-hidden className="size-4 text-ink-3" strokeWidth={1.75} />
          <a href={setup.documentUrl(clinicId, current.id)} target="_blank" rel="noreferrer" className="text-ink underline-offset-4 hover:underline">
            {current.filename}
          </a>
          <span className="text-[12.5px] tabular-nums text-ink-3">
            {mb(current.size_bytes)}
            {current.challenge_code && ` · code ${current.challenge_code}`}
          </span>
        </p>
      )}
      <div className="ml-8 flex flex-col gap-3 rounded-2xl bg-[var(--button-secondary)] p-4">
        {video.code ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="text-[13.5px] text-ink-2">Your code</p>
              <p className="text-[26px] font-semibold tabular-nums tracking-[0.12em] text-ink">
                {video.code.slice(0, 3)} {video.code.slice(3)}
              </p>
              {video.expires_at && <p className="text-[12.5px] text-ink-3">Use it by {when(video.expires_at)}</p>}
            </div>
            <div>
              <p className="text-[14px] font-medium text-ink">At the clinic, film one take of about 2 minutes:</p>
              <ol className="mt-1 list-decimal pl-5 text-[14px] text-ink-2">
                {video.script.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <p className="mt-2 text-[12.5px] text-ink-3">Don&apos;t stop and restart: a cut video can&apos;t be checked. Only FMD&apos;s verification team sees it; patients never do.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <UploadButton label={busy === "upload" ? `Uploading… ${progress}%` : current ? "Upload a new take" : "Record or upload the video"} accept="video/*" capture="environment" disabled={busy !== null} onFile={(f) => void upload(f)} />
              <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => void code()}>
                Get a new code
              </Button>
            </div>
            {busy === "upload" && (
              <div role="progressbar" aria-label="Video upload" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-glass)]">
                <div className="h-full bg-[var(--accent)] transition-[width]" style={{ width: `${progress}%` }} />
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 text-[14px] text-ink-2">{current ? "To record again, get a new code first." : "Get a code when you're at the clinic. It's valid for 24 hours, and you'll say it at the end of the video."}</p>
            <Button size="sm" disabled={busy !== null} onClick={() => void code()}>
              {busy === "code" ? "Getting a code…" : "Get my code"}
            </Button>
          </div>
        )}
        <ErrorLine>{err}</ErrorLine>
      </div>
    </li>
  );
}
