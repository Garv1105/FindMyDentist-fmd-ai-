"use client";

import { ImagePlus, PenSquare, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { Button, ButtonLink, Empty, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { ErrorLine, useLoad, useRun } from "@/components/clinic/patients/live/ui";
import { ago, content, STATUS, type ActorOption, type Flag, type Studio } from "@/lib/api/content";

/** Which dentist or clinic to post as: remembered for the session; the first one that can publish by default. */
function useActor() {
  const actors = useLoad(() => content.myActors());
  const [id, setId] = useState<string | null>(() => (typeof window === "undefined" ? null : sessionStorage.getItem("fmd-post-as")));
  const list = actors.data ?? [];
  const actor = list.find((a) => a.id === id) ?? list.find((a) => a.can_publish) ?? list[0];
  const pick = (v: string) => (sessionStorage.setItem("fmd-post-as", v), setId(v));
  return { actors, list, actor, pick };
}

function ActorPicker({ list, actor, pick }: { list: ActorOption[]; actor?: ActorOption; pick: (id: string) => void }) {
  if (list.length < 2 || !actor) return null;
  return (
    <Field label="Post as">
      <select className={fieldCls} value={actor.id} onChange={(e) => pick(e.target.value)}>
        {list.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} ({a.kind === "clinic" ? "clinic" : "you"})
          </option>
        ))}
      </select>
    </Field>
  );
}

