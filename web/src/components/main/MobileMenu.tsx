"use client";

import {
  Bell,
  Briefcase,
  CircleHelp,
  Compass,
  House,
  LogIn,
  LogOut,
  Menu,
  Search,
  MessagesSquare,
  Settings,
  Sparkles,
  UserRound,
  X,
  Building2,
  GraduationCap,
} from "lucide-react";
import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { fmtPhone, initials } from "@/lib/fmd";
import { logout, useMe } from "@/lib/me";
import { useDemoUser } from "@/lib/useDemoUser";
import { Keep } from "./explore/icons";
import { workspacesOf } from "@/lib/workspaces";

type Icon = ComponentType<{ className?: string; strokeWidth?: number }>;
type Entry = [href: string, label: string, Icon: Icon];
const GO: Entry[] = [
  ["/", "Home", House],
  ["/assistant", "Ask FMD AI", Sparkles],
  ["/dentists", "Find a dentist", Search],
  ["/explore", "Explore", Compass],
  ["/messages", "Chats", MessagesSquare],
  ["/jobs", "Jobs", Briefcase],
];
const YOU: Entry[] = [
  ["/account", "Your profile", UserRound],
  ["/notifications", "Notifications", Bell],
  ["/saved", "Saved", Keep],
  ["/concierge/enquiries", "FMD Edge requests", Sparkles],
  ["/account/settings", "Settings", Settings],
  ["/help", "Help", CircleHelp],
];

/**
 * Phones and tablets: the header's one button, ☰, opening a sidebar with everything (pages, your account, log out).
 * Desktop keeps the full header.
 */
