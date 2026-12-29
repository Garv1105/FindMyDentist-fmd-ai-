"use client";

import { BadgeCheck, Building2, Flag, LogOut, Newspaper, Users } from "lucide-react";
import Image from "next/image";
import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { IconButton } from "@/components/app/kit";
import { AuthCard } from "@/components/auth/AuthForms";
import { admin, type AdminMe } from "@/lib/adminApi";
import { initials } from "@/lib/fmd";
import { DEMO_MODE } from "@/toggle";
import { AdminLogin } from "./Login";

const Ctx = createContext<AdminMe | null>(null);
/** the signed-in admin */
export const useAdmin = () => {
  const a = use(Ctx);
  if (!a) throw new Error("useAdmin outside AdminShell");
  return a;
};

const NAV: [href: string, label: string, Icon: typeof Users][] = [
  ["/admin", "Verifications", BadgeCheck],
  ["/admin/dentists", "Dentists", Users],
  ["/admin/clinics", "Clinics", Building2],
  ["/admin/reports", "Reports", Flag],
  ["/admin/content", "Content", Newspaper],
];

/**
 * FMD Admin: staff only, with its own accounts (not FMD user accounts) and its own session. Without one, this shows
 * the two-step sign-in; there is no sign-up or "forgot password" (accounts are made on the server).
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<AdminMe | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const path = usePathname();
  const router = useRouter();
  const load = useCallback(() => admin.me().then(setMe, (e: Error) => (setErr(e.message), setMe(null))), []);
  useEffect(() => {
    if (!DEMO_MODE) void load();
  }, [load]);

  if (DEMO_MODE)
    return (
      <AuthCard title="FMD Admin needs the backend" text="Admin accounts, the review queue and moderation live on the FMD server, so there's no frontend demo of them.">
        <Link href="/" className="font-semibold text-[var(--accent)] hover:underline">
          Back to FMD
        </Link>
      </AuthCard>
    );
  if (me === undefined) return <div className="min-h-dvh" aria-busy />;
  if (me === null) return <AdminLogin error={err} onDone={load} />;

  const on = (href: string) => (href === "/admin" ? path === "/admin" || path.startsWith("/admin/cases") : path.startsWith(href));
  return (
    <Ctx value={me}>
      <div className="app-glow min-h-dvh">
        <header className="sticky top-0 z-30 border-b border-line bg-[color-mix(in_srgb,var(--background)_82%,transparent)] backdrop-blur">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5" aria-label="FindMyDentist home">
              <Image src="/img/logo-fmd.webp" alt="FindMyDentist" width={337} height={180} className="h-9 w-auto" priority />
              <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Admin</span>
            </Link>
            <nav aria-label="Admin sections" className="order-3 -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:order-none sm:mx-0 sm:w-auto sm:px-0">
              {NAV.map(([href, label, Icon]) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={on(href) ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-[14.5px] transition-colors ${on(href) ? "bg-[var(--accent-soft)] text-ink" : "text-ink-2 hover:bg-[var(--surface-glass)] hover:text-ink"}`}
                >
                  <Icon className="size-4" strokeWidth={1.75} /> {label}
                </Link>
              ))}
            </nav>
            <span className="flex-1" />
            <span className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-full bg-[var(--surface-elevated)] text-[13px] font-semibold text-ink">{initials(me.full_name)}</span>
              <span className="hidden text-[14px] text-ink-2 md:block">{me.full_name}</span>
              <IconButton
                label="Sign out"
                className="size-9"
                onClick={async () => {
                  await admin.logout().catch(() => undefined);
                  setMe(null);
                  router.replace("/admin");
                }}
              >
                <LogOut className="size-4" strokeWidth={1.5} />
              </IconButton>
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">{children}</main>
      </div>
    </Ctx>
  );
}
