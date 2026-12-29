"use client";

import { Bell, CalendarDays, CreditCard, Megaphone, ShieldCheck, Sparkles } from "lucide-react";
import Link from "@/components/Link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, IconButton, Tag } from "@/components/app/kit";
import { useDismiss } from "@/components/clinic/dismiss";
import { when } from "@/lib/format";
import { fmd } from "@/lib/fmd";
import { useMe, useRequireMe } from "@/lib/me";
import { DEMO_MODE } from "@/toggle";
import type { Kind, Notification } from "@/sample/notifications";

const ICON: Record<Kind, typeof Bell> = { booking: CalendarDays, reminder: CalendarDays, edge: Sparkles, payment: CreditCard, security: ShieldCheck, post: Megaphone };
/** a few demo events happen on a timer, so the bell checks again now and then */
const REFRESH_MS = DEMO_MODE ? 10_000 : 60_000;
const CHANGED = "fmd:notifications";

type Live = { items: { id: string; kind: string; title: string; body: string; link: string; created_at: string; read_at: string | null }[]; unread: number };
/** Keshav's kinds are free text; pick the icon by what it's about */
const kindOf = (k: string): Kind =>
  /pay|bill|refund|deposit|settle|credit/.test(k) ? "payment" : /appoint|visit|book|remind/.test(k) ? "booking" : /post|comment|like|follow|collab|repost/.test(k) ? "post" : /secur|login|account|erasure/.test(k) ? "security" : "reminder";
/** live mode: GET /me/notifications, POST /me/notifications/read {ids} */
const live = {
  list: () => fmd<Live>("/me/notifications?limit=30").then((p) => p.items.map((n): Notification => ({ id: n.id, kind: kindOf(n.kind), title: n.title, body: n.body, at: n.created_at, href: n.link, read: !!n.read_at }))),
  read: (ids: string[]) => fmd<number>("/me/notifications/read", { body: { ids } }),
};

function useNotifications() {
  const me = useMe();
  const [list, setList] = useState<Notification[] | null>(null);
  const userId = me?.id;
  const signedUp = me?.created_at;
  const load = useCallback(() => {
    if (userId && !DEMO_MODE) return void live.list().then(setList, () => setList((l) => l ?? []));
    if (userId && signedUp) import("@/sample/notifications").then((m) => m.listNotifications(userId, signedUp)).then(setList);
  }, [userId, signedUp]);
  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    window.addEventListener(CHANGED, load); // the bell and the page stay in step
    return () => (clearInterval(t), window.removeEventListener(CHANGED, load));
  }, [load]);
  const read = async (ids: string[]) => {
    if (userId && !DEMO_MODE) await live.read(ids).catch(() => 0);
    else if (userId) await (await import("@/sample/notifications")).markRead(userId, ids);
    window.dispatchEvent(new Event(CHANGED));
  };
  return { me, list, read };
}

/** One notification, Notification Centre style: an icon tile, the title with its time on the right, the message, and a
 *  blue dot while unread. `frosted` gives it its own glass card (the /notifications page). */
