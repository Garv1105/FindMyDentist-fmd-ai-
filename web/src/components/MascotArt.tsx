"use client";

import dynamic from "next/dynamic";
import { rigPath, WEAK } from "@/lib/device";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Contain from "./Contain";
import { model } from "@/lib/models";

const MascotModel = dynamic(() => import("./MascotModel"), { ssr: false });

/**
 * The 3D model standing in for each mascot artwork. Sources: model/mascot/compressed → public/models/mascots (as given);
 * the site loads public/models/rig: porcelain, rigged and meshopt + WebP (model/blender/mascots/build_rig.sh; their
 * motions are MascotModel's MOTIONS). public/models/compressed holds the same models unrigged (build_porcelain.sh).
 */
// served from Cloudinary (src/lib/models.ts; re-run scripts/upload-models.mjs after rebuilding a model: its URLs change,
// so browsers never keep a stale one)
const M = (name: string) => model(rigPath(name)); // phones: models/rig-mobile (lib/device.ts)
type Art = { model: string; overlay?: { src: string; style: React.CSSProperties } };
const MODELS: Record<string, Art> = {
  "/img/mascots/mascot-guide-1024.webp": { model: M("guide") },
  "/img/mascots/mascot-laptop-1024.webp": { model: M("laptop") },
  "/img/mascots/mascot-read-1024.webp": { model: M("reading") },
  "/img/mascots/mascot-scholar-1024.webp": { model: M("scholar") },
  "/img/mascots/mascot-vault-1024.webp": { model: M("vault") },
  // FMD Edge shows its picture and animated loop for now (sections/Concierge.tsx), so this model isn't preloaded
  // "/img/mascots/mascot-edge-1024.webp": { model: M("butler") },
  "/img/mascots/mascot-pin-1024.webp": { model: M("pin") },
  // the Trust section shows this still artwork for now (sections/Trust.tsx), so its model isn't preloaded
  // "/img/mascots/mascot-shield-1024.webp": { model: M("heart") },
  "/img/walkthrough/care-core-v2.webp": { model: M("tooth") },
  // the guide presenting a glass shield (the artwork's shield, redrawn as SVG), beside his open hand
  "/img/mascots/mascot-trust-1024.webp": {
    model: M("guide"),
    overlay: { src: "/img/mascots/shield.svg", style: { left: "56%", top: "26%", width: "40%" } },
  },
};

/*
 * The still pictures of the models (public/models/stills, rendered by model/blender/mascots/render_stills.cjs: same look,
 * pose and framing, transparent) stand in on every device until a model's first frame has rendered. Bump STILL_V when
 * they are re-rendered.
 */
const STILL_V = 3;
const stillOf = (model: string) => `/models/stills/${model.split("/").pop()!.split("?")[0].replace(".glb", ".webp")}?v=${STILL_V}`;
/*
 * Every browser that can plays each model as a transparent looping video instead (public/models/videos: one exact loop of
 * its motion, rendered from the same scene by model/blender/mascots/encode_videos.sh). Live, each box compiled its own
 * shaders and froze the page mid-scroll (measured 2026-12-29: about 5 s of a full desktop scroll, 13 fps); only the
 * hero's mascot is live 3D now. WebM's transparency doesn't show in Safari (nor in any iOS browser: all are Safari
 * underneath), so those keep the live models until there are HEVC-with-alpha copies. FMD AI's mascot plays one per mood the same way (AssistantMascot).
 * Bump VIDEO_V when the videos are re-rendered.
 */
const VIDEO_V = 2;
const IOS =
  typeof navigator !== "undefined" &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1));
