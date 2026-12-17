import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/Shell";

export const metadata: Metadata = { title: "FMD Admin", robots: { index: false, follow: false } };

/** FMD's staff tools: data loads in the browser behind the admin session. */
export const instant = false;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-[calc(var(--dvh)*100)]" aria-busy />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