/** /explore/mine: your drafts, posts in review and published posts (GET /content/posts?as_actor). */
export function LiveMine() {
  const { actors, list, actor, pick } = useActor();
  const posts = useLoad(() => (actor ? content.studio(actor.id) : Promise.resolve([] as Studio[])));
  const { reload } = posts;
  useEffect(() => void reload(), [actor?.id, reload]);
  if (actors.err) return <ErrorLine>{actors.err}</ErrorLine>;
  if (!actors.data) return <Panel className="mx-auto h-48 w-full max-w-[640px] motion-safe:animate-pulse" aria-busy />;
  if (!list.length) return <Empty title="Posting is for verified dentists and clinics" hint="Get your dentist profile verified to post on FMD." />;
  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[length:calc(26px*var(--hs))] font-semibold text-ink">Your posts</h1>
        {actor?.can_publish && (
          <ButtonLink href="/explore/new" size="sm">
            <PenSquare className="size-4" strokeWidth={1.75} /> New post
          </ButtonLink>
        )}
      </div>
      <ActorPicker list={list} actor={actor} pick={pick} />
      {actor && !actor.can_publish && actor.blocked_reason && <p className="rounded-2xl border border-line p-3 text-[14px] text-ink-2">{actor.blocked_reason}</p>}
      <ErrorLine>{posts.err}</ErrorLine>
      {posts.data &&
        (posts.data.length === 0 ? (
          <Empty title="No posts yet" hint="Share a case insight, a tip, or a look inside your clinic. No patient may be identifiable." />
        ) : (
          <Panel className="px-4 sm:px-5">
            <ul>
              {posts.data.map((p) => (
                <li key={p.id} className="flex items-center gap-3 border-t border-line py-3 first:border-0">
                  {p.media[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element -- served by the backend
                    <img src={p.media[0].small_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="size-14 shrink-0 rounded-xl bg-ink/[0.06]" />
                  )}
                  <Link href={p.status === "draft" || p.status === "rejected" ? `/explore/new?id=${p.id}` : `/explore/${p.id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink">{p.caption || "Untitled draft"}</span>
                    <span className="block text-[13px] tabular-nums text-ink-3">
                      {p.published_at ? `${ago(p.published_at)} · ${p.like_count} likes · ${p.comment_count} comments · ${p.save_count} saves` : p.moderation_reason || `${p.media.length} photos`}
                    </span>
                  </Link>
                  <Tag tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Tag>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
    </div>
  );
}

/**
 * /explore/new (and ?id= to continue a draft): photos, caption, topics, sources. The caption is checked as you
 * type (POST /content/check); submitting publishes, or sends it to FMD review, after the no-patient promise.
 */
export function LiveNew() {
  const router = useRouter();
  const draftId = useSearchParams().get("id");
  const { actors, list, actor, pick } = useActor();
  const topics = useLoad(() => content.topics());
  const [post, setPost] = useState<Studio | null>(null);
  const [caption, setCaption] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [sources, setSources] = useState("");
  const [ai, setAi] = useState(false);
  const [policy, setPolicy] = useState<Studio["comments_policy"]>("everyone");
  const [promise, setPromise] = useState(false);
  const [flags, setFlags] = useState<Flag[]>([]);
  const { busy, err, setErr, run } = useRun();

  useEffect(() => {
    if (!draftId) return;
    content.get(draftId).then((p) => {
      setPost(p);
      setCaption(p.caption);
      setChosen(p.topics);
      setSources(p.sources.join("\n"));
      setAi(p.ai_generated);
      setPolicy(p.comments_policy);
      setFlags(p.flags);
    }, (e: Error) => setErr(e.message));
  }, [draftId, setErr]);

  const srcList = sources.split("\n").map((s) => s.trim()).filter(Boolean);
  useEffect(() => {
    if (!caption.trim()) return;
    const t = setTimeout(() => content.check(caption, srcList.length > 0).then(setFlags, () => {}), 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- check on text and whether there are sources
  }, [caption, srcList.length > 0]);

  const ensure = async (): Promise<Studio> => post ?? (await content.draft(actor!.id).then((p) => (setPost(p), router.replace(`/explore/new?id=${p.id}`), p)));
  const save = async () => {
    const p = await ensure();
    const n = await content.update(p.id, { caption, topics: chosen, sources: srcList, ai_generated: ai, comments_policy: policy });
    setPost(n);
    return n;
  };
  const addPhotos = (files: FileList | null) =>
    files &&
    void run(async () => {
      let p = await ensure();
      for (const f of Array.from(files).slice(0, 10 - p.media.length)) p = await content.addPhoto(p.id, f, "");
      setPost(p);
    });

  if (actors.err) return <ErrorLine>{actors.err}</ErrorLine>;
  if (!actors.data) return <Panel className="mx-auto h-64 w-full max-w-[640px] motion-safe:animate-pulse" aria-busy />;
  if (!actor) return <Empty title="Posting is for verified dentists and clinics" hint="Get your dentist profile verified to post on FMD." />;
  const shown = caption.trim() ? flags : [];
  const blocked = shown.some((f) => f.level === "block");
  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-4">
      <Link href="/explore/mine" className="text-[14px] text-ink-3 hover:text-ink">
        ← Your posts
      </Link>
      <h1 className="text-[length:calc(26px*var(--hs))] font-semibold text-ink">{post && post.status !== "draft" ? "Edit and resubmit" : "New post"}</h1>
      {post?.moderation_reason && <p className="rounded-2xl border border-[var(--tone-bad)] p-3 text-[14px] text-ink-2">FMD: {post.moderation_reason}</p>}
      {!actor.can_publish && actor.blocked_reason && <p className="rounded-2xl border border-line p-3 text-[14px] text-ink-2">{actor.blocked_reason}</p>}
      <Panel className="grid gap-4 p-4 sm:p-5">
        {!post && <ActorPicker list={list} actor={actor} pick={pick} />}
        <div className="grid gap-2">
          <span className="text-[13.5px] text-ink-3">Photos ({post?.media.length ?? 0} of 10)</span>
          <div className="flex flex-wrap gap-2">
            {post?.media.map((m) => (
              <span key={m.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- served by the backend */}
                <img src={m.small_url} alt="" className="size-24 rounded-xl object-cover" />
                <button type="button" aria-label="Remove photo" onClick={() => void run(async () => setPost(await content.removePhoto(post.id, m.id)))} className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/70 text-white">
                  <X className="size-4" strokeWidth={2} />
                </button>
              </span>
            ))}
            {(post?.media.length ?? 0) < 10 && (
              <label className="grid size-24 cursor-pointer place-items-center rounded-xl border border-dashed border-line text-ink-3 hover:text-ink">
                <ImagePlus className="size-6" strokeWidth={1.5} />
                <span className="sr-only">Add photos</span>
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => addPhotos(e.target.files)} disabled={busy} />
              </label>
            )}
          </div>
        </div>
        <Field label="Caption" hint={`${caption.length} / 2200`}>
          <textarea className={`${fieldCls} h-40 py-3`} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />
        </Field>
        {shown.length > 0 && (
          <ul className="grid gap-1.5">
            {shown.map((f, i) => (
              <li key={i} className={`rounded-xl border p-2.5 text-[13.5px] ${f.level === "block" ? "border-[var(--tone-bad)]" : "border-[var(--tone-warn)]"}`}>
                <span className="text-ink">{f.message}</span>
                {f.match && <span className="text-ink-3"> (“{f.match}”)</span>}
                <span className="block text-[12.5px] text-ink-3">{f.level === "block" ? "This must change before posting." : "FMD will review it before it goes live."} {f.basis}</span>
              </li>
            ))}
          </ul>
        )}
        {!!topics.data?.length && (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-[13.5px] text-ink-3">Topics (up to 3)</legend>
            <div className="flex flex-wrap gap-1.5">
              {topics.data.map((t) => {
                const on = chosen.includes(t.code);
                return (
                  <button key={t.code} type="button" aria-pressed={on} disabled={!on && chosen.length >= 3} onClick={() => setChosen(on ? chosen.filter((x) => x !== t.code) : [...chosen, t.code])} className={`rounded-full border px-3 py-1.5 text-[13.5px] disabled:opacity-40 ${on ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        <Field label="Sources (optional)" hint="One per line: a study, guideline or link backing any health claim.">
          <textarea className={`${fieldCls} h-20 py-3`} value={sources} onChange={(e) => setSources(e.target.value)} />
        </Field>
        <Field label="Who can comment">
          <select className={fieldCls} value={policy} onChange={(e) => setPolicy(e.target.value as typeof policy)}>
            <option value="everyone">Everyone</option>
            <option value="followers">Followers</option>
            <option value="dentists">Dentists only</option>
            <option value="off">No one</option>
          </select>
        </Field>
        <label className="flex items-center gap-2.5 text-[14px] text-ink-2">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={ai} onChange={(e) => setAi(e.target.checked)} /> Made with AI help (text or images)
        </label>
        <label className="flex items-start gap-2.5 rounded-2xl border border-line p-3 text-[14px] text-ink">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={promise} onChange={(e) => setPromise(e.target.checked)} />
          No patient can be identified in this post: no faces, names, or details that point to a person.
        </label>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy || !promise || blocked || !actor.can_publish || !caption.trim() || !post?.media.length}
            onClick={() =>
              void run(async () => {
                const p = await save();
                const done = await content.submit(p.id);
                router.push(done.status === "published" ? `/explore/${done.id}` : "/explore/mine");
              })
            }
          >
            {busy ? "Working…" : "Post"}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void run(async () => (await save(), router.push("/explore/mine")))}>
            Save draft
          </Button>
          {post?.status === "draft" && (
            <Button variant="secondary" disabled={busy} className="ml-auto" onClick={() => void run(async () => (await content.remove(post.id), router.push("/explore/mine")))}>
              Delete draft
            </Button>
          )}
        </div>
        <p className="text-[13px] text-ink-3">Your first posts, and anything the checker warns about, go to FMD review before they appear.</p>
      </Panel>
    </div>
  );
}