export function MobileMenu({
  sections = [],
  account = true,
  className = "lg:hidden",
}: {
  /** the homepage's own sections (#assistant, #treatments…), listed first */
  sections?: { href: string; label: string }[];
  /** the signed-in parts and Log in/out (off when the site hides accounts) */
  account?: boolean;
  /** where the ☰ shows: the app below desktop, the homepage below its full link bar */
  className?: string;
}) {
  const me = useMe();
  const { user: demo } = useDemoUser();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = () => setOpen(false);
  // the sidebar is drawn at the top of the page (a portal), above the header and the tab bar; only in the browser
  const browser = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // Esc closes it; while open, the page behind doesn't scroll
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const on = (href: string) => (href === "/" ? path === "/" : path === href || (path.startsWith(`${href}/`) && !GO.some(([h]) => h !== href && h.startsWith(href) && path.startsWith(h))));
  const signOut = async () => {
    setErr(null);
    try {
      await logout();
      close();
      router.push("/");
    } catch {
      setErr("Couldn't log out. Check your connection and try again.");
    }
  };
  const item = (href: string, label: string, Icon: Icon) => (
    <Link
      key={href}
      href={href}
      onClick={close}
      aria-current={on(href) ? "page" : undefined}
      className={`flex items-center gap-3.5 rounded-xl px-3 py-3 text-[length:calc(15px*var(--ts))] transition-colors ${on(href) ? "bg-[var(--accent-soft)] font-semibold text-[var(--headline-accent)]" : "text-ink-2 hover:bg-ink/[0.06] hover:text-ink"}`}
    >
      <Icon className="size-5" strokeWidth={1.75} /> {label}
    </Link>
  );

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Menu"
        aria-expanded={open}
        className="grid size-11 place-items-center rounded-full border border-line bg-[var(--surface-glass)] text-ink hover:bg-ink/[0.08]"
      >
        <Menu className="size-5" strokeWidth={1.75} />
      </button>

      {browser &&
        createPortal(
      <div aria-hidden={!open} inert={!open}>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close menu"
          onClick={close}
          className={`fixed inset-0 z-[70] bg-black/60 transition-[opacity,visibility] duration-500 ${open ? "opacity-100 backdrop-blur-[2px]" : "invisible opacity-0"}`}
        />
        <nav
          aria-label="Menu"
          className={`fixed inset-y-0 right-0 z-[71] flex w-[86%] max-w-[340px] flex-col border-l border-line bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-[translate] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            open ? "translate-x-0 shadow-[-20px_0_60px_var(--shadow)]" : "translate-x-full"
          }`}
        >
          {/* who's signed in */}
          <div className="flex items-center gap-3 border-b border-line p-4">
            {me && account ? (
              <Link href="/account" onClick={close} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--surface-elevated)] text-[length:calc(15px*var(--ts))] font-semibold text-ink ring-2 ring-[rgb(var(--accent-rgb)/0.6)]">{initials(me.full_name)}</span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-[length:calc(16px*var(--ts))] font-semibold text-ink">{me.full_name}</span>
                  <span className="block text-[13px] text-ink-3">{fmtPhone(me.phone)}</span>
                </span>
              </Link>
            ) : (
              <span className="flex-1 text-[length:calc(17px*var(--ts))] font-semibold text-ink">Menu</span>
            )}
            <button type="button" onClick={close} aria-label="Close menu" className="grid size-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-ink/[0.06] hover:text-ink">
              <X className="size-5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
            {sections.length > 0 && (
              <>
                <p className="px-3 pb-1.5 pt-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3">On this page</p>
                <div className="mb-4 grid gap-0.5">
                  {sections.map((x) => (
                    <a key={x.href} href={x.href} onClick={close} className="flex items-center rounded-xl px-3 py-3 text-[length:calc(15px*var(--ts))] text-ink-2 transition-colors hover:bg-ink/[0.06] hover:text-ink">
                      {x.label}
                    </a>
                  ))}
                </div>
              </>
            )}
            {account && (
              <div data-staging>
            {workspacesOf(me, demo).length > 0 && (
              <>
                <p className="px-3 pb-1.5 pt-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3">Your workspaces</p>
                <div className="mb-4 grid gap-0.5">
                  {workspacesOf(me, demo).map((w) => (
                    <Link key={w.href} href={w.href} onClick={close} className="flex items-center gap-3.5 rounded-xl px-3 py-3 text-[length:calc(15px*var(--ts))] text-ink transition-colors hover:bg-ink/[0.06]">
                      {w.kind === "clinic" ? <Building2 className="size-5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} /> : <GraduationCap className="size-5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />}
                      <span className="min-w-0">
                        <span className="block font-medium">{w.title}</span>
                        <span className="block truncate text-[13px] text-ink-3">{w.detail}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </>
            )}
            <p className="px-3 pb-1.5 pt-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3">Go to</p>
            <div className="grid gap-0.5">{GO.map(([h, l, I]) => item(h, l, I))}</div>
            {me && (
              <>
                <p className="px-3 pb-1.5 pt-5 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3">You</p>
                <div className="grid gap-0.5">{YOU.map(([h, l, I]) => item(h, l, I))}</div>
              </>
            )}
              </div>
            )}
          </div>

          {account && (
          <div data-staging className="border-t border-line p-3">
            {err && <p role="alert" className="px-3 pb-2 text-[12.5px] text-ink-2">{err}</p>}
            {me ? (
              <button type="button" onClick={signOut} className="flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-[length:calc(15px*var(--ts))] font-medium text-[var(--tone-bad)] hover:bg-ink/[0.06]">
                <LogOut className="size-5" strokeWidth={1.75} /> Log out
              </button>
            ) : (
              <Link
                href={path === "/" ? "/login" : `/login?next=${encodeURIComponent(path)}`}
                onClick={close}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--accent)_78%,black)] text-[length:calc(15px*var(--ts))] font-semibold text-white hover:bg-[color-mix(in_srgb,var(--accent)_90%,black)]"
              >
                <LogIn className="size-5" strokeWidth={1.75} /> Log in
              </Link>
            )}
          </div>
          )}
        </nav>
      </div>,
          document.body,
        )}
    </div>
  );
}
