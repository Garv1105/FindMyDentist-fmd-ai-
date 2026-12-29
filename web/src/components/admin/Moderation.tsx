"use client";

import { AlertTriangle, Bot, Clock3, Scale } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { moderation, type ContentReport, type Post } from "@/lib/adminOps";
import { when } from "./Queue";

type Counts = { review: number; reports: number; overdue: number; legal_orders: number };
type ReportOutcome = "no_action" | "post_hidden" | "post_removed" | "comment_removed";

/** Posts waiting for review before they go live, and reports on posts and comments (with legal orders first-class). */
export function Moderation() {
  const [tab, setTab] = useState<"review" | "reports">("review");
  const [counts, setCounts] = useState<Counts | null>(null);
  const [version, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);
  useEffect(() => {
    moderation.counts().then(setCounts, () => undefined);
  }, [version]);
  return (
    <div className="grid grid-cols-1 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[length:calc(26px*var(--hs))] font-semibold tracking-[-0.015em] text-ink">Content</h1>
          <p className="text-[14.5px] text-ink-3">Posts held for review, and reports on what&apos;s already up. Flags are the checker&apos;s reasons to look closer.</p>
        </div>
        <span className="flex gap-2">
          {!!counts?.legal_orders && (
            <Tag tone="bad">
              <Scale className="size-3" strokeWidth={2} /> {counts.legal_orders} legal order{counts.legal_orders === 1 ? "" : "s"}
            </Tag>
          )}
          {!!counts?.overdue && <Tag tone="bad">{counts.overdue} overdue</Tag>}
        </span>
      </header>
      <div role="tablist" aria-label="Moderation" className="flex w-fit gap-1 rounded-full border border-line bg-[var(--surface-glass)] p-1">
        {(
          [
            ["review", "To review", counts?.review],
            ["reports", "Reports", counts?.reports],
          ] as const
        ).map(([t, l, n]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-3.5 py-1.5 text-[14px] ${tab === t ? "bg-[var(--surface-elevated)] font-medium text-ink shadow-[inset_0_0_0_1px_var(--border-strong)]" : "text-ink-3 hover:text-ink"}`}>
            {l}
            {n !== undefined && <span className="ml-1.5 text-ink-3">{n}</span>}
          </button>
        ))}
      </div>
      {tab === "review" ? <ReviewQueue key={version} onChange={bump} /> : <Reports key={version} onChange={bump} />}
    </div>
  );
}

function PostCard({ p, children }: { p: Post; children?: React.ReactNode }) {
  return (
    <Panel as="section" className="grid gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-[length:calc(15px*var(--ts))] font-medium text-ink">
            {p.author.name} <span className="font-normal text-ink-3">@{p.author.handle}</span>
          </span>
          <span className="block text-[13px] text-ink-3">
            {p.kind} · {p.author.subtitle} · sent {when(p.submitted_at)}
            {p.open_reports ? ` · ${p.open_reports} open report${p.open_reports === 1 ? "" : "s"}` : ""}
          </span>
        </span>
        <span className="flex gap-1.5">
          {p.ai_generated && (
            <Tag tone="accent">
              <Bot className="size-3" strokeWidth={2} /> AI-made
            </Tag>
          )}
          <Tag tone="muted">{p.status.replace("_", " ")}</Tag>
        </span>
      </div>
      {p.media.length > 0 && (
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {p.media.map((m) => (
            <a key={m.id} href={moderation.mediaUrl(p.id, m.id, "large")} target="_blank" rel="noreferrer" className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- held media behind the admin session */}
              <img src={moderation.mediaUrl(p.id, m.id)} alt={m.alt_text} className="h-40 w-auto rounded-xl border border-line object-cover" loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {p.caption && <p className="whitespace-pre-line text-[14.5px] text-ink">{p.caption}</p>}
      {(p.hashtags.length > 0 || p.sources.length > 0) && (
        <p className="text-[13px] text-ink-3">
          {p.hashtags.map((h) => `#${h}`).join(" ")}
          {p.sources.length ? ` · sources: ${p.sources.join(", ")}` : ""}
        </p>
      )}
      {p.flags.length > 0 && (
        <ul className="grid gap-1.5 rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_45%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_6%,transparent)] p-3">
          {p.flags.map((f, i) => (
            <li key={i} className="flex items-start gap-2 text-[13.5px] text-ink">
              <AlertTriangle className={`mt-0.5 size-3.5 shrink-0 ${f.level === "block" ? "text-[var(--tone-bad)]" : "text-[var(--tone-warn)]"}`} strokeWidth={2} />
              <span>
                {f.message}
                {f.match ? <span className="text-ink-3"> (&ldquo;{f.match}&rdquo;)</span> : null}
                <span className="block text-[12px] text-ink-3">{f.basis}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {children}
    </Panel>
  );
}

function ReviewQueue({ onChange }: { onChange: () => void }) {
  const [list, setList] = useState<Post[] | null>(null);
  const [err, setErr] = useState("");
  const [rejecting, setRejecting] = useState<Post | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    moderation.review().then(setList, (e: Error) => setErr(e.message));
  }, []);
  const approve = async (p: Post) => {
    setBusy(p.id);
    try {
      await moderation.decide(p.id, { action: "approve", reason: "" });
      setList((l) => l?.filter((x) => x.id !== p.id) ?? l);
      onChange();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  if (err) return <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p>;
  if (!list) return <Panel className="h-[240px] motion-safe:animate-pulse" aria-busy />;
  if (list.length === 0)
    return (
      <Panel className="grid place-items-center p-10 text-center">
        <p className="text-[length:calc(16px*var(--ts))] font-medium text-ink">Nothing to review</p>
        <p className="text-[14px] text-ink-3">Posts the checker holds back show up here before anyone sees them.</p>
      </Panel>
    );
  return (
    <div className="grid grid-cols-1 gap-4">
      {list.map((p) => (
        <PostCard key={p.id} p={p}>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy === p.id} onClick={() => approve(p)}>
              Approve and publish
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setRejecting(p)}>
              Reject
            </Button>
          </div>
        </PostCard>
      ))}
      {rejecting && (
        <ReasonSheet
          title="Reject this post?"
          hint="The author sees this reason and can edit and send it again."
          action="Reject post"
          onClose={() => setRejecting(null)}
          onSave={async (reason) => {
            await moderation.decide(rejecting.id, { action: "reject", reason });
            setList((l) => l?.filter((x) => x.id !== rejecting.id) ?? l);
            setRejecting(null);
            onChange();
          }}
        />
      )}
    </div>
  );
}

const SOURCE = { user: "From a user", email: "By email", legal_order: "Legal order" } as const;
const OUTCOME: [ReportOutcome, string][] = [
  ["no_action", "No action"],
  ["post_hidden", "Hide the post"],
  ["post_removed", "Remove the post"],
  ["comment_removed", "Remove the comment"],
];

function Reports({ onChange }: { onChange: () => void }) {
  const [status, setStatus] = useState<"open" | "resolved">("open");
  const [list, setList] = useState<{ s: string; items: ContentReport[] } | null>(null);
  const [err, setErr] = useState("");
  const [resolving, setResolving] = useState<ContentReport | null>(null);
  useEffect(() => {
    moderation.reports(status).then((items) => setList({ s: status, items }), (e: Error) => setErr(e.message));
  }, [status]);
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex gap-2">
        {(["open", "resolved"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={`rounded-full border px-3.5 py-1.5 text-[14px] ${status === s ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
            {s === "open" ? "Open" : "Resolved"}
          </button>
        ))}
      </div>
      {err && <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p>}
      {!list || list.s !== status ? (
        <Panel className="h-[240px] motion-safe:animate-pulse" aria-busy />
      ) : list.items.length === 0 ? (
        <Panel className="grid place-items-center p-10 text-center">
          <p className="text-[length:calc(16px*var(--ts))] font-medium text-ink">{status === "open" ? "No open reports" : "Nothing resolved yet"}</p>
        </Panel>
      ) : (
        <Panel as="section" className="divide-y divide-[var(--border)] p-0">
          {list.items.map((r) => (
            <div key={r.id} className="grid gap-2 px-4 py-3.5 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[length:calc(15px*var(--ts))] font-medium text-ink">{r.reason_label}</span>
                <Tag tone={r.source === "legal_order" ? "bad" : "muted"}>{SOURCE[r.source]}</Tag>
                {r.overdue && (
                  <Tag tone="bad">
                    <Clock3 className="size-3" strokeWidth={2} /> Overdue
                  </Tag>
                )}
                <span className="ml-auto text-[13px] text-ink-3">{r.status === "open" ? `Due ${when(r.due_at)}` : when(r.created_at)}</span>
              </div>
              <p className="text-[14px] text-ink-2">
                {r.comment_body ? <>Comment: &ldquo;{r.comment_body}&rdquo;</> : r.post_caption ? <>Post: &ldquo;{r.post_caption.slice(0, 160)}&rdquo;</> : "The item was deleted."}
                {r.author ? <span className="text-ink-3"> · by {r.author.name}</span> : null}
              </p>
              {r.message && <p className="text-[13.5px] text-ink-3">Report: {r.message}{r.reference ? ` · ref ${r.reference}` : ""}</p>}
              {r.outcome && <p className="text-[13.5px] text-ink-3">Outcome: {OUTCOME.find((o) => o[0] === r.outcome)?.[1] ?? r.outcome}. {r.resolution_note}</p>}
              {r.status === "open" && (
                <div>
                  <Button size="sm" onClick={() => setResolving(r)}>
                    Resolve
                  </Button>
                </div>
              )}
            </div>
          ))}
        </Panel>
      )}
      {resolving && (
        <ResolveSheet
          r={resolving}
          onClose={() => setResolving(null)}
          onDone={(x) => {
            setList((l) => (l ? { ...l, items: l.items.filter((y) => y.id !== x.id) } : l));
            setResolving(null);
            onChange();
          }}
        />
      )}
    </div>
  );
}

function ResolveSheet({ r, onClose, onDone }: { r: ContentReport; onClose: () => void; onDone: (r: ContentReport) => void }) {
  const options = OUTCOME.filter(([k]) => (r.comment_id ? k === "no_action" || k === "comment_removed" : k !== "comment_removed"));
  const [outcome, setOutcome] = useState<ReportOutcome>("no_action");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <Sheet title={`Resolve: ${r.reason_label}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (note.trim().length < 5) return setErr("Write a short note on what you decided and why.");
          setBusy(true);
          setErr("");
          try {
            onDone(await moderation.resolve(r.id, { outcome, note: note.trim() }));
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Outcome">
          {options.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={outcome === k} onClick={() => setOutcome(k)} className={`rounded-full border px-3.5 py-1.5 text-[14px] ${outcome === k ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {l}
            </button>
          ))}
        </div>
        <Field label="Note" hint={r.source === "legal_order" ? "Kept with the legal order's record" : "Kept on record; the reporter is told the outcome"}>
          <textarea className={`${fieldCls} h-24 py-2.5`} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {err && <p role="alert" className="text-[14px] text-[var(--tone-bad)]">{err}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Resolve"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function ReasonSheet({ title, hint, action, onClose, onSave }: { title: string; hint: string; action: string; onClose: () => void; onSave: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (reason.trim().length < 5) return setErr("Give a reason the author can act on.");
          setBusy(true);
          try {
            await onSave(reason.trim());
          } catch (x) {
            setErr((x as Error).message);
            setBusy(false);
          }
        }}
      >
        <Field label="Reason" hint={hint}>
          <textarea className={`${fieldCls} h-24 py-2.5`} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
        {err && <p role="alert" className="text-[14px] text-[var(--tone-bad)]">{err}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {action}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
