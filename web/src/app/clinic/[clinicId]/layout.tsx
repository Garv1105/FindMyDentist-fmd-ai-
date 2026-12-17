import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { demoClinicPerson } from "@/lib/demoServer";
import { getClinic } from "@/sample/clinic";
import { ClinicShell } from "@/components/clinic/Shell";

export const metadata: Metadata = {
  title: "FMD Clinic",
  robots: { index: false, follow: false },
};

/** A signed-in app whose data loads in the browser; instant-navigation validation isn't a goal here. */
export const instant = false;

/** Search params (date, branch) are request-time data, so the shell streams in behind Suspense. */
async function Frame({ params, children }: { params: Promise<{ clinicId: string }>; children: ReactNode }) {
  const { clinicId } = await params;
  const user = await demoClinicPerson(clinicId);
  return (
    <ClinicShell seedUser={user} seedClinic={user && (await getClinic(clinicId))}>
      {children}
    </ClinicShell>
  );
}

export default function ClinicLayout({ params, children }: { params: Promise<{ clinicId: string }>; children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-[calc(var(--dvh)*100)]" aria-busy />}>
      <Frame params={params}>{children}</Frame>
    </Suspense>
  );
}
