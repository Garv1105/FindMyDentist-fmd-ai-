import { ClinicReports } from "@/components/admin/Reports";

/** Staff data loads in the browser behind the admin session. */
export const instant = false;

export default function Page() {
  return <ClinicReports />;
}
