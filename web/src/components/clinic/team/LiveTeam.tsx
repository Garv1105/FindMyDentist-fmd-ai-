"use client";

import { Check, Copy, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, Loading, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { clinics, fmtPhone, type Engagement, type Invite, type InviteCreated, type InviteResult, type Member, type Role } from "@/lib/fmd";
import { authChanged, useMe } from "@/lib/me";
import { useClinic } from "../Shell";

const h2 = "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[length:calc(16px*var(--ts))] font-medium text-ink";
const li = "flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0";
const sel = "h-9 rounded-full border border-line bg-[var(--surface-glass)] px-3 text-[14px] text-ink outline-none [color-scheme:dark]";
/** the backend's roles, in the words the clinic uses */
export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", manager: "Manager", dentist: "Dentist", receptionist: "Front desk" };
const ENGAGEMENT: Record<Engagement, string> = { associate: "Associate", consultant: "Consultant" };
const ACCESS: Record<Role, string> = {
  owner: "Everything, including the team, invitations and the clinic's details",
  manager: "Sets up the clinic, sends its documents, manages the team and does the front desk's work. No totals or clinical notes",
  dentist: "Their own work in the clinic; the clinic's details to read",
  receptionist: "The front desk's work; the clinic's details to read",
};
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null);
const linkLabel = (m: { role: Role; engagement?: Engagement | null }) => (m.role === "dentist" && m.engagement ? `${ENGAGEMENT[m.engagement]} dentist` : ROLE_LABEL[m.role]);
const SMS: Record<string, string> = {
  sent: "Sent by SMS.",
  skipped: "The SMS can't go yet (its template is waiting for approval), so share the link yourself.",
  logged: "No SMS in this test setup, so share the link yourself.",
};

/**
 * Team on Keshav's backend (/clinics/{id}/members and /invitations). Owners see who asked to join, the team with role and
 * associate or consultant, invites not answered yet, and the past team; they invite by FMD Dentist ID or mobile.
 */
