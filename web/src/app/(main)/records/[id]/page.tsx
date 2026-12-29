import type { Metadata } from "next";
import { Fresh } from "@/components/app/Fresh";
import { RecordPage } from "@/components/main/records/Records";
import { LiveRecord } from "@/components/main/records/live/LiveRecords";
import { DEMO_MODE } from "@/toggle";

export const metadata: Metadata = {
  title: "Record · FMD",
  robots: { index: false, follow: false },
};
/** data loads in the browser (demo records), so navigation into it isn't expected to be instant */
export const instant = false;

export default function Page() {
  return (
    <Fresh>
      {DEMO_MODE ? <RecordPage /> : <LiveRecord />}
    </Fresh>
  );
}
