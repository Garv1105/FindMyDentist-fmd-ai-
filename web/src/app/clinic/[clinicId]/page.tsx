import { Home } from "@/components/clinic/home/Home";
import { LiveHome } from "@/components/clinic/home/LiveHome";
import { demoClinicPerson } from "@/lib/demoServer";
import { istDate } from "@/lib/format";
import { cleanBranch, cleanDate, getClinic, getClinicHome } from "@/sample/clinic";
import { dayBills } from "@/sample/clinic-billing";
import { DEMO_MODE } from "@/toggle";

/** Rendered inside the clinic shell; opted out of instant-navigation validation like its layout. */
export const instant = false;

const todayIst = () => istDate(Date.now());

export default async function ClinicHomePage({ params, searchParams }: PageProps<"/clinic/[clinicId]">) {
  if (!DEMO_MODE) return <LiveHome />;
  const [{ clinicId }, q] = await Promise.all([params, searchParams]);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
  const clinic = (await demoClinicPerson(clinicId)) && (await getClinic(clinicId));
  if (!clinic) return <Home />;
  const opts = { date: cleanDate(one(q.date), todayIst()), branchId: cleanBranch(one(q.branch), clinic) };
  const [home, bills] = await Promise.all([getClinicHome(clinicId, opts), dayBills(clinicId, opts)]);
  return <Home seed={{ key: `${opts.date}|${opts.branchId}`, home, bills }} />;
}