export function LiveTeam() {
  const { clinic, user } = useClinic();
  const me = useMe();
  const owns = user.role === "clinic_owner";
  const isOwner = owns || user.role === "clinic_manager"; // both manage the team
  const data = useLoad(() => Promise.all([clinics.members(clinic.id), isOwner ? clinics.invitations(clinic.id) : Promise.resolve([] as Invite[])]));
  const { err, run } = useRun();
  const [inviting, setInviting] = useState(false);
  const [sent, setSent] = useState<InviteResult | null>(null);
  const [shared, setShared] = useState<InviteCreated | null>(null);
  const [ending, setEnding] = useState<Member | null>(null);
  const [declining, setDeclining] = useState<Member | null>(null);
  const act = (fn: () => Promise<unknown>) => void run(async () => (await fn(), await data.reload()));

  if (data.err) return <ErrorLine>{data.err}</ErrorLine>;
  if (!data.data) return <Loading tall />;
  const [team, invites] = data.data;
  const by = (s: Member["status"]) => team.filter((m) => m.status === s);
  const [active, requested, invited, ended] = [by("active"), by("requested"), by("invited"), by("ended")];
  // a manager can bring in the first owner; after that only owners decide who owns the clinic
  const roles = (Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "owner" || owns || !active.some((m) => m.role === "owner"));

  return (
    <div className="flex flex-col gap-4">
      {sent && <SentNote r={sent} clinicName={clinic.name} onClose={() => setSent(null)} />}
      {shared && <LinkShare invite={shared} clinicName={clinic.name} onClose={() => setShared(null)} />}
      <ErrorLine>{err}</ErrorLine>

      {isOwner && requested.length > 0 && (
        <Panel as="section" className="p-4 sm:p-5">
          <h2 className={h2}>
            Asked to join <span className="text-[13px] font-normal text-ink-3">verified dentists on FMD</span>
          </h2>
          <ul className="mt-2">
            {requested.map((m) => (
              <JoinRequest key={m.user.id} m={m} onApprove={(e) => act(() => clinics.approveJoin(clinic.id, m.user.id, e))} onDecline={() => setDeclining(m)} />
            ))}
          </ul>
        </Panel>
      )}

      <Panel as="section" className="p-4 sm:p-5">
        <div className={h2}>
          <h2>
            People <span className="text-[13px] font-normal text-ink-3">{active.length} at {clinic.name}</span>
          </h2>
          {isOwner && (
            <Button size="sm" onClick={() => setInviting(true)}>
              <UserPlus className="size-4" strokeWidth={1.75} /> Invite
            </Button>
          )}
        </div>
        <ul className="mt-2">
          {active.map((m) => {
            const you = m.user.id === me?.id;
            return (
              <li key={m.user.id} className={li}>
                <span className="min-w-0">
                  <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                    {m.user.full_name} {you && <span className="text-[13px] text-ink-3">(you)</span>}
                  </span>
                  <span className="block text-[13px] text-ink-3">
                    {[isOwner && m.user.phone && fmtPhone(m.user.phone), isOwner && m.user.email, m.started_at && `since ${day(m.started_at)}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {isOwner && !you && roles.includes(m.role) ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <select aria-label={`Role for ${m.user.full_name}`} className={sel} value={m.role} onChange={(e) => act(() => clinics.updateMember(clinic.id, m.user.id, { role: e.target.value as Role }))}>
                      {roles.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                    {m.role === "dentist" && (
                      <select aria-label={`How ${m.user.full_name} works here`} className={sel} value={m.engagement ?? "associate"} onChange={(e) => act(() => clinics.updateMember(clinic.id, m.user.id, { engagement: e.target.value as Engagement }))}>
                        {(Object.keys(ENGAGEMENT) as Engagement[]).map((x) => (
                          <option key={x} value={x}>
                            {ENGAGEMENT[x]}
                          </option>
                        ))}
                      </select>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setEnding(m)}>
                      Remove
                    </Button>
                  </span>
                ) : (
                  <Tag tone={m.role === "owner" ? "accent" : "muted"}>{linkLabel(m)}</Tag>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>

      {isOwner && (invited.length > 0 || invites.length > 0) && (
        <Panel as="section" className="p-4 sm:p-5">
          <h2 className={h2}>
            Invitations <span className="text-[13px] font-normal text-ink-3">not answered yet</span>
          </h2>
          <ul className="mt-2">
            {invited.map((m) => (
              <li key={m.user.id} className={li}>
                <span className="min-w-0">
                  <span className="block text-[length:calc(15px*var(--ts))] text-ink">{m.user.full_name}</span>
                  <span className="block text-[13px] text-ink-3">{linkLabel(m)} · invite in their FMD app</span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => act(() => clinics.cancelMemberInvite(clinic.id, m.user.id))}>
                  Cancel invitation
                </Button>
              </li>
            ))}
            {invites.map((i) => (
              <li key={i.id} className={li}>
                <span className="min-w-0">
                  <span className="block break-all text-[length:calc(15px*var(--ts))] tabular-nums text-ink">{i.phone ? fmtPhone(i.phone) : i.email}</span>
                  <span className="block text-[13px] text-ink-3">
                    {linkLabel(i)} · link works until {day(i.expires_at)}
                    {(i.sends ?? 1) > 1 && ` · sent ${i.sends} times`}
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {i.phone && (
                    <Button size="sm" variant="secondary" onClick={() => void run(async () => (setShared(await clinics.resendInvite(clinic.id, i.id)), await data.reload()))}>
                      Send again
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => act(() => clinics.revokeInvite(clinic.id, i.id))}>
                    Cancel invitation
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {isOwner && ended.length > 0 && (
        <Panel as="section" className="p-4 sm:p-5">
          <details>
            <summary className="cursor-pointer text-[length:calc(16px*var(--ts))] font-medium text-ink">
              Past team <span className="text-[13px] font-normal text-ink-3">{ended.length}</span>
            </summary>
            <ul className="mt-2">
              {ended.map((m) => (
                <li key={m.user.id} className={li}>
                  <span className="min-w-0">
                    <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                      {m.user.full_name} <span className="text-[13px] text-ink-3">· {linkLabel(m)}</span>
                    </span>
                    <span className="block text-[13px] text-ink-3">
                      {[day(m.started_at), day(m.ended_at)].filter(Boolean).join(" – ")}
                      {m.end_reason && ` · ${m.end_reason}`}
                    </span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => act(() => clinics.restartMember(clinic.id, m.user.id))}>
                    Add back
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        </Panel>
      )}

      <Panel as="section" className="p-4 sm:p-5">
        <h2 className={h2}>What each role can open</h2>
        <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
          {(Object.keys(ACCESS) as Role[]).map((r) => (
            <div key={r} className="contents">
              <dt className="text-[14.5px] text-ink">{ROLE_LABEL[r]}</dt>
              <dd className="mb-2 text-[14px] text-ink-2 sm:mb-0">{ACCESS[r]}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13px] text-ink-3">A clinic always keeps at least one active owner. A consultant is a visiting dentist; an associate works here regularly.</p>
      </Panel>

      {inviting && (
        <InviteSheet
          roles={roles}
          onClose={() => setInviting(false)}
          onSave={async (b) => {
            const r = await clinics.invite(clinic.id, b);
            setInviting(false);
            setSent(r);
            await data.reload();
          }}
        />
      )}
      {ending && (
        <EndSheet
          clinicId={clinic.id}
          m={ending}
          onClose={() => setEnding(null)}
          onDone={async () => {
            if (ending.user.id === me?.id) authChanged();
            setEnding(null);
            await data.reload();
          }}
        />
      )}
      {declining && (
        <DeclineSheet
          m={declining}
          onClose={() => setDeclining(null)}
          onSave={async (reason) => {
            await clinics.declineJoin(clinic.id, declining.user.id, reason);
            setDeclining(null);
            await data.reload();
          }}
        />
      )}
    </div>
  );
}

function JoinRequest({ m, onApprove, onDecline }: { m: Member; onApprove: (e: Engagement) => void; onDecline: () => void }) {
  const [e, setE] = useState<Engagement>(m.engagement ?? "associate");
  return (
    <li className={li}>
      <span className="min-w-0">
        <span className="block text-[length:calc(15px*var(--ts))] text-ink">{m.user.full_name}</span>
        <span className="block text-[13px] text-ink-3">
          {[m.user.phone && fmtPhone(m.user.phone), `wants to join as ${m.engagement ? ENGAGEMENT[m.engagement].toLowerCase() : "a dentist"}`].filter(Boolean).join(" · ")}
        </span>
        {m.note && <span className="mt-1 block text-[14px] text-ink-2">“{m.note}”</span>}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <select aria-label={`Add ${m.user.full_name} as`} className={sel} value={e} onChange={(x) => setE(x.target.value as Engagement)}>
          {(Object.keys(ENGAGEMENT) as Engagement[]).map((x) => (
            <option key={x} value={x}>
              {ENGAGEMENT[x]}
            </option>
          ))}
        </select>
        <Button size="sm" onClick={() => onApprove(e)}>
          Add to the team
        </Button>
        <Button size="sm" variant="secondary" onClick={onDecline}>
          Decline
        </Button>
      </span>
    </li>
  );
}

/** Ending a link: they lose access at once, and a dentist's future visits here are cancelled, so list those first. */
function EndSheet({ clinicId, m, onClose, onDone }: { clinicId: string; m: Member; onClose: () => void; onDone: () => Promise<void> }) {
  const preview = useLoad(() => (m.role === "dentist" ? clinics.endPreview(clinicId, m.user.id) : Promise.resolve({ future_appointments: [] })));
  const [reason, setReason] = useState("");
  const { busy, err, run } = useRun();
  const visits = preview.data?.future_appointments;
  return (
    <Sheet title={`Remove ${m.user.full_name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => (await clinics.endMember(clinicId, m.user.id, reason.trim()), await onDone()));
        }}
      >
        <p className="text-[14px] text-ink-2">They lose access to this clinic straight away. Their past work here stays on record, and you can add them back later.</p>
        {!visits ? (
          preview.err ? null : <Loading />
        ) : visits.length > 0 ? (
          <div className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-warn)_8%,transparent)] p-3.5 text-[14px] text-ink">
            <p>
              Their {visits.length === 1 ? "upcoming visit" : `${visits.length} upcoming visits`} here will be cancelled. Call these patients, or move them to another dentist in the calendar first:
            </p>
            <ul className="mt-2 flex flex-col gap-1 text-[13.5px] text-ink-2">
              {visits.slice(0, 10).map((a) => (
                <li key={a.id} className="tabular-nums">
                  {new Date(a.starts_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {a.patient.full_name}
                  {a.patient.phone && ` · ${fmtPhone(a.patient.phone)}`}
                </li>
              ))}
              {visits.length > 10 && <li>and {visits.length - 10} more</li>}
            </ul>
          </div>
        ) : m.role === "dentist" ? (
          <p className="text-[14px] text-ink-3">They have no upcoming visits here.</p>
        ) : null}
        <Field label="Why? Only owners see this">
          <input required minLength={3} maxLength={300} className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || reason.trim().length < 3}>
            {busy ? "Removing…" : "Remove from clinic"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function DeclineSheet({ m, onClose, onSave }: { m: Member; onClose: () => void; onSave: (reason: string | null) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={`Decline ${m.user.full_name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave(reason.trim() || null));
        }}
      >
        <Field label="Message to them (optional)">
          <input maxLength={300} className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Declining…" : "Decline request"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

type Channel = "dentist_id" | "phone";
function InviteSheet({ roles, onClose, onSave }: { roles: Role[]; onClose: () => void; onSave: (b: Parameters<typeof clinics.invite>[1]) => Promise<void> }) {
  const [channel, setChannel] = useState<Channel>("dentist_id");
  const [to, setTo] = useState("");
  const [role, setRole] = useState<Role>("dentist");
  const [engagement, setEngagement] = useState<Engagement>("associate");
  const [note, setNote] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title="Invite someone" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          const v = to.trim();
          void run(() =>
            onSave({
              ...(channel === "phone" ? { phone: v.startsWith("+") ? v.replace(/\s/g, "") : `+91${v.replace(/\D/g, "")}` } : { dentist_id: v.toUpperCase() }),
              role,
              engagement: role === "dentist" ? engagement : null,
              note: note.trim() || null,
            }),
          );
        }}
      >
        <div role="radiogroup" aria-label="Invite by" className="flex gap-1 rounded-full border border-line p-1">
          {(
            [
              ["dentist_id", "FMD Dentist ID"],
              ["phone", "Mobile"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={channel === k} onClick={() => (setChannel(k), setTo(""))} className={`h-9 flex-1 rounded-full text-[14px] ${channel === k ? "bg-[var(--accent-soft)] text-ink" : "text-ink-3"}`}>
              {l}
            </button>
          ))}
        </div>
        <Field label={channel === "phone" ? "Mobile number" : "FMD Dentist ID"} hint={channel === "phone" ? "On FMD, they get it in the app. If not, we text them a link you can also share." : "It's on their FMD profile. They get the invite in the app."}>
          <input
            required
            autoComplete="off"
            inputMode={channel === "phone" ? "tel" : "text"}
            pattern={channel === "dentist_id" ? "[Ff][Mm][Dd]-[Dd]-[1-9][0-9]{7}" : undefined}
            className={`${fieldCls} tabular-nums`}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder={channel === "phone" ? "98765 43210" : "FMD-D-12345678"}
          />
        </Field>
        <Field label="Role">
          <select className={fieldCls} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </Field>
        {role === "dentist" && (
          <Field label="Works here as">
            <select className={fieldCls} value={engagement} onChange={(e) => setEngagement(e.target.value as Engagement)}>
              <option value="associate">Associate: works here regularly</option>
              <option value="consultant">Consultant: visits for some cases</option>
            </select>
          </Field>
        )}
        <Field label="Note to them (optional)">
          <input maxLength={300} className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !to.trim()}>
            {busy ? "Sending…" : "Send invite"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

export function SentNote({ r, clinicName, onClose }: { r: InviteResult; clinicName: string; onClose: () => void }) {
  if (r.channel === "link" && r.invite) return <LinkShare invite={r.invite} clinicName={clinicName} onClose={onClose} />;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--tone-ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-ok)_8%,transparent)] px-4 py-3 text-[14.5px] text-ink">
      <p>{r.member?.user.full_name ?? r.sent_to} is on FMD and has the invite in their app.</p>
      <Button size="sm" variant="secondary" onClick={onClose}>
        Done
      </Button>
    </div>
  );
}

/** A link invite just made or sent again: copy it, or share it on WhatsApp. The link is shown only now. */
function LinkShare({ invite, clinicName, onClose }: { invite: InviteCreated; clinicName: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `${clinicName} invited you to join their team on FMD Clinic OS: ${invite.url}`;
  return (
    <div role="status" className="grid gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--tone-ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-ok)_8%,transparent)] p-4 text-[14.5px] text-ink">
      <p>
        Invite link for <span className="tabular-nums">{invite.phone ? fmtPhone(invite.phone) : invite.email}</span>. {invite.sms_status ? SMS[invite.sms_status] : ""} It&apos;s shown only now.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 grow basis-[260px] break-all rounded-xl bg-[var(--surface-glass)] px-3 py-2 text-[13px] text-ink-2">{invite.url}</code>
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(invite.url);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check className="size-4" strokeWidth={2} /> : <Copy className="size-4" strokeWidth={1.75} />} {copied ? "Copied" : "Copy link"}
        </Button>
        {invite.phone && (
          <Button size="sm" variant="secondary" onClick={() => window.open(`https://wa.me/${invite.phone!.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`, "_blank", "noopener")}>
            Share on WhatsApp
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