function Item({ n, onOpen, frosted = false }: { n: Notification; onOpen: () => void; frosted?: boolean }) {
  const Icon = ICON[n.kind];
  return (
    <Link
      href={n.href}
      onClick={onOpen}
      className={`type-read flex gap-3 transition-[background-color,scale] duration-150 active:scale-[0.99] ${
        frosted ? "frost rounded-[22px] p-4 hover:bg-[rgb(255_255_255/0.04)]" : `rounded-[16px] px-3 py-3 hover:bg-[var(--surface-glass)] ${n.read ? "" : "bg-[var(--accent-soft)]"}`
      }`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[rgb(var(--accent-rgb)/0.16)] text-[var(--accent)]">
        <Icon className="size-[19px]" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          {!n.read && <span aria-hidden className="mt-[7px] size-2 shrink-0 rounded-full bg-[var(--accent)]" />}
          <span className="min-w-0 flex-1 text-[length:calc(15px*var(--ts))] font-semibold leading-[1.3] tracking-[-0.012em] text-ink">
            {n.title}
            {!n.read && <span className="sr-only"> (unread)</span>}
          </span>
        </span>
        <span className="mt-1 block text-[14px] leading-[1.45] text-ink-2">{n.body}</span>
        <time dateTime={n.at} className="mt-1 block text-[11.5px] tabular-nums text-ink-3">
          {when(Date.parse(n.at))}
        </time>
      </span>
    </Link>
  );
}

/** The bell in the app shell: unread count and the latest few. */
export function NotificationsBell() {
  const { me, list, read } = useNotifications();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, box, btn);
  if (!me || !list) return null;
  const unread = list.filter((n) => !n.read).length;
  return (
    <div className="relative">
      <IconButton ref={btn} label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Bell className="size-[18px]" strokeWidth={1.5} />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-[var(--accent)] px-1 text-[11px] font-semibold text-[var(--button-primary-fg)]">{unread > 9 ? "9+" : unread}</span>}
      </IconButton>
      {open && (
        <div ref={box} className="glossy fixed right-3 top-[84px] z-50 flex max-h-[calc(100dvh-100px)] w-[420px] max-w-[calc(100vw-24px)] flex-col p-2 sm:right-5 lg:absolute lg:right-0 lg:top-[calc(100%+10px)]">
          <div className="flex shrink-0 items-center justify-between px-3 pb-2 pt-2">
            <p className="text-[length:calc(17px*var(--ts))] font-semibold tracking-[-0.015em] text-ink">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={() => read(list.map((n) => n.id))} className="text-[12.5px] text-ink-3 hover:text-ink">
                Mark all read
              </button>
            )}
          </div>
          <div className="grid min-h-0 flex-1 gap-1 overflow-y-auto overscroll-contain rounded-[18px]">
            {list.slice(0, 5).map((n) => (
              <Item key={n.id} n={n} onOpen={() => (read([n.id]), close())} />
            ))}
          </div>
          <Link href="/notifications" onClick={close} className="mt-1 shrink-0 rounded-[16px] py-2.5 text-center text-[14px] font-semibold text-[var(--headline-accent)] hover:bg-[var(--surface-glass)]">
            See all
          </Link>
        </div>
      )}
    </div>
  );
}

/* ---------------- /notifications ---------------- */

export function NotificationsPage() {
  useRequireMe();
  const { list, read } = useNotifications();
  if (!list) return <div className="app-panel h-48 animate-pulse" aria-busy />;
  const groups = [
    ["New", list.filter((n) => !n.read)],
    ["Earlier", list.filter((n) => n.read)],
  ] as const;
  return (
    <div className="type-read mx-auto grid w-full max-w-[640px] gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="flex flex-wrap items-center gap-3 text-[length:calc(30px*var(--hs))] font-semibold leading-tight tracking-[-0.028em] text-ink">
          Notifications <Tag tone="muted">Demo</Tag>
        </h1>
        {groups[0][1].length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => read(list.map((n) => n.id))}>
            Mark all read
          </Button>
        )}
      </div>
      <div className="frost-stage grid gap-7">
        {list.length === 0 && <p className="frost rounded-[22px] p-6 text-center text-[length:calc(15px*var(--ts))] text-ink-2">You&apos;re all caught up.</p>}
        {groups.map(
          ([title, items]) =>
            items.length > 0 && (
              <section key={title} aria-labelledby={`n-${title}`} className="grid gap-2.5">
                <h2 id={`n-${title}`} className="px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                  {title}
                </h2>
                <ul className="grid gap-2.5">
                  {items.map((n) => (
                    <li key={n.id}>
                      <Item n={n} frosted onOpen={() => read([n.id])} />
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )}
      </div>
      <p className="text-[13px] leading-relaxed text-ink-3">
        Choose how these reach you (SMS, WhatsApp, email or app) in{" "}
        <Link href="/account/privacy" className="font-medium text-ink underline underline-offset-4">
          Privacy and data
        </Link>
        . Notifications never include health details.
      </p>
    </div>
  );
}
