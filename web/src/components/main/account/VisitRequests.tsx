"use client";

import { ArrowLeft, Phone } from "lucide-react";
import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { Button, Empty, Panel, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { fmd, fmtPhone } from "@/lib/fmd";
import { useRequireMe } from "@/lib/me";
import type { components } from "@/lib/api/schema";
import { DEMO_MODE } from "@/toggle";

type VisitRequest = components["schemas"]["VisitRequestRead"];
const STATE: Record<VisitRequest["status"], [Tone, string]> = { requested: ["warn", "New"], accepted: ["ok", "Accepted"], declined: ["muted", "Declined"], expired: ["muted", "Expired"], withdrawn: ["muted", "Withdrawn"] };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * /account/visit-requests: patients who asked a dentist without a connected clinic calendar to see them
 * (GET /me/dentist/visit-requests). The dentist accepts with a time in the reply, or declines; nothing is booked by FMD.
 */
export function VisitRequestsPage() {
  const me = useRequireMe();
  const [items, setItems] = useState<VisitRequest[] | null>(null);
  const [err, setErr] = useState("");
  const [answering, setAnswering] = useState<{ r: VisitRequest; accept: boolean } | null>(null);
  useEffect(() => {
    if (!me || DEMO_MODE) return;
    fmd<VisitRequest[]>("/me/dentist/visit-requests").then(setItems, (e: Error) => setErr(e.message));
  }, [me]);
  if (!me) return <div className="app-panel h-40 animate-pulse" aria-busy />;
  const open = items?.filter((r) => r.status === "requested") ?? [];
  const rest = items?.filter((r) => r.status !== "requested") ?? [];

  return (
    <div className="mx-auto grid w-full max-w-[680px] gap-5">
      <div className="flex items-center gap-2">
        <Link href="/account/settings" aria-label="Back to settings" title="Settings" className="-ml-2 grid size-10 place-items-center rounded-full text-ink hover:bg-[var(--surface-glass)]">
          <ArrowLeft className="size-5" strokeWidth={1.75} />
        </Link>
        <h1 className="text-[length:calc(22px*var(--hs))] font-semibold text-ink">Visit requests</h1>
      </div>
      <p className="-mt-2 text-[14px] text-ink-3">Patients who asked to see you on FMD. Accept with a time that works, or decline. They hear back either way; nothing is booked until you reply.</p>
      {DEMO_MODE ? (
        <Panel className="p-5">
          <Empty title="Visit requests need the FMD server" hint="They show here once FMD is connected." />
        </Panel>
      ) : err ? (
        <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">
          {err}
        </p>
      ) : !items ? (
        <div className="app-panel h-64 animate-pulse" aria-busy />
      ) : items.length === 0 ? (
        <Panel className="p-5">
          <Empty title="No requests yet" hint="When a patient asks to see you, it shows here." />
        </Panel>
      ) : (
        <>
          {open.length > 0 && <List title={`Waiting for you · ${open.length}`} items={open} onAnswer={(r, accept) => setAnswering({ r, accept })} />}
          {rest.length > 0 && <List title="Earlier" items={rest} />}
        </>
      )}
      {answering && (
        <ReplySheet
          r={answering.r}
          accept={answering.accept}
          onClose={() => setAnswering(null)}
          onDone={(x) => {
            setItems((l) => l?.map((y) => (y.id === x.id ? x : y)) ?? l);
            setAnswering(null);
          }}
        />
      )}
    </div>
  );
}

function List({ title, items, onAnswer }: { title: string; items: VisitRequest[]; onAnswer?: (r: VisitRequest, accept: boolean) => void }) {
  return (
    <Panel as="section" className="p-4 sm:p-5">
      <h2 className="mb-1 text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{title}</h2>
      <ul>
        {items.map((r) => {
          const [tone, label] = STATE[r.status];
          return (
            <li key={r.id} className="grid gap-2.5 border-t border-line py-3.5 first:border-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{r.patient_name}</span>
                  <span className="block text-[13.5px] text-ink-3">
                    Wants to come {r.when_label.toLowerCase()} · asked {when(r.created_at)}
                    {r.status === "requested" ? ` · reply by ${when(r.expires_at)}` : ""}
                  </span>
                </span>
                <Tag tone={tone}>{label}</Tag>
              </div>
              {r.note && <p className="rounded-2xl border border-line bg-[var(--surface-glass)] px-3.5 py-2.5 text-[14px] text-ink-2">&ldquo;{r.note}&rdquo;</p>}
              {r.reply && <p className="text-[13.5px] text-ink-3">Your reply: {r.reply}</p>}
              {onAnswer && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => onAnswer(r, true)}>
                    Accept
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => onAnswer(r, false)}>
                    Decline
                  </Button>
                  <a href={`tel:${r.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[14px] text-ink hover:border-[var(--accent)]">
                    <Phone className="size-4" strokeWidth={1.75} /> {fmtPhone(r.phone)}
                  </a>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function ReplySheet({ r, accept, onClose, onDone }: { r: VisitRequest; accept: boolean; onClose: () => void; onDone: (r: VisitRequest) => void }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <Sheet title={accept ? `Accept ${r.patient_name}` : `Decline ${r.patient_name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (accept && reply.trim().length < 3) return setErr("Tell them when and where to come.");
          setBusy(true);
          try {
            onDone(await fmd<VisitRequest>(`/me/dentist/visit-requests/${r.id}/decision`, { method: "POST", body: { accept, reply: reply.trim() || null } }));
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label={accept ? "Your reply" : "Reason (optional)"} hint={accept ? "For example: Tuesday 10:30 am at the Indiranagar clinic. Ask for me at the desk." : "Sent to the patient"}>
          <textarea className={`${fieldCls} h-24 py-2.5`} value={reply} onChange={(e) => setReply(e.target.value)} autoFocus />
        </Field>
        {err && (
          <p role="alert" className="text-[14px] text-[var(--tone-bad)]">
            {err}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Sending…" : accept ? "Accept and reply" : "Decline"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
