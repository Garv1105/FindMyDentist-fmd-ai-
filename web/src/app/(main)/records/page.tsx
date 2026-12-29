import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordsPage } from "@/components/main/records/Records";
import { LiveRecordsHome } from "@/components/main/records/live/LiveRecords";
import { DEMO_MODE } from "@/toggle";

export const metadata: Metadata = {
  title: "Records · FMD",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense
      fallback={<div className="app-panel h-48 animate-pulse" aria-busy />}
    >
      {DEMO_MODE ? <RecordsPage /> : <LiveRecordsHome />}
    </Suspense>
  );
}
