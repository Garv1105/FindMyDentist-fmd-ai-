import { ClinicCase } from "@/components/admin/Clinics";

/** Staff data loads in the browser behind the admin session. */
export const instant = false;

export default function Page() {
  return <ClinicCase />;
}
