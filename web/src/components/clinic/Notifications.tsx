"use client";

import { Bell, X } from "lucide-react";
import Link from "@/components/Link";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/app/kit";
import { fmd } from "@/lib/fmd";
import { listNotices, markNoticesRead, type Notice } from "@/sample/clinic";
import { DEMO_MODE } from "@/toggle";
import { sectionHref } from "./sections";
import { useDismiss } from "./dismiss";

/** live mode: the person's own notifications (GET /me/notifications); their links are FMD Main pages */
type LiveN = { id: string; title: string; body: string; link: string; created_at: string; read_at: string | null };
const notices = {
  list: (clinicId: string): Promise<Notice[]> =>
    DEMO_MODE ? listNotices(clinicId) : fmd<{ items: LiveN[] }>("/me/notifications?limit=20").then((p) => p.items.map((n) => ({ id: n.id, text: `${n.title}. ${n.body}`, at: n.created_at, read: !!n.read_at, href: n.link })), () => []),
  read: (clinicId: string, items: Notice[]) => {
    const ids = items.filter((n) => !n.read).map((n) => n.id);
    return DEMO_MODE ? markNoticesRead(clinicId) : ids.length ? fmd<number>("/me/notifications/read", { body: { ids } }).catch(() => 0) : Promise.resolve(0);
  },
};

const clock = (hm: string) => {
  if (hm.includes("T")) return new Date(hm).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

/** The bell and its panel (PRD 15): a dropdown on laptops, a sheet from the bottom on phones. */
export function Notifications({ clinicId, base }: { clinicId: string; base: string }) {
  const [items, setItems] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, panel, bell);

  useEffect(() => {
    notices.list(clinicId).then(setItems);
  }, [clinicId]);

  const toggle = async () => {
    if (open) return setOpen(false);
    setOpen(true);
    await notices.read(clinicId, items);
    setItems(await notices.list(clinicId));
  };
  const unread = items.some((n) => !n.read);

  return (
    <div className="relative">
      <IconButton ref={bell} label={unread ? "Notifications, unread" : "Notifications"} aria-expanded={open} onClick={toggle}>
        <Bell className="size-[18px]" strokeWidth={1.5} />
        {unread && <span className="absolute right-2 top-2 size-2 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent-glow)]" />}
      </IconButton>
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" aria-hidden />
          <div
            ref={panel}
            role="dialog"
            aria-label="Notifications"
            className="glossy fixed inset-x-0 bottom-0 z-50 max-h-[75dvh] overflow-y-auto overscroll-contain rounded-b-none p-4 lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-0 lg:top-[calc(100%+10px)] lg:max-h-[calc(100dvh-110px)] lg:w-[420px] lg:rounded-b-[26px]"
          >
            <div className="mb-1 flex items-center justify-between">
              <p className="text-[length:calc(17px*var(--ts))] font-semibold tracking-[-0.015em] text-ink">Notifications</p>
              <IconButton label="Close notifications" className="size-9 lg:hidden" onClick={() => setOpen(false)}>
                <X className="size-4" strokeWidth={1.5} />
              </IconButton>
            </div>
            {items.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-ink-3">You&apos;re all caught up</p>
            ) : (
              <ul>
                {items.map((n) => (
                  <li key={n.id} className="border-t border-line first:border-0">
                    {(() => {
                      const body = (
                        <span className="text-[length:calc(15px*var(--ts))] font-medium leading-snug text-ink">
                          {n.text}
                          <span className="mt-1 block text-[11.5px] font-normal tabular-nums text-ink-3">{clock(n.at)}</span>
                        </span>
                      );
                      const href = n.href.startsWith("/") ? n.href : sectionHref(base, n.href);
                      return href ? (
                        <Link href={href} onClick={() => setOpen(false)} className="flex gap-3 rounded-xl px-1 py-3 hover:bg-[var(--accent-soft)]">
                          {body}
                        </Link>
                      ) : (
                        <div className="flex gap-3 px-1 py-3">{body}</div>
                      );
                    })()}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
