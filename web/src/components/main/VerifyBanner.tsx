"use client";

import { BadgeCheck, ChevronRight, Clock3, CircleAlert } from "lucide-react";
import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import { useMe } from "@/lib/me";
import { DEMO_MODE } from "@/toggle";

/**
 * For a dentist who isn't verified yet: one line on every page of FMD Main saying where their verification stands,
 * with the way to it. Gone once verified, and on the verification page itself. Backend only (the demo has its own).
 */
export function VerifyBanner() {
  const me = useMe();
  const path = usePathname();
  const status = me?.dentist_profile?.verification_status;
  if (DEMO_MODE || !status || status === "verified" || path.startsWith("/account/dentist")) return null;
  const look =
    status === "pending"
      ? { Icon: Clock3, tone: "var(--tone-warn)", text: "Your verification is with FMD's team. You'll get an email when it's done.", action: "See where it is" }
      : status === "rejected"
        ? { Icon: CircleAlert, tone: "var(--tone-bad)", text: "FMD couldn't verify your registration. See why, and send it again.", action: "See why" }
        : { Icon: BadgeCheck, tone: "var(--accent)", text: "Get verified so patients can find you: your registration, degrees and an ID check, about 10 minutes.", action: "Get verified" };
  return (
    <Link
      href="/account/dentist#verify"
      className="mb-5 flex items-center gap-3 rounded-2xl border px-4 py-3 text-[14px] text-ink-2 transition-colors hover:bg-[var(--surface-glass)]"
      style={{ borderColor: `color-mix(in srgb, ${look.tone} 40%, transparent)`, background: `color-mix(in srgb, ${look.tone} 7%, transparent)` }}
    >
      <look.Icon className="size-5 shrink-0" style={{ color: look.tone }} strokeWidth={1.9} aria-hidden />
      <span className="min-w-0 flex-1">{look.text}</span>
      <span className="hidden shrink-0 font-semibold text-ink sm:inline">{look.action}</span>
      <ChevronRight className="size-4 shrink-0 text-ink-3" strokeWidth={1.9} aria-hidden />
    </Link>
  );
}
