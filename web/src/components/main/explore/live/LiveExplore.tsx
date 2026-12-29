"use client";

import { BadgeCheck, Bookmark, Flag, Heart, Link2, MessageCircle, PenSquare, Repeat2, Sparkles } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { Button, ButtonLink, Empty, Panel, Tag } from "@/components/app/kit";
import { fieldCls, Sheet } from "@/components/app/Sheet";
import { ErrorLine, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { ago, content, type Actor, type Comment, type FeedItem, type FeedPage, type Post } from "@/lib/api/content";
import { useMe } from "@/lib/me";

type Tab = "foryou" | "following" | "saved";

/** Signed out, an action sends you to log in and back here. */
function useGate() {
  const me = useMe();
  const router = useRouter();
  return (fn: () => void) => () => (me ? fn() : router.push(`/login?next=${encodeURIComponent(location.pathname)}`));
}

/** The FMD feed on Keshav's backend: For you (optionally by topic), Following, Saved, with "Load more" by cursor. */
export function LiveFeed() {
  const me = useMe();
  const [tab, setTab] = useState<Tab>("foryou");
  const [topic, setTopic] = useState<string | null>(null);
  const topics = useLoad(() => content.topics());
  const [page, setPage] = useState<FeedPage | null>(null);
  const [err, setErr] = useState("");
  const load = (cursor?: string | null) =>
    (tab === "saved" ? content.saved(cursor) : content.feed(tab, tab === "foryou" ? topic : null, cursor)).then(
      (p) => setPage((old) => (cursor && old ? { items: [...old.items, ...p.items], next_cursor: p.next_cursor } : p)),
      (e: Error) => setErr(e.message),
    );
  const reset = () => (setPage(null), setErr(""));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload on tab or topic only
  }, [tab, topic]);

  const tabs: [Tab, string][] = me ? [["foryou", "For you"], ["following", "Following"], ["saved", "Saved"]] : [["foryou", "For you"]];
  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[length:calc(26px*var(--hs))] font-semibold text-ink">Explore</h1>
        {me && (
          <span className="flex gap-2">
            <ButtonLink href="/explore/mine" variant="secondary" size="sm">
              Your posts
            </ButtonLink>
            <ButtonLink href="/explore/new" size="sm">
              <PenSquare className="size-4" strokeWidth={1.75} /> New post
            </ButtonLink>
          </span>
        )}
      </div>
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Feed" className="flex gap-1 border-b border-line">
          {tabs.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => (reset(), setTab(k))} className={`-mb-px border-b-2 px-3 py-2 text-[14.5px] ${tab === k ? "border-[var(--accent)] font-medium text-ink" : "border-transparent text-ink-3 hover:text-ink"}`}>
              {l}
            </button>
          ))}
        </div>
      )}
      {tab === "foryou" && !!topics.data?.length && (
        <div role="group" aria-label="Topics" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {[{ code: "", label: "All" }, ...topics.data].map((t) => (
            <button key={t.code || "all"} type="button" aria-pressed={(topic ?? "") === t.code} onClick={() => (reset(), setTopic(t.code || null))} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13.5px] ${(topic ?? "") === t.code ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      <ErrorLine>{err}</ErrorLine>
      {!page ? (
        !err && <Panel className="h-96 motion-safe:animate-pulse" aria-busy />
      ) : page.items.length === 0 ? (
        <Empty
          title={tab === "following" ? "Nothing from people you follow yet" : tab === "saved" ? "No saved posts" : "No posts yet"}
          hint={tab === "following" ? "Follow dentists and clinics from their posts to see them here." : tab === "saved" ? "Tap the bookmark on a post to keep it here." : "Verified dentists and clinics post here. Check back soon."}
        />
      ) : (
        <ul className="grid gap-4">
          {page.items.map((it) => (
            <li key={`${it.post.id}-${it.reposted_by?.id ?? ""}`}>
              <PostCard item={it} onChange={(p) => setPage((pg) => pg && { ...pg, items: pg.items.map((x) => (x.post.id === p.id ? { ...x, post: p } : x)) })} />
            </li>
          ))}
        </ul>
      )}
      {page?.next_cursor && (
        <Button variant="secondary" className="justify-self-center" onClick={() => void load(page.next_cursor)}>
          Load more
        </Button>
      )}
    </div>
  );
}

function Who({ a, at }: { a: Post["author"]; at?: string | null }) {
  return (
    <Link href={`/explore/u/${a.handle}`} className="flex min-w-0 items-center gap-3 hover:opacity-90">
      {a.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by the backend
        <img src={a.avatar_url} alt="" className="size-10 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] font-semibold text-ink">
          {a.name.replace(/^Dr\.?\s*/i, "").charAt(0)}
        </span>
      )}
      <span className="min-w-0">
        <span className="flex items-center gap-1 truncate text-[15px] font-medium text-ink">
          {a.name} <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
        </span>
        <span className="block truncate text-[13px] text-ink-3">
          {a.subtitle}
          {at && ` · ${ago(at)}`}
        </span>
      </span>
    </Link>
  );
}

function Photos({ post }: { post: Post }) {
  const [i, setI] = useState(0);
  if (!post.media.length) return null;
  const m = post.media[i];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element -- served by the backend at its own sizes */}
      <img src={m.url} alt={m.alt_text || ""} width={m.width} height={m.height} loading="lazy" className="mx-auto block max-h-[560px] w-full object-contain" />
      {post.media.length > 1 && (
        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
          {post.media.map((x, k) => (
            <button key={x.id} type="button" aria-label={`Photo ${k + 1} of ${post.media.length}`} aria-current={k === i} onClick={() => setI(k)} className={`size-2.5 rounded-full ${k === i ? "bg-white" : "bg-white/45"}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function Caption({ post, full }: { post: Post; full?: boolean }) {
  const [more, setMore] = useState(!!full);
  const long = post.caption.length > 280;
  return (
    <div className="grid gap-2">
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">
        {more || !long ? post.caption : `${post.caption.slice(0, 260).trimEnd()}… `}
        {long && !more && (
          <button type="button" onClick={() => setMore(true)} className="text-ink-3 hover:text-ink">
            more
          </button>
        )}
      </p>
      {(post.ai_generated || post.sources.length > 0) && (more || !long) && (
        <div className="grid gap-1 text-[13px] text-ink-3">
          {post.ai_generated && (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-3.5" strokeWidth={1.75} /> Made with AI help
            </span>
          )}
          {post.sources.map((s) => (
            <span key={s} className="break-words">
              Source: {/^https?:\/\//.test(s) ? <a href={s} target="_blank" rel="noreferrer" className="underline underline-offset-4">{s}</a> : s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** One post in the feed: author, photos, caption, and like / comment / save / share / report. */
export function PostCard({ item, onChange, full }: { item: FeedItem | { post: Post; reposted_by?: null; repost_note?: string; at?: string }; onChange: (p: Post) => void; full?: boolean }) {
  const p = item.post;
  const gate = useGate();
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState("");
  const like = () => {
    const on = !p.viewer.liked;
    onChange({ ...p, viewer: { ...p.viewer, liked: on }, like_count: p.like_count + (on ? 1 : -1) });
    content.like(p.id, on).then((n) => onChange({ ...p, viewer: { ...p.viewer, liked: on }, like_count: n }), () => onChange(p));
  };
  const save = () => {
    const on = !p.viewer.saved;
    onChange({ ...p, viewer: { ...p.viewer, saved: on } });
    content.save(p.id, on).catch(() => onChange(p));
  };
  const share = async () => {
    const url = `${location.origin}/explore/${p.id}`;
    if (navigator.share) return navigator.share({ title: p.author.name, url }).catch(() => {});
    await navigator.clipboard.writeText(url);
    setNote("Link copied.");
  };
  const act = "inline-flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-[14px] tabular-nums text-ink-2 hover:bg-ink/[0.06] hover:text-ink";
  return (
    <Panel className="grid gap-3 p-4 sm:p-5">
      {item.reposted_by && (
        <p className="-mb-1 flex items-center gap-1.5 text-[13px] text-ink-3">
          <Repeat2 className="size-4" strokeWidth={1.75} /> {item.reposted_by.name} reposted{item.repost_note && `: “${item.repost_note}”`}
        </p>
      )}
      <Who a={p.author} at={p.published_at} />
      {p.collaborators.length > 0 && <p className="-mt-1 text-[13px] text-ink-3">with {p.collaborators.map((c) => c.name).join(", ")}</p>}
      <Photos post={p} />
      <Caption post={p} full={full} />
      {p.topics.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {p.topics.map((t) => (
            <Tag key={t} tone="muted">
              {t.replace(/_/g, " ")}
            </Tag>
          ))}
        </div>
      )}
      <div className="-mx-2.5 flex flex-wrap items-center gap-0.5">
        <button type="button" aria-pressed={p.viewer.liked} onClick={gate(like)} className={act}>
          <Heart className={`size-[18px] ${p.viewer.liked ? "fill-[var(--tone-bad)] text-[var(--tone-bad)]" : ""}`} strokeWidth={1.75} /> {p.like_count}
          <span className="sr-only">likes</span>
        </button>
        {!full ? (
          <Link href={`/explore/${p.id}`} className={act}>
            <MessageCircle className="size-[18px]" strokeWidth={1.75} /> {p.comment_count}
            <span className="sr-only">comments</span>
          </Link>
        ) : (
          <span className={act}>
            <MessageCircle className="size-[18px]" strokeWidth={1.75} /> {p.comment_count}
          </span>
        )}
        <button type="button" onClick={() => void share()} className={act}>
          <Link2 className="size-[18px]" strokeWidth={1.75} /> Share
        </button>
        <span className="ml-auto flex">
          <button type="button" aria-pressed={p.viewer.saved} aria-label={p.viewer.saved ? "Saved" : "Save"} onClick={gate(save)} className={act}>
            <Bookmark className={`size-[18px] ${p.viewer.saved ? "fill-current text-ink" : ""}`} strokeWidth={1.75} />
          </button>
          {!p.viewer.can_manage && (
            <button type="button" aria-label="Report" onClick={gate(() => setReporting(true))} className={act}>
              <Flag className="size-[18px]" strokeWidth={1.75} />
            </button>
          )}
        </span>
      </div>
      {note && (
        <p role="status" className="-mt-2 text-[13px] text-ink-3">
          {note}
        </p>
      )}
      {reporting && <ReportSheet target={{ post_id: p.id }} onClose={() => setReporting(false)} onDone={() => (setReporting(false), setNote("Reported. FMD will review it."))} />}
    </Panel>
  );
}

/** Report a post or comment (POST /content/reports); reasons from /public/content/report-reasons. */
function ReportSheet({ target, onClose, onDone }: { target: { post_id?: string; comment_id?: string }; onClose: () => void; onDone: () => void }) {
  const reasons = useLoad(() => content.reportReasons());
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={target.comment_id ? "Report this comment" : "Report this post"} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), void run(async () => (await content.report({ reason, message: message.trim(), ...target }), onDone())))}>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13.5px] text-ink-3">What&apos;s wrong?</legend>
          {(reasons.data ?? []).map((r) => (
            <label key={r.code} className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 text-[14px] ${reason === r.code ? "border-[var(--accent)]" : "border-line"}`}>
              <input type="radio" name="reason" checked={reason === r.code} onChange={() => setReason(r.code)} className="mt-1 accent-[var(--accent)]" />
              <span>
                <span className="block text-ink">{r.label}</span>
                {r.hint && <span className="block text-[13px] text-ink-3">{r.hint}</span>}
              </span>
            </label>
          ))}
          <ErrorLine>{reasons.err}</ErrorLine>
        </fieldset>
        <textarea aria-label="Anything else (optional)" placeholder="Anything else (optional)" className={`${fieldCls} h-24 py-3`} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !reason}>
            {busy ? "Sending…" : "Report"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/** /explore/[postId]: the post and its comments. */
export function LivePost() {
  const { postId } = useParams<{ postId: string }>();
  const post = useLoad(() => content.post(postId));
  if (post.err) return <Empty title="This post isn't available" hint="It may have been removed, or it's still being reviewed." />;
  if (!post.data) return <Panel className="mx-auto h-96 w-full max-w-[640px] motion-safe:animate-pulse" aria-busy />;
  const p = post.data;
  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-4">
      <Link href="/explore" className="text-[14px] text-ink-3 hover:text-ink">
        ← Explore
      </Link>
      <PostCard item={{ post: p }} full onChange={(n) => post.setData(n)} />
      <Comments post={p} onCount={(d) => post.setData({ ...p, comment_count: p.comment_count + d })} />
    </div>
  );
}

function Comments({ post, onCount }: { post: Post; onCount: (delta: number) => void }) {
  const me = useMe();
  const gate = useGate();
  const page = useLoad(() => content.comments(post.id));
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [body, setBody] = useState("");
  const [reporting, setReporting] = useState<Comment | null>(null);
  const [more, setMore] = useState<Record<string, Comment[]>>({});
  const { busy, err, setErr, run } = useRun();
  const items = page.data?.items ?? [];
  const patch = (c: Comment) => {
    page.setData((pg) => pg && { ...pg, items: pg.items.map((x) => (x.id === c.id ? c : x)) });
    setMore((m) => Object.fromEntries(Object.entries(m).map(([k, l]) => [k, l.map((x) => (x.id === c.id ? c : x))])));
  };
  const like = (c: Comment) => {
    const on = !c.viewer.liked;
    patch({ ...c, viewer: { ...c.viewer, liked: on }, like_count: c.like_count + (on ? 1 : -1) });
    content.likeComment(c.id, on).catch(() => patch(c));
  };
  const remove = (c: Comment) =>
    void run(async () => {
      await content.deleteComment(c.id);
      patch({ ...c, status: "deleted", body: null });
      onCount(-1);
    });

  const row = (c: Comment, reply = false) => (
    <li key={c.id} className={`grid gap-1 ${reply ? "pl-10" : ""}`}>
      <div className="flex items-baseline gap-2 text-[13.5px]">
        <span className="font-medium text-ink">
          {c.author?.handle ? <Link href={`/explore/u/${c.author.handle}`}>{c.author.name}</Link> : (c.author?.name ?? "Someone")}
        </span>
        {c.author?.verified && <BadgeCheck aria-label="Verified" className="size-3.5 self-center text-[var(--accent)]" strokeWidth={2} />}
        {c.is_post_author && <Tag tone="accent">Author</Tag>}
        {c.pinned && <Tag tone="muted">Pinned</Tag>}
        <span className="text-ink-3">{ago(c.created_at)}</span>
      </div>
      <p className={`whitespace-pre-line text-[14.5px] ${c.body ? "text-ink-2" : "italic text-ink-3"}`}>{c.body ?? (c.status === "deleted" ? "Comment deleted" : "Comment hidden")}</p>
      {c.body && (
        <div className="-ml-2 flex flex-wrap gap-1 text-[13px] text-ink-3">
          <button type="button" aria-pressed={c.viewer.liked} onClick={gate(() => like(c))} className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 tabular-nums hover:text-ink">
            <Heart className={`size-3.5 ${c.viewer.liked ? "fill-[var(--tone-bad)] text-[var(--tone-bad)]" : ""}`} strokeWidth={1.75} /> {c.like_count}
          </button>
          {!reply && post.viewer.can_comment && (
            <button type="button" onClick={() => setReplyTo(c)} className="min-h-8 rounded-full px-2 hover:text-ink">
              Reply
            </button>
          )}
          {c.viewer.can_delete && (
            <button type="button" onClick={() => remove(c)} className="min-h-8 rounded-full px-2 hover:text-ink">
              Delete
            </button>
          )}
          {me && !c.viewer.can_delete && (
            <button type="button" onClick={() => setReporting(c)} className="min-h-8 rounded-full px-2 hover:text-ink">
              Report
            </button>
          )}
        </div>
      )}
      {!reply && c.reply_count > 0 && !more[c.id] && (
        <button type="button" className="justify-self-start pl-10 text-[13px] text-ink-3 hover:text-ink" onClick={() => content.replies(c.id).then((l) => setMore((m) => ({ ...m, [c.id]: l })), (e: Error) => setErr(e.message))}>
          View {c.reply_count} {c.reply_count === 1 ? "reply" : "replies"}
        </button>
      )}
      {more[c.id] && <ul className="grid gap-3 pt-1">{more[c.id].map((r) => row(r, true))}</ul>}
    </li>
  );

  return (
    <Panel as="section" aria-labelledby="comments" className="grid gap-4 p-4 sm:p-5">
      <h2 id="comments" className="text-[16px] font-medium text-ink">
        Comments
      </h2>
      {post.viewer.can_comment ? (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const c = await content.comment(post.id, body.trim(), replyTo?.id);
              if (replyTo) {
                setMore((m) => ({ ...m, [replyTo.id]: [...(m[replyTo.id] ?? []), c] }));
                patch({ ...replyTo, reply_count: replyTo.reply_count + 1 });
              } else page.setData((pg) => pg && { ...pg, items: [c, ...pg.items] });
              onCount(1);
              setBody("");
              setReplyTo(null);
            });
          }}
        >
          {replyTo && (
            <p className="text-[13px] text-ink-3">
              Replying to {replyTo.author?.name ?? "comment"} ·{" "}
              <button type="button" onClick={() => setReplyTo(null)} className="underline underline-offset-4">
                cancel
              </button>
            </p>
          )}
          <textarea aria-label="Add a comment" placeholder="Add a comment" className={`${fieldCls} h-20 py-3`} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
          <Button type="submit" size="sm" className="justify-self-start" disabled={busy || !body.trim()}>
            {busy ? "Posting…" : "Post"}
          </Button>
        </form>
      ) : (
        <p className="text-[13.5px] text-ink-3">
          {me === null ? (
            <>
              <Link href={`/login?next=/explore/${post.id}`} className="underline underline-offset-4">
                Log in
              </Link>{" "}
              to comment.
            </>
          ) : (
            (post.viewer.comment_block ?? "Comments are off for this post.")
          )}
        </p>
      )}
      <ErrorLine>{err || page.err}</ErrorLine>
      {page.data && (items.length === 0 ? <p className="text-[14px] text-ink-3">No comments yet.</p> : <ul className="grid gap-4">{items.map((c) => row(c))}</ul>)}
      {page.data?.next_cursor && (
        <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => void content.comments(post.id, page.data!.next_cursor).then((n) => page.setData((pg) => pg && { items: [...pg.items, ...n.items], next_cursor: n.next_cursor }))}>
          More comments
        </Button>
      )}
      {reporting && <ReportSheet target={{ comment_id: reporting.id }} onClose={() => setReporting(null)} onDone={() => setReporting(null)} />}
    </Panel>
  );
}

