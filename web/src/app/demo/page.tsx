"use client";

import { ArrowRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Page } from "@/components/Page";
import { DEMO_USERS, homeOf, safeNext, type DemoUser } from "@/lib/demo";
import { useDemoUser } from "@/lib/useDemoUser";

const OPENS: Record<DemoUser["role"], string> = {
  patient: "FMD Main · coming soon",
  dentist: "FMD Main · coming soon",
  clinic_owner: "Opens FMD Clinic",
  clinic_manager: "Opens FMD Clinic",
  clinic_front_desk: "Opens FMD Clinic",
  student: "Opens FMD Scholar",
};

function Chooser() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { user, signIn } = useDemoUser();
  const [opening, setOpening] = useState<DemoUser | null>(null);

  // the demo person, plus their own FMD account, so FMD Main's account pages and FMD Scholar work for them too
  const choose = async (u: DemoUser) => {
    setOpening(u);
    signIn(u.id);
    router.push(next ? safeNext(next) : homeOf(u));
  };

  return (
    <ul className="mt-8 grid gap-3">
      {DEMO_USERS.map((u) => (
        <li key={u.id}>
          <button
            onClick={() => choose(u)}
            className="glass glass-interactive group flex w-full items-center gap-4 rounded-[22px] p-4 text-left"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--surface-elevated)] text-[length:calc(15px*var(--ts))] font-semibold text-ink ring-[1.5px] ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]">
              {u.initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[length:calc(16px*var(--ts))] font-medium text-ink">{u.name}</span>
              <span className="block text-[13.5px] text-ink-3">
                {u.title} · {OPENS[u.role]}
              </span>
            </span>
            {opening?.id === u.id ? (
              <span className="text-[12.5px] text-ink-3" role="status">
                Opening {u.name.replace(/^Dr\. /, "").split(" ")[0]}&apos;s account…
              </span>
            ) : (
              user?.id === u.id && <span className="text-[12.5px] text-ink-3">Current</span>
            )}
            <ArrowRight className="arrow-nudge size-4 shrink-0 text-ink-3" strokeWidth={1.5} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function DemoPage() {
  return (
    <Page narrow>
      <h1 className="type-h2">Choose a demo account</h1>
      <p className="type-lede mt-3">FMD is in preview. Pick who you want to be; no password needed.</p>
      <Suspense>
        <Chooser />
      </Suspense>
    </Page>
  );
}
