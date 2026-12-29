import { BriefcaseBusiness, Clock3, MapPin, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import Link from "@/components/Link";
import { Verified } from "@/components/main/explore/icons";
import { hy } from "../ProfileHybrid";
import { QUALIFICATIONS, TYPES, type Employer, type Job } from "@/sample/jobs";

export const postedAgo = (iso: string) => {
  const d = Math.round((Date.now() - Date.parse(iso)) / 86_400_000);
  return d < 1 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
};

/** The employer's mark: initials on a tile (dentist space: ink; team: accent). */
export function EmployerLogo({ e, size = 52, dark = false }: { e: Pick<Employer, "logo" | "name">; size?: number; dark?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center font-extrabold tracking-[-0.02em] ${dark ? "bg-[var(--midnight)] text-white" : "bg-[var(--accent-soft)] text-[var(--accent)]"}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), fontSize: Math.round(size * 0.34) }}
    >
      {e.logo}
    </span>
  );
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
/** "₹50,000 to ₹75,000" + "a month, plus 10% of fees": the number leads. */
export const payParts = (j: Pick<Job, "salary" | "role" | "pay_basis" | "share">): [string, string] => {
  const share = j.pay_basis && j.pay_basis !== "fixed" && j.share ? `${j.share}%` : null;
  if (!j.salary) return share ? [share, "of treatment fees"] : ["Pay not shared", ""];
  const { min, max } = j.salary;
  return [min === max ? inr(min) : `${inr(min)} to ${inr(max)}`, `${j.role === "locum" ? "a day" : "a month"}${share ? `, plus ${share} of fees` : ""}`];
};
export const payText = (j: Parameters<typeof payParts>[0]) => payParts(j).join(" ").trim();
export const experience = (j: Pick<Job, "min_years">) => (j.min_years ? `${j.min_years}+ years` : "Freshers welcome");

/** A listing as a card: who, how much, and the facts that decide a click. */
export function JobCard({ j }: { j: Job }) {
  const [amount, per] = payParts(j);
  return (
    <Link
      href={`/jobs/${j.id}`}
      className={`${hy.card} flex w-full flex-col gap-3 transition-colors hover:border-line-strong`}
    >
      <span className="flex items-center gap-3">
        <EmployerLogo e={j.employer} size={48} dark />
        <span className="min-w-0 flex-1">
          <span className="block text-[length:calc(17px*var(--ts))] font-semibold leading-snug tracking-[-0.01em] text-ink">{j.title}</span>
          <span className="flex items-center gap-1.5 text-[14px] text-ink-3">
            <span className="truncate">{j.employer.name}</span>
            {j.employer.verified && <Verified size={14} />}
          </span>
        </span>
      </span>
      <span className="text-[length:calc(21px*var(--hs))] font-bold leading-tight tracking-[-0.015em] text-ink">
        {amount} {per && <span className="text-[14px] font-normal tracking-normal text-ink-3">{per}</span>}
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] text-ink-2">
        <Fact icon={MapPin}>{[j.area, j.city].filter(Boolean).join(", ")}</Fact>
        <Fact icon={BriefcaseBusiness}>{TYPES[j.type]}</Fact>
        <Fact icon={Clock3}>{experience(j)}</Fact>
      </span>
      <span className="mt-auto flex flex-wrap justify-between gap-x-3 text-[14px] text-ink-3">
        <span>{j.specialization ?? QUALIFICATIONS[j.qualification]}</span>
        <span>{postedAgo(j.posted_at)}</span>
      </span>
    </Link>
  );
}

const Fact = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5">
    <Icon aria-hidden className="size-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} /> {children}
  </span>
);
