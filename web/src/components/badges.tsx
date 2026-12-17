import { BadgeCheck, Megaphone } from "lucide-react";

/** Verification and paid promotion are deliberately different visual languages. */
export function VerifiedBadge() {
  return (
    <span
      title="Credentials checked by FMD"
      className="inline-flex w-fit items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[10.5px] font-medium tracking-wide text-ink-2"
    >
      <BadgeCheck className="size-3" strokeWidth={1.75} />
      Verified
    </span>
  );
}

export function SponsoredBadge() {
  return (
    <span
      title="Paid placement - not a clinical endorsement"
      className="inline-flex w-fit items-center gap-1 rounded-full border border-dashed border-line-strong px-2 py-0.5 text-[10.5px] uppercase tracking-[0.12em] text-ink-3"
    >
      <Megaphone className="size-3" strokeWidth={1.5} />
      Sponsored
    </span>
  );
}
