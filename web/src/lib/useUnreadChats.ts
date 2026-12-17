"use client";

import { useEffect, useState } from "react";
import { useViewer } from "./useViewer";

/** For the top bar: how many chats have something new. */
export function useUnreadChats() {
  const viewer = useViewer();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (viewer) import("@/sample/messages").then((m) => m.inbox(viewer.id)).then((ts) => setN(ts.filter((t) => t.unread > 0).length));
  }, [viewer]);
  return viewer ? n : 0;
}
