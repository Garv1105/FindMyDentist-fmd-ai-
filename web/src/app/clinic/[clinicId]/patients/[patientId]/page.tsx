import { PatientPage } from "@/components/clinic/patients/Patient";
import { LivePatient } from "@/components/clinic/patients/live/LivePatient";
import { DEMO_MODE } from "@/toggle";

export const instant = false;

export default function PatientRecordPage() {
  return DEMO_MODE ? <PatientPage /> : <LivePatient />;
}
