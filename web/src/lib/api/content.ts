import type { components } from "./schema";
import { fmd, upload } from "../fmd.ts";

type S = components["schemas"];
export type Post = S["PostRead"];
export type FeedItem = S["FeedItem"];
export type FeedPage = S["FeedPage"];
export type Studio = S["StudioPost"];
export type Comment = S["CommentRead"];
export type Actor = S["ActorProfile"];
export type ActorOption = S["ActorOption"];
export type Flag = S["FlagRead"];
type Option = { code: string; label: string; hint?: string };

const q = (o: Record<string, string | null | undefined>) => {
  const p = new URLSearchParams(Object.entries(o).filter((e): e is [string, string] => !!e[1]));
  return p.size ? `?${p}` : "";
};

/** Keshav's FMD feed: public reads under /public, everything signed-in under /content. */
export const content = {
  feed: (tab: "foryou" | "following", topic?: string | null, cursor?: string | null) => fmd<FeedPage>(`/public/feed${q({ tab, topic, cursor })}`),
  saved: (cursor?: string | null) => fmd<FeedPage>(`/content/me/saved${q({ cursor })}`),
  post: (id: string) => fmd<Post>(`/public/posts/${id}`),
  topics: () => fmd<Option[]>("/public/content/topics"),
  reportReasons: () => fmd<Option[]>("/public/content/report-reasons"),
  actor: (handle: string) => fmd<Actor>(`/public/actors/${handle}`),
  actorPosts: (handle: string, cursor?: string | null) => fmd<FeedPage>(`/public/actors/${handle}/posts${q({ cursor })}`),

  like: (id: string, on: boolean) => fmd<number>(`/content/posts/${id}/like`, { method: on ? "PUT" : "DELETE" }),
  save: (id: string, on: boolean) => fmd<void>(`/content/posts/${id}/save`, { method: on ? "PUT" : "DELETE" }),
  follow: (handle: string, on: boolean) => fmd<number>(`/content/actors/${handle}/follow`, { method: on ? "PUT" : "DELETE" }),
  report: (body: { reason: string; message: string; post_id?: string; comment_id?: string }) => fmd<void>("/content/reports", { body }),

  comments: (post: string, cursor?: string | null) => fmd<S["CommentPage"]>(`/public/posts/${post}/comments${q({ cursor })}`),
  replies: (comment: string) => fmd<Comment[]>(`/public/comments/${comment}/replies`),
  comment: (post: string, body: string, parent_id?: string | null) => fmd<Comment>(`/content/posts/${post}/comments`, { body: { body, parent_id: parent_id ?? null } }),
  deleteComment: (id: string) => fmd<void>(`/content/comments/${id}`, { method: "DELETE" }),
  likeComment: (id: string, on: boolean) => fmd<number>(`/content/comments/${id}/like`, { method: on ? "PUT" : "DELETE" }),

  myActors: () => fmd<ActorOption[]>("/content/me/actors"),
  studio: (asActor: string) => fmd<Studio[]>(`/content/posts${q({ as_actor: asActor })}`),
  draft: (asActor: string) => fmd<Studio>("/content/posts", { body: { as_actor: asActor, kind: "photo" } }),
  get: (id: string) => fmd<Studio>(`/content/posts/${id}`),
  update: (id: string, body: S["PostUpdate"]) => fmd<Studio>(`/content/posts/${id}`, { method: "PATCH", body }),
  addPhoto: (id: string, file: File, alt: string) => upload<Studio>(`/content/posts/${id}/media`, "POST", { file, alt_text: alt }),
  removePhoto: (id: string, media: string) => fmd<Studio>(`/content/posts/${id}/media/${media}`, { method: "DELETE" }),
  check: (text: string, has_sources: boolean) => fmd<Flag[]>("/content/check", { body: { text, has_sources } }),
  submit: (id: string) => fmd<Studio>(`/content/posts/${id}/submit`, { body: { no_patient_attested: true } }),
  remove: (id: string) => fmd<void>(`/content/posts/${id}`, { method: "DELETE" }),
};

export const STATUS: Record<Studio["status"], [string, "ok" | "warn" | "bad" | "muted"]> = {
  draft: ["Draft", "muted"],
  in_review: ["FMD is reviewing", "warn"],
  published: ["Published", "ok"],
  rejected: ["Not approved", "bad"],
  hidden: ["Hidden", "bad"],
  removed: ["Removed", "bad"],
  deleted: ["Deleted", "muted"],
};

/** "2h", "3d", or a date: how long ago a post or comment went up */
export function ago(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  if (m < 10080) return `${Math.floor(m / 1440)}d`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}
