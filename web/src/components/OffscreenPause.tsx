"use client";

import { useEffect } from "react";

/**
 * One switch for the whole home page: a section well off screen gets data-off, and globals.css then freezes its
 * animations and lets the browser skip drawing it (content-visibility). Without it, about 150 graphics layers from
 * sections nobody can see were kept alive, and loops inside them repainted the page on every frame.
 * The section's measured height is held while it's skipped, so nothing jumps; text search and Tab still reach it.
 */
export default function OffscreenPause() {
  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>("main > section, .fmd-world > section, footer");
    const io = new IntersectionObserver(
      (es) =>
        es.forEach(({ target, isIntersecting }) => {
          const el = target as HTMLElement;
          if (!isIntersecting && !el.hasAttribute("data-off")) {
            const c = getComputedStyle(el);
            el.style.containIntrinsicHeight = `${el.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)}px`;
          }
          el.toggleAttribute("data-off", !isIntersecting);
        }),
      { rootMargin: "100% 0px" }, // a screen ahead, so a fast scroll never outruns the drawing
    );
    const watch = () => {
      io.disconnect();
      sections.forEach((s) => {
        s.removeAttribute("data-off"); // measured afresh
        io.observe(s);
      });
    };
    let width = innerWidth;
    const resized = () => {
      if (innerWidth === width) return; // a phone's address bar sliding away changes the height only
      width = innerWidth;
      watch();
    };
    watch();
    addEventListener("resize", resized);
    // once the page has loaded, fetch every picture further down too, so none is still arriving when it's scrolled to
    const fetchAll = () => document.querySelectorAll<HTMLImageElement>('main img[loading="lazy"]').forEach((i) => (i.loading = "eager"));
    let timer = 0;
    const loaded = () => (timer = window.setTimeout(fetchAll, 800));
    if (document.readyState === "complete") loaded();
    else addEventListener("load", loaded, { once: true });
    return () => {
      clearTimeout(timer);
      removeEventListener("load", loaded);
      io.disconnect();
      removeEventListener("resize", resized);
    };
  }, []);
  return null;
}
