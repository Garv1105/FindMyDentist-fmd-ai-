import { redirect } from "next/navigation";
import { LiveSetup } from "@/components/clinic/setup/LiveSetup";
import { DEMO_MODE } from "@/toggle";

export const instant = false;

/** Clinic setup runs on the FMD backend only; the demo clinic is already set up, so it opens its settings. */
export default async function SetupPage({ params }: { params: Promise<{ clinicId: string }> }) {
  if (DEMO_MODE) redirect(`/clinic/${(await params).clinicId}/settings`);
  return <LiveSetup />;
}
