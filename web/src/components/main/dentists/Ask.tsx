"use client";

import { SHOW_GUIDES, guideFor } from "@/lib/treatmentGuide";
import { hy } from "../ProfileHybrid";

/**
 * Find a dentist's left panel: the four things a receptionist asks, as taps. Every answer is a filter in the URL, so
 * results can be shared and Back works. A need is simply the search text, so the search box always shows it too.
 */
type Choice = [value: string, label: string];
const ASK: { key: "q" | "available" | "fee" | "language"; label: string; any?: string; options: Choice[] }[] = [
  {
    key: "q",
    label: "What do you need?",
    options: [
      ["check-up", "Check-up"],
      ["tooth pain", "Tooth pain"],
      ["teeth cleaning", "Cleaning"],
      ["root canal", "Root canal"],
      ["bleeding gums", "Bleeding gums"],
      ["braces", "Braces"],
      ["missing tooth", "Missing tooth"],
      ["child dentist", "For a child"],
    ],
  },
  { key: "available", label: "When?", any: "Any day", options: [["now", "Open now"], ["today", "Today"], ["week", "This week"]] },
  { key: "fee", label: "Consultation fee", any: "Any", options: [["300", "Up to ₹300"], ["500", "Up to ₹500"], ["1000", "Up to ₹1,000"]] },
  { key: "language", label: "Language", any: "Any", options: ["Hindi", "English", "Kannada", "Tamil", "Telugu", "Marathi"].map((l): Choice => [l, l]) },
];
/** the filters asked here, so the page doesn't repeat them elsewhere */
export const ASKED: readonly string[] = ASK.map((a) => a.key);

export type Patch = Record<string, string | null>;
const pick = (on: boolean) =>
  `min-h-10 rounded-[10px] border px-3.5 text-[15px] transition-colors ${hy.focus} ${on ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.14)] text-ink" : "border-line-strong text-ink-2 hover:border-[var(--accent)] hover:text-ink"}`;

export function Ask({ params, set }: { params: URLSearchParams; set: (p: Patch) => void }) {
  return (
    <div className="grid gap-5">
      {ASK.map(({ key, label, any, options }) => {
        const now = params.get(key) ?? "";
        const need = key === "q";
        return (
          <fieldset key={key} className="min-w-0 border-t border-line pt-5 first:border-t-0 first:pt-0">
            <legend className="float-left mb-3 w-full text-[length:calc(16px*var(--ts))] font-semibold text-ink">{label}</legend>
            <div className="clear-both flex flex-wrap gap-2">
              {(any ? [["", any] as Choice, ...options] : options).map(([v, text]) => {
                const on = need ? now.toLowerCase() === v : now === v;
                return (
                  // a new need starts a new search, so a treatment or specialty picked before doesn't linger
                  <button key={v} type="button" aria-pressed={on} onClick={() => set(need ? { q: on ? null : v, service: null, specialty: null } : { [key]: v || null })} className={pick(on)}>
                    {text}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

/** What to expect from the treatment or problem searched for, and when not to wait. */
export function TreatmentGuide({ search, onUrgent }: { search: string | undefined; onUrgent: () => void }) {
  const g = SHOW_GUIDES ? guideFor(search) : null;
  if (!g) return null;
  return (
    <section aria-label={g.title} className="grid gap-4 text-[15px] leading-relaxed">
      <div className="grid gap-2">
        <h2 className="text-[length:calc(18px*var(--hs))] font-semibold leading-snug text-ink">{g.title}</h2>
        <p className="text-ink-2">{g.what}</p>
      </div>
      <dl className="grid gap-2.5 border-t border-line pt-4">
        {[
          ["Visits", g.visits],
          ["Who does it", g.who],
        ].map(([k, v]) => (
          <div key={k} className="grid grid-cols-[92px_minmax(0,1fr)] gap-3">
            <dt className="text-ink-3">{k}</dt>
            <dd className="text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="border-t border-line pt-4">
        <h3 className="font-semibold text-ink">Ask at your visit</h3>
        <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-ink-2 marker:text-[var(--accent)]">
          {g.ask.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
      <div className="border-t border-line pt-4">
        <h3 className="font-semibold text-ink">Don&apos;t wait if</h3>
        <p className="mt-1.5 text-ink-2">Your face is swelling, you have a fever with the pain, or bleeding won&apos;t stop. If it&apos;s hard to breathe or swallow, go to a hospital now.</p>
        <button type="button" onClick={onUrgent} className={`${hy.secondary} mt-3 w-full`}>
          Show who is open now
        </button>
      </div>
      <p className="border-t border-line pt-4 text-[14px] text-ink-3">General information, not a diagnosis. Your dentist decides after examining you.</p>
    </section>
  );
}
