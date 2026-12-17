import type { Metadata } from "next";
import { Suspense } from "react";
import { AcceptInvite } from "@/components/clinic/AcceptInvite";

export const metadata: Metadata = { title: "Join a clinic · FMD", robots: { index: false, follow: false } };
/** the invitation loads in the browser, so navigation into it isn't expected to be instant */
export const instant = false;

/** The link in a clinic invitation email (main-websie invitation_service.py builds `{CLINIC_OS_URL}/invite/{token}`). */
export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-[calc(var(--dvh)*100)]" aria-busy />}>
      <AcceptInvite />
    </Suspense>
  );
}
