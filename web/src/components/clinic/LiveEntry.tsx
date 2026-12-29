"use client";

import { Building2, ChevronRight, Plus } from "lucide-react";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ButtonLink } from "@/components/app/kit";
import { AuthCard } from "@/components/auth/AuthForms";
import type { Me } from "@/lib/fmd";
import { useMe } from "@/lib/me";
import { ROLE_LABEL } from "./team/LiveTeam";

/** FMD Clinic's entry on the FastAPI backend. One clinic: straight in. Several: pick one. None: register one. */
export function LiveEntry() {
  const me = useMe();
  const router = useRouter();
  const only = me?.workspaces.length === 1 ? me.workspaces[0] : null;
  useEffect(() => {
    if (me === null) router.replace("/login?next=/clinic");
    else if (me && !me.workspaces.length) router.replace("/clinic/register");
    else if (only) router.replace(`/clinic/${only.clinic_id}`);
  }, [me, only, router]);

  if (!me || me.workspaces.length < 2) return <div className="min-h-dvh" aria-busy />;
  return <Choose me={me} />;
}

function Choose({ me }: { me: Me }) {
  return (
    <AuthCard title="Your clinics" text="Choose the clinic to open.">
      <ul className="grid gap-2">
        {me.workspaces.map((w) => (
          <li key={w.clinic_id}>
            <Link href={`/clinic/${w.clinic_id}`} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3.5 hover:border-line-strong hover:bg-[var(--surface-glass)]">
              <Building2 className="size-5 shrink-0 text-ink-3" strokeWidth={1.75} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[length:calc(15.5px*var(--ts))] font-medium text-ink">{w.clinic_name}</span>
                <span className="block text-[13px] text-ink-3">{ROLE_LABEL[w.role]}</span>
              </span>
              <ChevronRight className="size-5 text-ink-3" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
      <ButtonLink href="/clinic/register" variant="secondary" className="mt-4 w-full">
        <Plus className="size-4" strokeWidth={2} /> Register another clinic
      </ButtonLink>
    </AuthCard>
  );
}
