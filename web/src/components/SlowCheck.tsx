"use client";

import { useEffect } from "react";

/**
 * Some slow devices report good numbers (lib/device.ts only sees what the browser says), so this measures: if scrolling
 * stays under 24 frames a second in three separate seconds, the light version is used from the next page load, for a
 * week. Devices that keep up never change.
 */
export default function SlowCheck() {
  useEffect(() => {
    if (document.documentElement.dataset.lite !== undefined) return;
    let busy = false;
    let slow = 0;
    const onScroll = () => {
      if (busy || document.hidden) return;
      busy = true;
      const start = performance.now();
      let frames = 0;
      requestAnimationFrame(function tick(now) {
        frames++;
        if (now - start < 1000) return void requestAnimationFrame(tick);
        // a second that started hidden or while loading says nothing about the device
        if (!document.hidden && performance.now() > 10_000 && (frames * 1000) / (now - start) < 24) slow++;
        if (slow >= 3) {
          try {
            localStorage.setItem("fmd-slow", String(Date.now() + 7 * 86_400_000));
          } catch {}
          window.removeEventListener("scroll", onScroll);
        }
        setTimeout(() => (busy = false), 1500);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return null;
}
