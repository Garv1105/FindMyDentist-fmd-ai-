"use client";

import { Bookmark, BookmarkCheck, CalendarClock, Film, LayoutGrid, MapPin, Plus, Star } from "lucide-react";
import Link from "@/components/Link";
import { useState } from "react";
import { Tag } from "@/components/app/kit";
import { Avatar } from "@/components/providers";
import { dayLabel, feeRange, timeLabel } from "@/lib/format";
import { PostFeed } from "../../explore/PostFeed";
import { PostGrid, ReelGrid } from "../../PostGrid";
import { hy, HybridHeader, HybridTabs, type Trust } from "../../ProfileHybrid";
import { ViewToggle, type PostView } from "../../ProfileLayout";
import { BookingCard, Clinic, Overview, Ratings } from "./HybridPanels";
import { ClaimNote, fbCard, NoPosts, PROFILE_TABS } from "./parts";
import type { DentistView } from "./useDentistProfile";

/**
 * A dentist's profile, answering a patient's questions in the order they ask them: who is this and can I trust them
 * (the header), when, how much and how good (the row of facts under it), then the details in tabs, with the booking
 * card beside every tab on wide screens and first on phones.
 */
export function HybridLayout({ v }: { v: DentistView }) {
  const { p, avail, c, bookable, tabs, ratings, tab, pickTab, saved, save, followed, follow, bookLabel } = v;
  const trust: Trust = p.verification.status === "verified" ? "verified" : null;
  const SaveIcon = saved ? BookmarkCheck : Bookmark;
  const next = avail.mode === "live" ? avail.slots[0] : undefined;
  const score = ratings?.averages.overall;

  return (
    <div className="grid grid-cols-1 gap-4">
      <HybridHeader
        trust={trust}
        cover={p.cover}
        photo={<Avatar p={p} className="size-[112px] !rounded-full !border-0 sm:size-[144px] [&>div]:!text-[40px]" />}
        title={<h1 className="text-[length:calc(30px*var(--hs))] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[length:calc(34px*var(--hs))]">{p.name}</h1>}
        badges={p.demo ? <Tag tone="muted">Demo</Tag> : undefined}
        headline={
          <>
            <p className="text-[length:calc(18px*var(--ts))] text-ink">{p.specialty}</p>
            {c ? (
              <Link href={`/clinics/${c.id}`} className={`mt-0.5 inline-flex items-center gap-1.5 rounded hover:text-ink hover:underline ${hy.focus}`}>
                <MapPin aria-hidden className="size-[18px] shrink-0 text-ink-3" strokeWidth={1.75} /> {[c.name, c.area, c.city].filter(Boolean).join(", ")}
              </Link>
            ) : (
              <p className="mt-0.5">{p.qualifications.map((q) => q.split(/[ ,(]/)[0]).join(", ")}</p>
            )}
          </>
        }
        actions={
          <>
            {bookable && (
              <Link href={`/book/${p.id}`} className={`${hy.primary} min-w-0 flex-1 whitespace-nowrap max-sm:!px-3 sm:flex-none`}>
                <CalendarClock aria-hidden className="size-[18px]" strokeWidth={2} /> {bookLabel}
              </Link>
            )}
            <button type="button" onClick={follow} aria-pressed={followed} className={`${hy.secondary} max-sm:!px-3`}>
              {!followed && <Plus aria-hidden className="size-[18px] max-sm:hidden" strokeWidth={2.25} />}
              {followed ? "Following" : "Follow"}
            </button>
            <button type="button" onClick={save} aria-pressed={saved} aria-label={saved ? "Saved" : "Save"} title={saved ? "Saved" : "Save"} className={hy.icon}>
              <SaveIcon aria-hidden className="size-5" strokeWidth={1.9} />
            </button>
          </>
        }
        facts={[
          { label: "Next appointment", value: next ? `${dayLabel(next)}, ${timeLabel(next)}` : bookable ? "On request" : "Not bookable yet" },
          { label: "Consultation fee", value: p.fee ? feeRange(p.fee) : "Ask the clinic" },
          {
            label: "Patient rating",
            value: score ? (
              <span className="inline-flex items-center gap-1.5">
                <Star aria-hidden className="size-[18px] fill-amber-300 text-amber-300" /> {score.toFixed(1)} <span className="font-normal text-ink-3">({ratings.count})</span>
              </span>
            ) : (
              "No ratings yet"
            ),
            onClick: score ? () => pickTab("reviews") : undefined,
          },
          { label: "Experience", value: p.experienceYears ? `${p.experienceYears} years` : "Not listed" },
        ]}
        tabs={<HybridTabs tabs={PROFILE_TABS.filter(([t]) => (tabs as readonly string[]).includes(t))} value={tab} onChange={pickTab} />}
      />
      <ClaimNote v={v} />

      <div className={`grid items-start gap-4 ${bookable ? "lg:grid-cols-[minmax(0,1fr)_352px]" : ""}`}>
        {bookable && (
          <div className="lg:sticky lg:top-[148px] lg:order-last">
            <BookingCard v={v} />
          </div>
        )}
        <div key={tab} role="tabpanel" className="fmd-enter min-w-0">
          {tab === "overview" && <Overview v={v} />}
          {tab === "posts" && <Posts v={v} />}
          {tab === "reviews" && <Ratings v={v} />}
          {tab === "clinic" && <Clinic v={v} />}
        </div>
      </div>
    </div>
  );
}

/** Their posts and reels, as a grid or a list. */
function Posts({ v }: { v: DentistView }) {
  const { me, p, posts, reload } = v;
  const [view, setView] = useState<PostView>("grid");
  const [kind, setKind] = useState<"posts" | "reels">("posts");
  const reels = posts.filter((x) => x.kind === "video");
  const shown = kind === "reels" ? reels : posts;
  if (!posts.length)
    return (
      <div className={fbCard}>
        <NoPosts name={p.name} />
      </div>
    );
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex items-center justify-between gap-3">
        <div role="group" aria-label="Posts or reels" className="flex gap-1 rounded-xl bg-ink/[0.05] p-1">
          {(
            [
              ["posts", "All posts", LayoutGrid, posts.length],
              ["reels", "Reels", Film, reels.length],
            ] as const
          ).map(([k, label, Icon, n]) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`flex min-h-11 items-center gap-2 rounded-lg px-4 text-[15px] font-medium transition-colors ${hy.focus} ${kind === k ? "bg-ink/[0.1] text-ink" : "text-ink-3 hover:text-ink"}`}
            >
              <Icon aria-hidden className="size-[18px]" strokeWidth={1.9} /> {label} <span className="tabular-nums text-ink-3">{n}</span>
            </button>
          ))}
        </div>
        <ViewToggle value={view} onChange={setView} />
      </div>
      {!shown.length ? (
        <p className={`${fbCard} py-12 text-center text-[length:calc(16px*var(--ts))] text-ink-2`}>No reels yet. When {p.name} shares a short video, it shows here.</p>
      ) : view === "list" ? (
        <PostFeed posts={shown} userId={me?.id ?? null} onChange={reload} />
      ) : kind === "reels" ? (
        <ReelGrid posts={shown} />
      ) : (
        <PostGrid posts={shown} square />
      )}
    </div>
  );
}
