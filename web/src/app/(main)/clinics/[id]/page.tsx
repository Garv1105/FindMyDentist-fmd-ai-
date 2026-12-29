import type { Metadata } from "next";
import { ClinicView } from "@/components/main/dentists/Clinic";
import { LiveClinic } from "@/components/main/dentists/LiveClinic";
import { DEMO_MODE } from "@/toggle";

export const metadata: Metadata = { title: "Clinic · FMD", robots: { index: false, follow: false } };
/** data loads in the browser, so navigation into it isn't expected to be instant */
export const instant = false;

export default function Page() {
  return DEMO_MODE ? <ClinicView /> : <LiveClinic />;
}
