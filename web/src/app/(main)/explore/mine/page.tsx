import type { Metadata } from "next";
import { LiveMine } from "@/components/main/explore/live/LiveCreate";
import { DEMO_MODE } from "@/toggle";
import { MyPostsPage } from "@/components/main/explore/Create";

export const metadata: Metadata = { title: "Your posts · FMD", robots: { index: false, follow: false } };

export default function Page() {
  return DEMO_MODE ? <MyPostsPage /> : <LiveMine />;
}
