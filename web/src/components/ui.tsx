"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Homepage motion vocabulary (mirrors --ease-settle / --dur-* in globals.css). Motion explains a change: something
 * arrives (reveal, once), changes place (move) or changes state (quick). Nothing loops unless it carries meaning,
 * and every caller drops movement under reduced motion.
 */
export const MOTION = {
  ease: [0.16, 1, 0.3, 1] as const,
  quick: 0.3,
  move: 0.7,
  reveal: 0.9,
};

/**
 * A small rise as a section enters the viewport. Never a fade and never a wait: the content is readable the moment it is
 * on screen, however fast the page was scrolled (hidden-until-seen read as "still loading"). With reduced motion it is
 * simply there: useReducedMotion() is null during SSR, so the [data-reveal] rule in globals.css covers the first paint.
 */
export function Reveal({
  children,
  className = "",
  y = 18,
}: {
  children: ReactNode;
  className?: string;
  y?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      data-reveal=""
      className={className}
      initial={{ y }}
      whileInView={{ y: 0 }}
      viewport={{ once: true }}
      transition={reduced ? { duration: 0 } : { duration: 0.45, ease: MOTION.ease }}
    >
      {children}
    </motion.div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
  center = false,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: { label: string; href: string };
  center?: boolean;
}) {
  return (
    <Reveal
      className={`mb-8 flex flex-col gap-3 sm:mb-10 ${center ? "items-center text-center" : "sm:flex-row sm:items-end sm:justify-between"}`}
    >
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow mb-3.5">{eyebrow}</p>}
        <h2 className="type-h2">{title}</h2>
        {description && <p className={`type-lede mt-4 ${center ? "mx-auto" : ""}`}>{description}</p>}
      </div>
      {action && (
        <a href={action.href} className="group inline-flex shrink-0 items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
          {action.label}
          <ArrowRight className="arrow-nudge size-4" strokeWidth={1.5} />
        </a>
      )}
    </Reveal>
  );
}

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[var(--container-max)] px-4 sm:px-6 lg:px-10 ${className}`}>{children}</div>;
}

export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full border border-line bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] text-ink-2">{children}</span>
  );
}