const SAFARI = typeof navigator !== "undefined" && /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
export const VIDEOS = typeof window !== "undefined" && !IOS && !SAFARI;
// served from web/public (not uploaded to Cloudinary, unlike the models)
const videoOf = (model: string) => `/models/videos/${model.split("/").pop()!.split("?")[0].replace(".glb", ".webm")}?v=${VIDEO_V}`;
const playsVideo = (url?: string) => VIDEOS && !WEAK && !!url;
// A box fetches its video whole as it scrolls near and plays it from memory; its still stands in until then.
const fetched = new Map<string, Promise<string>>(); // video url → object URL of the whole file (the url if that failed)
export const fetchVideo = (u: string) => {
  let p = fetched.get(u);
  if (!p) {
    p = fetch(u)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => URL.createObjectURL(b), () => u); // that box streams its video instead
    fetched.set(u, p);
  }
  return p;
};
const noSubscribe = () => () => {};

/**
 * Live canvases: once a model has appeared its canvas stays (paused while off screen), so coming back to it is instant.
 * Browsers cap a page at ~16 WebGL contexts (the hero takes some), so past LIVE the canvas scrolled away from longest ago
 * is released; its box then shows a snapshot of its own last frame until it is needed again (no visible change).
 */
// phones allow far fewer WebGL contexts than desktops (Android Chrome caps a page at 8 and kills the oldest past it,
// painting a white "sad face" box); the hero and assistant hold two more, so keep few. A released canvas
// keeps showing a snapshot of its last frame, so nothing visibly changes
// ponytail: fixed cap; if low-end phones still lose contexts, scale it by navigator.deviceMemory
const LIVE = typeof window !== "undefined" && (WEAK || window.matchMedia("(pointer: coarse)").matches) ? 2 : 3;
const live = new Map<number, { seen: number; visible: boolean; key: string; release: () => void }>();
const snapshots = new Map<string, string>();
let nextId = 0;
let moving: (() => void) | null = null; // pauses the one model that is animating

function claim(id: number, key: string, visible: boolean, release: () => void) {
  live.set(id, { seen: performance.now(), visible, key, release });
  if (live.size <= LIVE) return;
  // only a canvas whose snapshot exists can go: its box keeps showing that picture
  let oldest: [number, number] | null = null;
  for (const [k, v] of live) if (!v.visible && snapshots.has(v.key) && (!oldest || v.seen < oldest[1])) oldest = [k, v.seen];
  if (oldest) {
    live.get(oldest[0])!.release();
    live.delete(oldest[0]);
  }
}

type Props = {
  /** the artwork; it shows until the model has loaded, and stays for artwork that has no model */
  src: string;
  /** a specific model instead of the artwork's own (e.g. a mirrored pose) */
  model?: string;
  sizes?: string;
  className?: string;
  /** "bottom" stands the model on the box's floor (like object-bottom); "center" centres it */
  align?: "bottom" | "center";
};

/**
 * Drop-in for `<Image fill>` mascot artwork: a slowly swaying 3D model in the same box. The artwork shows only until the
 * model's first frame; after that the model (or, if its canvas was released, a snapshot of it) is always there.
 */
