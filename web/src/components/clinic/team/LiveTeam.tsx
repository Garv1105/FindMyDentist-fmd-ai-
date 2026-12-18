"use client";

import { Check, Copy, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { clinics, type Invite, type Member, type Role } from "@/lib/fmd";
import { authChanged, useMe } from "@/lib/me";
import { useClinic } from "../Shell";

const h2 = "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[length:calc(16px*var(--ts))] font-medium text-ink";
/** the backend's roles, in the words the clinic uses */
export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", dentist: "Associate dentist", receptionist: "Front desk" };
const ACCESS: Record<Role, string> = {
  owner: "Everything, including the team, invitations and the clinic's details",
  dentist: "Their own work in the clinic; the clinic's details to read",
  receptionist: "The front desk's work; the clinic's details to read",
};
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Team on the FastAPI backend (main-websie /clinics/{id}/members and /invitations). Owners invite and change roles. */
export function LiveTeam() {
  const { clinic, user } = useClinic();
  const me = useMe();
  const isOwner = user.role === "clinic_owner";
  const [team, setTeam] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [inviting, setInviting] = useState(false);
  const [sent, setSent] = useState<{ email: string; url: string } | null>(null);
  const [err, setErr] = useState("");
  // the team, and (for owners) the invitations still open; again after every change
  const fetchAll = useCallback(() => Promise.all([clinics.members(clinic.id), isOwner ? clinics.invitations(clinic.id) : Promise.resolve([] as Invite[])]), [clinic.id, isOwner]);
  const show = useCallback(([m, i]: [Member[], Invite[]]) => (setTeam(m), setInvites(i)), []);
  const load = useCallback(() => fetchAll().then(show, (e: Error) => setErr(e.message)), [fetchAll, show]);
  useEffect(() => {
    let live = true;
    fetchAll().then((r) => live && show(r), (e: Error) => live && setErr(e.message));
    return () => void (live = false);
  }, [fetchAll, show]);

  const update = async (m: Member, patch: { role?: Role; status?: Member["status"] }) => {
    setErr("");
    try {
      await clinics.updateMember(clinic.id, m.user.id, patch);
      if (m.user.id === me?.id) authChanged(); // your own role decides what you can open
      await load();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  if (!team)
    return err ? (
      <p role="alert" className="text-[14.5px] text-[var(--tone-bad)]">{err}</p>
    ) : (
      <div aria-busy aria-label="Loading">
        <Panel className="h-[260px] motion-safe:animate-pulse" />
      </div>
    );
  const active = team.filter((m) => m.status === "active");
  return (
    <div className="flex flex-col gap-4">
      {sent && <InviteSent {...sent} onClose={() => setSent(null)} />}
      {err && (
        <p role="alert" className="rounded-2xl border border-[color-mix(in_srgb,var(--tone-bad)_40%,transparent)] px-4 py-3 text-[14.5px] text-[var(--tone-bad)]">
          {err}
        </p>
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
          {team.map((m) => {
            const you = m.user.id === me?.id;
            return (
              <li key={m.user.id} className={`flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0 ${m.status === "deactivated" ? "opacity-60" : ""}`}>
                <span className="min-w-0">
                  <span className="block text-[length:calc(15px*var(--ts))] text-ink">
                    {m.user.full_name} {you && <span className="text-[13px] text-ink-3">(you)</span>}
                  </span>
                  <span className="block text-[13px] text-ink-3">
                    {isOwner ? [m.user.phone, m.user.email].filter(Boolean).join(" · ") : `Joined ${day(m.created_at)}`}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {m.status === "deactivated" && <Tag tone="muted">Removed</Tag>}
                  {isOwner && !you ? (
                    <>
                      <label htmlFor={`role-${m.user.id}`} className="sr-only">
                        Role for {m.user.full_name}
                      </label>
                      <select
                        id={`role-${m.user.id}`}
                        className="h-9 rounded-full border border-line bg-[var(--surface-glass)] px-3 text-[14px] text-ink outline-none [color-scheme:dark]"
                        value={m.role}
                        disabled={m.status === "deactivated"}
                        onChange={(e) => update(m, { role: e.target.value as Role })}
                      >
                        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                      <Button size="sm" variant="secondary" onClick={() => update(m, { status: m.status === "active" ? "deactivated" : "active" })}>
                        {m.status === "active" ? "Remove" : "Restore"}
                      </Button>
                    </>
                  ) : (
                    <Tag tone={m.role === "owner" ? "accent" : "muted"}>{ROLE_LABEL[m.role]}</Tag>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>

      {isOwner && invites.length > 0 && (
        <Panel as="section" className="p-4 sm:p-5">
          <h2 className={h2}>
            Invitations <span className="text-[13px] font-normal text-ink-3">waiting to be accepted</span>
          </h2>
          <ul className="mt-2">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0">
                <span className="min-w-0">
                  <span className="block break-all text-[length:calc(15px*var(--ts))] text-ink">{i.email}</span>
                  <span className="block text-[13px] text-ink-3">
                    {ROLE_LABEL[i.role]} · link works until {day(i.expires_at)}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await clinics.revokeInvite(clinic.id, i.id).catch((e: Error) => setErr(e.message));
                    void load();
                  }}
                >
                  Cancel invitation
                </Button>
              </li>
            ))}
          </ul>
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
        <p className="mt-3 text-[13px] text-ink-3">A clinic always keeps at least one active owner.</p>
      </Panel>

      {inviting && (
        <InviteSheet
          onClose={() => setInviting(false)}
          onSave={async (email, role) => {
            const i = await clinics.invite(clinic.id, email, role);
            setInviting(false);
            setSent({ email: i.email, url: i.url });
            void load();
          }}
        />
      )}
    </div>
  );
}

function InviteSheet({ onClose, onSave }: { onClose: () => void; onSave: (email: string, role: Role) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("dentist");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="Invite someone" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await onSave(email.trim(), role);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-[14px] text-ink-2">They get an email with a link to join. You can also copy the link and send it yourself. It works for 7 days.</p>
        <Field label="Their email">
          <input id="inv-email" type="email" required autoComplete="off" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@yourclinic.in" />
        </Field>
        <Field label="Role">
          <select id="inv-role" className={fieldCls} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </Field>
        {error && (
          <p role="alert" className="text-[14px] text-[var(--tone-bad)]">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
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

function InviteSent({ email, url, onClose }: { email: string; url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="grid gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--tone-ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-ok)_8%,transparent)] p-4 text-[14.5px] text-ink">
      <p>Invitation sent to {email}. You can also share this link with them:</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-xl bg-[var(--surface-glass)] px-3 py-2 text-[13px] text-ink-2">{url}</code>
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check className="size-4" strokeWidth={2} /> : <Copy className="size-4" strokeWidth={1.75} />} {copied ? "Copied" : "Copy link"}
        </Button>
        <Button size="sm" variant="secondary" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
