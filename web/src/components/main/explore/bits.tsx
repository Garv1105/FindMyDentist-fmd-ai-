import type { ReactNode } from "react";

/** A post's square cover: one of a few soft gradients, picked by topic so a topic always looks the same. */
const COVERS = [
  "from-[rgb(var(--accent-rgb)/0.35)] via-indigo-500/20",
  "from-emerald-500/30 via-teal-500/15",
  "from-amber-500/30 via-rose-500/15",
  "from-fuchsia-500/30 via-violet-500/15",
  "from-cyan-500/30 via-blue-500/15",
];
export const coverOf = (topic: string) => COVERS[[...topic].reduce((a, c) => a + c.charCodeAt(0), 0) % COVERS.length];

/** The story-style ring, in the site's blue, around any avatar; it squares off whatever it holds. */
export function Ring({ children, className = "", round = false }: { children: ReactNode; className?: string; round?: boolean }) {
  return (
    <span className={`block w-fit bg-[var(--accent)] p-[2px] ${round ? "rounded-full" : "rounded-[34%]"} ${className}`}>
      <span className={`block bg-[var(--surface)] p-[2px] ${round ? "rounded-full [&>*]:!rounded-full" : "rounded-[32%] [&>*]:!rounded-[30%]"}`}>{children}</span>
    </span>
  );
}

/** A list of full posts, as on a profile's feed tab. */
