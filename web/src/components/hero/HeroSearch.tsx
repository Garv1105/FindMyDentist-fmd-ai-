import Form from "next/form";
import { MapPin, Search, ShieldCheck } from "lucide-react";
import Link from "@/components/Link";

const CHIPS = ["Toothache", "Cleaning", "Root canal", "Braces", "Kids", "Emergency"];
const TRUST = ["Registration checked", "Fees shown up front", "No booking charge"];

/** Home hero, draft A (search first) with draft B's headline. Submits to /dentists?q=&loc= (lib/dentistFilters). */
export function HeroSearch({ size }: { size: string }) {
  return (
    <div className="mx-auto grid max-w-[880px] justify-items-center">
      <h1 className={`text-balance font-light leading-[1.04] tracking-[-0.04em] ${size}`}>
        <span className="headline-silver">The right dentist, </span>
        <span className="font-normal" style={{ color: "var(--headline-accent)", textShadow: "0 0 40px var(--accent-glow)" }}>
          without the guesswork
        </span>
      </h1>
      <p className="mt-4 max-w-[560px] text-balance text-[length:calc(16.5px*var(--ts))] leading-relaxed text-ink-2">
        Every dentist is checked by FMD. Pick a time that suits you and the clinic confirms it.
      </p>

      <Form
        action="/dentists"
        role="search"
        className="mt-7 grid w-full max-w-[760px] gap-1.5 rounded-[28px] border border-line-strong bg-[rgb(8_12_24/0.72)] p-1.5 text-left shadow-[0_20px_60px_rgb(0_0_0/0.45)] backdrop-blur-md sm:grid-cols-[1.25fr_1fr_auto] sm:rounded-full"
      >
        <label className="flex min-w-0 items-center gap-3 rounded-full px-4 py-2 focus-within:bg-[rgb(255_255_255/0.05)]">
          <Search className="size-4 shrink-0 text-ink-3" strokeWidth={1.9} aria-hidden />
          <span className="grid min-w-0 flex-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">What&apos;s the problem?</span>
            <input name="q" className="min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-4" placeholder="Toothache, cleaning, braces…" />
          </span>
        </label>
        <label className="flex min-w-0 items-center gap-3 rounded-full px-4 py-2 focus-within:bg-[rgb(255_255_255/0.05)] sm:border-l sm:border-line">
          <MapPin className="size-4 shrink-0 text-ink-3" strokeWidth={1.9} aria-hidden />
          <span className="grid min-w-0 flex-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Area</span>
            <input name="loc" autoComplete="address-level2" className="min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-4" placeholder="Area or city" />
          </span>
        </label>
        <button type="submit" className="h-12 rounded-full bg-[var(--accent)] px-6 text-[15px] font-semibold text-white transition-[filter] hover:brightness-110 sm:h-auto">
          Find a dentist
        </button>
      </Form>

      <ul className="mt-4 flex flex-wrap justify-center gap-2">
        {CHIPS.map((c) => (
          <li key={c}>
            <Link href={`/dentists?q=${encodeURIComponent(c)}`} className="inline-flex h-9 items-center rounded-full border border-line bg-[rgb(255_255_255/0.03)] px-3.5 text-[13.5px] text-ink-2 hover:border-line-strong hover:text-ink">
              {c}
            </Link>
          </li>
        ))}
      </ul>
      <ul className="mt-5 hidden flex-wrap justify-center gap-x-5 sm:flex gap-y-1.5 text-[13px] text-ink-3">
        {TRUST.map((t) => (
          <li key={t} className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-[var(--accent)]" strokeWidth={2} aria-hidden /> {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