/** /explore/u/[handle]: a dentist's or clinic's posts, with Follow. */
export function LiveActor() {
  const { handle } = useParams<{ handle: string }>();
  const gate = useGate();
  const actor = useLoad(() => content.actor(handle));
  const posts = useLoad(() => content.actorPosts(handle));
  if (actor.err) return <Empty title="Profile not found" hint="It may not be public yet." />;
  if (!actor.data) return <Panel className="mx-auto h-48 w-full max-w-[640px] motion-safe:animate-pulse" aria-busy />;
  const a: Actor = actor.data;
  const follow = () => {
    const on = !a.following;
    actor.setData({ ...a, following: on, followers_count: a.followers_count + (on ? 1 : -1) });
    content.follow(a.handle, on).then((n) => actor.setData({ ...a, following: on, followers_count: n }), () => actor.setData(a));
  };
  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-4">
      <Panel className="grid gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Who a={a} />
          {!a.can_manage && (
            <Button size="sm" variant={a.following ? "secondary" : "primary"} aria-pressed={a.following} onClick={gate(follow)}>
              {a.following ? "Following" : "Follow"}
            </Button>
          )}
        </div>
        <p className="flex flex-wrap gap-x-5 text-[14px] tabular-nums text-ink-2">
          <span>
            <b className="font-semibold text-ink">{a.post_count}</b> posts
          </span>
          <span>
            <b className="font-semibold text-ink">{a.followers_count}</b> followers
          </span>
          <Link href={a.profile_link} className="text-[var(--accent)] hover:underline">
            {a.kind === "clinic" ? "Clinic page" : "Profile and booking"}
          </Link>
        </p>
      </Panel>
      <ErrorLine>{posts.err}</ErrorLine>
      {posts.data &&
        (posts.data.items.length === 0 ? (
          <Empty title="No posts yet" />
        ) : (
          <ul className="grid gap-4">
            {posts.data.items.map((it) => (
              <li key={it.post.id}>
                <PostCard item={it} onChange={(p) => posts.setData((pg) => pg && { ...pg, items: pg.items.map((x) => (x.post.id === p.id ? { ...x, post: p } : x)) })} />
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
