import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { feed } from "@/sample/content";
import { storyRail } from "@/sample/stories";
import { ExplorePage } from "@/components/main/explore/Explore";
import { ExploreSkeleton } from "@/components/main/Skeletons";
import { LiveFeed } from "@/components/main/explore/live/LiveExplore";
import { DEMO_MODE } from "@/toggle";

export const metadata: Metadata = { title: "Explore · FMD", robots: { index: false, follow: false } };

async function First() {
  await connection(); // posts are dated, so this is drawn per visit
  const [first, rings] = await Promise.all([feed(null, "for_you"), storyRail(null)]);
  return <ExplorePage first={first} rings={rings} />;
}

export default function Page() {
  if (!DEMO_MODE) return <LiveFeed />;
  return (
    <Suspense fallback={<ExploreSkeleton />}>
      <First />
    </Suspense>
  );
}