export default function MascotArt({ src, model, sizes, className = "object-contain object-bottom", align = "bottom" }: Props) {
  const art = MODELS[src];
  const url = model ?? art?.model;
  const key = `${url}|${align}`;
  const box = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState<string | null>(null);
  const [, snapped] = useState(0); // re-render once a snapshot exists
  const lost = useRef<() => void>(() => {}); // the browser killed this box's canvas: drop it, its picture shows
  const weak = useSyncExternalStore(noSubscribe, () => WEAK, () => false); // weak devices: the still picture only
  const videos = useSyncExternalStore(noSubscribe, () => playsVideo(url), () => false);
  const vid = useRef<HTMLVideoElement>(null);

  // the video plays while near the screen, from memory (waiting for its fetch if that is still running: never a
  // second, streamed copy), pauses once scrolled away; the still stays as its poster until the first frame, and for good
  // with reduced motion
  useEffect(() => {
    const v = vid.current;
    if (!videos || !v || !box.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const src = videoOf(url!);
    let near = false;
    let alive = true;
    const io = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
        if (!near) return v.pause();
        void fetchVideo(src).then((use) => {
          if (!alive || !near) return;
          if (v.getAttribute("src") !== use) v.src = use;
          v.play().catch(() => {});
        });
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(box.current);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [videos, url]);

  useEffect(() => {
    if (!url || !box.current || WEAK || playsVideo(url)) return;
    const id = nextId++;
    const el = box.current;
    const release = () => {
      setMounted(false);
      setReady(null);
    };
    lost.current = () => {
      live.delete(id);
      release();
    };
    const io = new IntersectionObserver(
      ([e]) => {
        const entry = live.get(id);
        if (e.isIntersecting) {
          if (entry) {
            entry.visible = true;
            entry.seen = performance.now();
          } else {
            setMounted(true);
            claim(id, key, true, release);
          }
        } else if (entry) {
          entry.visible = false;
          entry.seen = performance.now();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    // only one model moves at a time: the box that last reached the middle of the screen
    const middle = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          if (moving !== pause) moving?.();
          moving = pause;
          setVisible(true);
        } else if (moving === pause) {
          pause();
          moving = null;
        }
      },
      { rootMargin: "-30% 0px -30% 0px" },
    );
    const pause = () => setVisible(false);
    middle.observe(el);
    return () => {
      io.disconnect();
      middle.disconnect();
      if (moving === pause) moving = null;
      live.delete(id);
    };
  }, [url, key]);

  const shown = ready === url;
  const still = snapshots.get(key); // this model's own frame, once it has rendered
  if (videos || (weak && url))
    return (
      <div ref={box} className="absolute inset-0">
        {weak ? (
          // eslint-disable-next-line @next/next/no-img-element -- already sized, optimised WebP
          <img src={stillOf(url!)} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-contain" />
        ) : (
        <video
          ref={vid}
          poster={stillOf(url!)}
          muted
          loop
          playsInline
          preload="none"
          disablePictureInPicture
          aria-hidden
          className="absolute inset-0 size-full object-contain"
        />
        )}
        {art?.overlay && !model && (
          // eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing to optimise
          <img src={art.overlay.src} alt="" className="mascot-float absolute h-auto" style={art.overlay.style} />
        )}
      </div>
    );
  return (
    <div ref={box} className="absolute inset-0">
      {still && url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL snapshot of the canvas
        <img src={still} alt="" className={`absolute inset-0 size-full ${shown ? "opacity-0" : "opacity-100"}`} />
      ) : url ? (
        // eslint-disable-next-line @next/next/no-img-element -- already sized, optimised WebP; versioned by a query
        <img src={stillOf(url)} alt="" loading="lazy" decoding="async" className={`absolute inset-0 size-full object-contain transition-opacity duration-500 ${shown ? "opacity-0" : "opacity-100"}`} />
      ) : (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          className={`${className} transition-opacity duration-500 ${url && shown ? "opacity-0" : "opacity-100"}`}
        />
      )}
      {url && mounted && (
        <div className={`absolute inset-0 ${still ? "" : "transition-opacity duration-500"} ${shown ? "opacity-100" : "opacity-0"}`}>
          {/* a model that fails to load leaves its artwork showing (it never reports ready) */}
          <Contain>
          <MascotModel
            url={url}
            align={align}
            active={visible}
            onReady={() => setReady(url)}
            onLost={() => lost.current()}
            onSnapshot={(d) => {
              snapshots.set(key, d);
              snapped((n) => n + 1);
            }}
          />
          </Contain>
          {art?.overlay && !model && (
            // eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing to optimise
            <img src={art.overlay.src} alt="" className="mascot-float absolute h-auto" style={art.overlay.style} />
          )}
        </div>
      )}
      {art?.overlay && !model && !mounted && (
        // eslint-disable-next-line @next/next/no-img-element -- same prop over the snapshot
        <img src={art.overlay.src} alt="" className="mascot-float absolute h-auto" style={art.overlay.style} />
      )}
    </div>
  );
}
