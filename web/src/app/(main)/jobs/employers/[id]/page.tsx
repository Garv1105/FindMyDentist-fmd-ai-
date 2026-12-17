import type { Metadata } from "next";
import { EmployerProfile } from "@/components/main/jobs/EmployerProfile";

export const metadata: Metadata = { title: "Employer · FMD Jobs", robots: { index: false, follow: false } };
/** data loads in the browser (demo jobs), so navigation into it isn't expected to be instant */
export const instant = false;

export default function Page() {
  return <EmployerProfile />;
}
