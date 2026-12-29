import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Register } from "@/components/clinic/register/Register";
import { DEMO_MODE } from "@/toggle";

export const metadata: Metadata = { title: "Register your clinic · FMD", robots: { index: false, follow: false } };
export const instant = false;

export default function Page() {
  if (DEMO_MODE) redirect("/clinic"); // the demo clinic already exists
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy />}>
      <Register />
    </Suspense>
  );
}
