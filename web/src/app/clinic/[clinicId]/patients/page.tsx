import { PatientList } from "@/components/clinic/patients/List";
import { LivePatientList } from "@/components/clinic/patients/live/LiveList";
import { DEMO_MODE } from "@/toggle";

export const instant = false;

export default function PatientsPage() {
  return DEMO_MODE ? <PatientList /> : <LivePatientList />;
}
