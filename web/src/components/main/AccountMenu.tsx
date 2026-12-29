"use client";

import { Briefcase, Building2, Compass, GraduationCap, LogOut, Search, Sparkles, UserRound } from "lucide-react";
import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { useDismiss } from "@/components/clinic/dismiss";
import { fmtPhone, initials } from "@/lib/fmd";
import { useT } from "@/lib/i18n";
import { logout, useMe } from "@/lib/me";
import { useDemoUser } from "@/lib/useDemoUser";
import { workspacesOf } from "@/lib/workspaces";

const itemCls = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] text-ink-2 hover:bg-[var(--surface-glass)] hover:text-ink";

/**
 * "Log in" when signed out, else an avatar that opens the account menu. Used by the homepage navbar and the app shell.
 * `sections`: the homepage's own links, shown at the top of the menu on narrow screens (the avatar replaces the ☰ there).
 */
export function AccountMenu({ loginClassName = "", sections = [] }: { loginClassName?: string; sections?: { href: string; label: string }[] }) {
  const me = useMe();
  const { user: demo } = useDemoUser();
  const { t } = useT();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, box, btn);

  if (me === undefined) return <span className="size-10 shrink-0" aria-hidden />; // holds the space while loading
  if (me === null)
    return (
      <Link
        href={path === "/" ? "/login" : `/login?next=${encodeURIComponent(path)}`}
        className={`h-10 shrink-0 items-center whitespace-nowrap rounded-full border border-line bg-[var(--surface-glass)] px-4 text-[13.5px] font-medium text-ink hover:border-line-strong ${loginClassName || "inline-flex"}`}
      >
        {t("menu.login")}
      </Link>
    );

  const signOut = async () => {
    setErr(null);
    try {
      await logout();
      setOpen(false);
      router.push("/");
    } catch {
      setErr("Couldn't log out. Check your connection and try again.");
    }
  };

  return (
    <div className="relative">
      <button
        ref={btn}
        type="button"
        aria-label={`Account menu for ${me.full_name}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--surface-elevated)] text-[13px] font-semibold text-ink ring-[1.5px] ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]"
      >
        {initials(me.full_name)}
      </button>
      {open && (
        <div ref={box} className="app-panel app-solid absolute right-0 top-[calc(100%+8px)] z-50 max-h-[calc(100dvh-96px)] w-[260px] max-w-[calc(100vw-24px)] overflow-y-auto p-1.5">
          <div className="border-b border-line px-3 pb-2.5 pt-2">
            <p className="truncate text-[14.5px] font-medium text-ink">{me.full_name}</p>
            <p className="text-[13px] text-ink-3">{fmtPhone(me.phone)}</p>
          </div>
          {sections.length > 0 && (
            <div className="border-b border-line py-1.5 xl:hidden">
              {sections.map((l) => (
                <a key={l.href} href={l.href} onClick={close} className={itemCls}>
                  {l.label}
                </a>
              ))}
            </div>
          )}
          {/* the apps this person works or studies in: FMD Clinic for the clinic team, FMD Scholar for a student */}
          {workspacesOf(me, demo).length > 0 && (
            <div className="border-b border-line py-1.5">
              <p className="px-3 pb-1 pt-1 text-[12px] font-medium text-ink-3">Your workspaces</p>
              {workspacesOf(me, demo).map((w) => (
                <Link key={w.href} href={w.href} onClick={close} className={`${itemCls} !items-start`}>
                  {w.kind === "clinic" ? <Building2 className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" strokeWidth={1.5} /> : <GraduationCap className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" strokeWidth={1.5} />}
                  <span className="min-w-0">
                    <span className="block font-medium text-ink">{w.title}</span>
                    <span className="block truncate text-[12.5px] text-ink-3">{w.detail}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
          <div className="pt-1.5">
            {/* hidden for now, with the Appointments tab (MainShell); uncomment with CalendarDays in the import to bring it back
            <Link href="/appointments" onClick={close} className={itemCls}>
              <CalendarDays className="size-4" strokeWidth={1.5} /> {t("menu.appointments")}
            </Link> */}
            <Link href="/dentists" onClick={close} className={itemCls}>
              <Search className="size-4" strokeWidth={1.5} /> Find a dentist
            </Link>
            <Link href="/explore" onClick={close} className={itemCls}>
              <Compass className="size-4" strokeWidth={1.5} /> Explore
            </Link>
            <Link href="/jobs" onClick={close} className={itemCls}>
              <Briefcase className="size-4" strokeWidth={1.5} /> Jobs
            </Link>
            <Link href="/concierge/enquiries" onClick={close} className={itemCls}>
              <Sparkles className="size-4" strokeWidth={1.5} /> {t("menu.edge")}
            </Link>
            <Link href="/account" onClick={close} className={itemCls}>
              <UserRound className="size-4" strokeWidth={1.5} /> {t("menu.account")}
            </Link>
            <button type="button" onClick={signOut} className={itemCls}>
              <LogOut className="size-4" strokeWidth={1.5} /> {t("menu.logout")}
            </button>
          </div>
          {err && (
            <p role="alert" className="px-3 pb-2 pt-1 text-[12.5px] text-ink-2">
              {err}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
