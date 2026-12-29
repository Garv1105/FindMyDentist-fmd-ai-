"use client";

import { useState } from "react";
import { Button, Tag, type Tone } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { SignaturePad } from "@/components/clinic/patients/live/PlansTab";
import { ErrorLine, useRun } from "@/components/clinic/patients/live/ui";
import { DECLINE_REASONS, money, myRecords, on, PLAN_STATUS, type Plan } from "@/lib/api/myRecords";

type Option = NonNullable<Plan["chosen_option"]>;
type Reason = NonNullable<Plan["decline_reason"]>;
const TONE: Partial<Record<Plan["status"], Tone>> = { proposed: "warn", deferred: "warn", accepted: "ok", partially_accepted: "ok", completed: "ok", declined: "muted" };
const ITEM: Record<Plan["items"][number]["status"], string> = { proposed: "", planned: "Planned", in_progress: "In progress", done: "Done", cancelled: "Cancelled" };

/**
 * A treatment plan from the patient's clinic. While it waits for an answer the patient can accept it (an option, the lines
 * they agree to, their name and signature) or decline it with a reason. The clinic sees who answered, when, and that it
 * was in the app. Acknowledging the plan is the consent here: it's signed.
 */
export function PlanCard({ plan: initial, timezone }: { plan: Plan; timezone: string }) {
  const [p, setP] = useState(initial);
  const [mode, setMode] = useState<"idle" | "accept" | "decline">("idle");
  const options = Object.keys(p.options) as Option[];
  const [option, setOption] = useState<Option | "">(options[0] ?? "");
  const offered = p.items.filter((i) => i.status !== "cancelled" && (!i.option || i.option === option));
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const chosen = picked ?? new Set(offered.map((i) => i.id));
  const [name, setName] = useState("");
  const [sig, setSig] = useState<string | null>(null);
  const [reason, setReason] = useState<Reason | "">("");
  const { busy, err, run } = useRun();
  const answerable = p.status === "proposed" || p.status === "deferred";
  const chosenTotal = offered.filter((i) => chosen.has(i.id)).reduce((s, i) => s + i.price, 0);
  const send = (b: Parameters<typeof myRecords.decide>[1]) =>
    void run(async () => {
      setP(await myRecords.decide(p.id, b));
      setMode("idle");
    });

  return (
    <li className="rounded-2xl border border-line p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-ink">{p.name ?? `Treatment plan ${p.number}`}</p>
          <p className="text-[13px] text-ink-3">
            {p.created_by_name} · {on(p.created_at, timezone)}
            {p.insurer && ` · ${p.insurer}${p.insurance_coverage != null ? `, ${p.insurance_coverage}% cover` : ""}`}
          </p>
        </div>
        <Tag tone={TONE[p.status] ?? "muted"}>
          {PLAN_STATUS[p.status]}
          {p.chosen_option && ` · option ${p.chosen_option}`}
        </Tag>
      </div>
      {p.decided_at && p.decided_name && p.status !== "deferred" && (
        <p className="mt-1.5 text-[13px] text-ink-2">
          {p.status === "declined" ? "Declined" : "Accepted"} by {p.decided_name} on {on(p.decided_at, timezone)}
          {p.decided_channel === "app" ? " in the FMD app" : p.decided_channel === "tablet" ? " on the clinic's tablet" : p.decided_channel === "clinic" ? " at the clinic" : ""}
          {p.consent && " · consent signed"}
        </p>
      )}
      {p.note && <p className="mt-1.5 text-[14px] text-ink-2">{p.note}</p>}

      <ul className="mt-3 flex flex-col gap-1.5">
        {p.items.map((i) => (
          <li key={i.id} className={`flex justify-between gap-3 text-[14px] ${i.status === "cancelled" ? "text-ink-3" : "text-ink"}`}>
            <span className="min-w-0">
              {i.tooth && <span className="font-medium">Tooth {i.tooth} · </span>}
              <span className={i.status === "cancelled" ? "line-through" : ""}>{i.treatment}</span>
              {i.option && <span className="text-ink-3"> · option {i.option}</span>}
              {ITEM[i.status] && i.status !== "cancelled" && <span className="ml-2 text-[12.5px] text-ink-3">{ITEM[i.status]}</span>}
            </span>
            <span className="shrink-0 text-right tabular-nums">
              {money(i.price * 100)}
              {i.insurer > 0 && <span className="block text-[12.5px] text-ink-3">you pay {money(i.patient * 100)}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-line pt-3 text-right text-[14.5px] font-medium tabular-nums text-ink">
        {options.length && answerable ? options.map((o) => `Option ${o}: ${money((p.options[o] ?? 0) * 100)}`).join(" · ") : `Estimate ${money((p.totals?.price ?? p.total) * 100)}`}
        {p.totals && p.totals.insurer > 0 && !options.length && (
          <span className="block text-[12.5px] font-normal text-ink-3">
            Insurer {money(p.totals.insurer * 100)} · you {money(p.totals.patient * 100)}
          </span>
        )}
      </p>
      {p.changes.length > 0 && <p className="mt-1 text-[13px] text-ink-3">The clinic updated this plan on {on(p.changes[0].created_at, timezone)}.</p>}
      <div className="mt-3">
        <ErrorLine>{err}</ErrorLine>
      </div>

      {answerable && mode === "idle" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setMode("accept")}>
            Accept and sign
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setMode("decline")}>
            Decline
          </Button>
        </div>
      )}

      {answerable && mode === "accept" && (
        <div className="mt-3 flex flex-col gap-4 rounded-2xl bg-[var(--button-secondary)] p-4">
          {options.length > 0 && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-[13.5px] text-ink-3">Choose an option</legend>
              {options.map((o) => (
                <label key={o} className="flex items-center gap-2 text-[14px] text-ink">
                  <input
                    type="radio"
                    checked={option === o}
                    onChange={() => {
                      setOption(o);
                      setPicked(null);
                    }}
                    className="accent-[var(--accent)]"
                  />
                  Option {o} · <span className="tabular-nums">{money((p.options[o] ?? 0) * 100)}</span>
                </label>
              ))}
            </fieldset>
          )}
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-[13.5px] text-ink-3">What you agree to</legend>
            {offered.map((i) => (
              <label key={i.id} className="flex items-center gap-2 text-[14px] text-ink">
                <input
                  type="checkbox"
                  checked={chosen.has(i.id)}
                  onChange={() => {
                    const next = new Set(chosen);
                    if (next.has(i.id)) next.delete(i.id);
                    else next.add(i.id);
                    setPicked(next);
                  }}
                  className="size-4 accent-[var(--accent)]"
                />
                {i.tooth && `Tooth ${i.tooth} · `}
                {i.treatment} · <span className="tabular-nums">{money(i.price * 100)}</span>
              </label>
            ))}
          </fieldset>
          <p className="max-w-[68ch] text-[13px] text-ink-2">
            By signing you confirm the dentist explained each treatment, its benefits, risks and alternatives, and that the fees are estimates. You can withdraw before treatment starts. You&apos;re agreeing to{" "}
            <span className="font-medium tabular-nums text-ink">{money(chosenTotal * 100)}</span> of treatment.
          </p>
          <div className="max-w-sm">
            <Field label="Your full name">
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="name" className={fieldCls} />
            </Field>
          </div>
          <SignaturePad onChange={setSig} />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || !sig || name.trim().length < 2 || chosen.size === 0}
              onClick={() => send({ decision: "accept", option: option || null, item_ids: chosen.size === offered.length ? null : [...chosen], signed_name: name.trim(), signature: sig })}
            >
              {busy ? "Sending…" : "Accept and sign"}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setMode("idle")}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {answerable && mode === "decline" && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl bg-[var(--button-secondary)] p-4">
          <div className="min-w-56">
            <Field label="Why? The clinic sees this">
              <select value={reason} onChange={(e) => setReason(e.target.value as Reason)} className={fieldCls}>
                <option value="" disabled>
                  Pick a reason
                </option>
                {(Object.keys(DECLINE_REASONS) as Reason[]).map((r) => (
                  <option key={r} value={r}>
                    {DECLINE_REASONS[r]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Button size="sm" variant="secondary" disabled={busy || !reason} onClick={() => reason && send({ decision: "decline", reason })}>
            Decline plan
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setMode("idle")}>
            Cancel
          </Button>
        </div>
      )}
    </li>
  );
}
