import { cookies } from "next/headers";
import { DEMO_MODE } from "@/toggle";
import { canOpenClinic, findDemoUser } from "./demo";

/** Demo only: the preview person in this browser (useDemoUser's cookie), if they work at this clinic. Never an account. */
export async function demoClinicPerson(clinicId: string) {
  const user = DEMO_MODE ? findDemoUser((await cookies()).get("fmd-demo-user")?.value ?? null) : null;
  return canOpenClinic(user, clinicId) ? user : null;
}
