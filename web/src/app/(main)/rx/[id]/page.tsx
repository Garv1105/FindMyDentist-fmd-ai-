import type { Metadata } from "next";
import { Fresh } from "@/components/app/Fresh";
import { OpenInRecord } from "@/components/main/records/live/OpenInRecord";

export const metadata: Metadata = { title: "Prescription · FMD", robots: { index: false, follow: false } };
/** only finds the record in the browser and moves on to it */
export const instant = false;

/** Where the server's notifications and messages point ("/rx/<id>"). */
export default function Page() {
  return (
    <Fresh>
      <OpenInRecord kind="rx" />
    </Fresh>
  );
}
