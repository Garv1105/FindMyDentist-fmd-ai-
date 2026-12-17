import type { Metadata } from "next";
import { Fresh } from "@/components/app/Fresh";
import { VisitRequestsPage } from "@/components/main/account/VisitRequests";

export const metadata: Metadata = { title: "Visit requests · FMD", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Fresh>
      <VisitRequestsPage />
    </Fresh>
  );
}
