"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { VIDEOS, fetchVideo } from "../MascotArt";

// the live 3D model and three.js with it: only browsers that can't play the transparent videos (Safari, iOS) load it
const AssistantLive = dynamic(() => import("./AssistantLive"), { ssr: false });

/**
 * FMD AI's mascot beside the search bar: the guide (web/public/models/assistant.glb, built by
 * model/blender/mascots/build_assistant.sh) with a mood for each moment of the chat, crossfading between its clips:
 * idle (a little hand movement), listening (hand up by the ear, while the visitor types or speaks), thinking (hand to
 * the chin, while the answer comes, with a "…" thought bubble by its head) and explaining (presenting with both hands
 * and talking, while it types out). It blinks now and then over all of them, and turns: towards the visitor while it
 * waits or listens, towards the chat on its right as it explains. Bump ?v= when the GLB is rebuilt.
 *
 * Phones (as MascotArt's section mascots, not iOS) play a transparent video of each mood instead: its clip twice over, at
 * its turn, blinks baked in, from the full GLB (model/blender/mascots/encode_videos.sh assistant-idle …). Bump MOOD_V
 * when they are re-rendered.
 */
export type Mood = "idle" | "listening" | "thinking" | "explaining";
const MOODS: Mood[] = ["idle", "listening", "thinking", "explaining"];
const MOOD_V = 2;
const moodVideo = (m: Mood) => `/models/videos/assistant-${m}.webm?v=${MOOD_V}`;

/** Phones: every mood's video stacked, played from memory; a new mood starts its video from the top (as its clip does
 *  live) and fades in over the last, which fades out just behind it and then pauses */
function MoodVideos({ mood, active, onReady }: { mood: Mood; active: boolean; onReady: () => void }) {
  const vids = useRef<Partial<Record<Mood, HTMLVideoElement | null>>>({});
  const still = useReducedMotion(); // reduced motion: each mood's first frame
  const playing = useRef<Mood | null>(null);
  const play = (m: Mood) => {
    const v = vids.current[m];
    if (!v?.getAttribute("src")) return;
    v.currentTime = 0;
    void v.play().catch(() => {});
  };
  useEffect(() => {
    let alive = true;
    for (const m of MOODS)
      void fetchVideo(moodVideo(m)).then((u) => {
        const v = vids.current[m];
        if (!alive || !v || v.getAttribute("src") === u) return;
        v.src = u;
        if (playing.current === m) play(m);
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    playing.current = active && !still ? mood : null;
    if (!playing.current) return MOODS.forEach((m) => vids.current[m]?.pause());
    play(mood);
    const t = setTimeout(() => MOODS.forEach((m) => m !== mood && vids.current[m]?.pause()), 700);
    return () => clearTimeout(t);
  }, [mood, active, still]);
  return MOODS.map((m) => (
    <video
      key={m}
      ref={(v) => {
        vids.current[m] = v;
      }}
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      onLoadedData={m === "idle" ? onReady : undefined}
      className="absolute inset-0 size-full object-contain transition-opacity duration-[400ms]"
      style={{ opacity: m === mood ? 1 : 0, zIndex: m === mood ? 1 : 0, transitionDelay: m === mood ? "0ms" : "150ms" }}
    />
  ));
}

/** `active`: the chat is on screen (it renders only then, at the display's rate) */
export default function AssistantMascot({ mood, active }: { mood: Mood; active: boolean }) {
  const still = useReducedMotion();
  const [ready, setReady] = useState(false);
  const onReady = useMemo(() => () => setReady(true), []);
  return (
    <div aria-hidden className={`relative size-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
      {VIDEOS ? (
        <MoodVideos mood={mood} active={active} onReady={onReady} />
      ) : (
        <AssistantLive mood={mood} active={active} onReady={onReady} />
      )}
      {/* thinking: a "…" by its head, its dots rising in turn */}
      <AnimatePresence>
        {mood === "thinking" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.2 } }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
            className="chat-pane pointer-events-none absolute -top-3 left-[74%] flex origin-bottom-left items-center gap-[3px] rounded-full px-2 py-1.5"
          >
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="size-1 rounded-full bg-[var(--accent)]"
                animate={still ? { opacity: [0.4, 1, 0.4] } : { y: [0, -2.5, 0], opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
