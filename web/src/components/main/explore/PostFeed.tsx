"use client";

import { useViewer } from "@/lib/useViewer";
import type { FeedItem } from "@/sample/content";
import { PostCard } from "./PostCard";

/** Posts on a profile page. */
export function PostFeed({ posts, onChange }: { posts: FeedItem[]; userId?: string | null; onChange: () => void }) {
  const viewer = useViewer() ?? null;
  return (
    <ul className="grid grid-cols-1 divide-y divide-line">
      {posts.map((p) => (
        <li key={p.id} className="py-5 first:pt-0">
          <PostCard p={p} viewer={viewer} onChange={onChange} />
        </li>
      ))}
    </ul>
  );
}
