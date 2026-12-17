"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LiveEntry } from "@/components/clinic/LiveEntry";
import { ChooseDemo } from "@/components/clinic/Shell";
import { DEMO_MODE } from "@/toggle";
import { useMe } from "@/lib/me";
import { useDemoUser } from "@/lib/useDemoUser";

/** FMD Clinic's entry: clinic people (by demo role, or by their account's own clinic) go straight to their clinic;
 *  anyone else picks a demo account first. */
export default function ClinicEntry() {
  return DEMO_MODE ? <DemoEntry /> : <LiveEntry />;
}

function DemoEntry() {
  const { user } = useDemoUser();
  const me = useMe();
  const router = useRouter();
  const clinicId = user?.clinicId ?? me?.workspaces[0]?.clinic_id;
  useEffect(() => {
    if (clinicId) router.replace(`/clinic/${clinicId}`);
  }, [clinicId, router]);
  if (user === undefined || me === undefined || clinicId) return <div className="min-h-[calc(var(--dvh)*100)]" aria-busy />;
  return <ChooseDemo next="/clinic" />;
}
