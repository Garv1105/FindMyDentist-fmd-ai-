"use client";

import { ArrowUpRight, Circle, Type, Undo2 } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/app/kit";
import { Sheet } from "@/components/app/Sheet";
import { fmd } from "@/lib/fmd";
import { ErrorLine, useLoad, useRun } from "./ui";

/** On a 1000 × 1000 grid over the image (Keshav's Shape), so it scales with any screen. */
type Shape = { type: "circle" | "arrow" | "text"; x: number; y: number; x2?: number | null; y2?: number | null; r?: number | null; text?: string | null; color: Color };
type Color = "red" | "yellow" | "green" | "blue" | "white";
type Layer = { shapes: Shape[]; author_name: string | null; created_at: string | null; versions: number };
const COLORS: Record<Color, string> = { red: "#ef4444", yellow: "#facc15", green: "#22c55e", blue: "#3b82f6", white: "#ffffff" };
const TOOLS = [
  ["circle", "Circle", Circle],
  ["arrow", "Arrow", ArrowUpRight],
  ["text", "Label", Type],
] as const;
const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(n)));

/**
 * Mark up an X-ray or photo: circles, arrows and short labels drawn over the image (GET/PUT
 * /documents/{id}/annotations). The image itself never changes; each save keeps the earlier version.
 */
export function XrayMarkup({ src, title, path, onClose, onSaved }: { src: string; title: string; path: string; onClose: () => void; onSaved: () => void }) {
  const layer = useLoad(() => fmd<Layer>(path));
  const [shapes, setShapes] = useState<Shape[] | null>(null);
  const [tool, setTool] = useState<Shape["type"]>("circle");
  const [color, setColor] = useState<Color>("red");
  const [label, setLabel] = useState("");
  const [draft, setDraft] = useState<Shape | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const { busy, err, setErr, run } = useRun();
  const list = shapes ?? layer.data?.shapes ?? [];

  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [clamp(((e.clientX - r.left) / r.width) * 1000), clamp(((e.clientY - r.top) / r.height) * 1000)] as const;
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const [x, y] = at(e);
    if (tool === "text") {
      if (!label.trim()) return setErr("Type the label first, then click where it goes.");
      return setShapes([...list, { type: "text", x, y, text: label.trim().slice(0, 80), color }]);
    }
    box.current!.setPointerCapture(e.pointerId);
    setDraft(tool === "circle" ? { type: "circle", x, y, r: 5, color } : { type: "arrow", x, y, x2: x, y2: y, color });
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!draft) return;
    const [x, y] = at(e);
    setDraft(draft.type === "circle" ? { ...draft, r: Math.max(5, Math.min(500, Math.round(Math.hypot(x - draft.x, y - draft.y)))) } : { ...draft, x2: x, y2: y });
  };
  const up = () => {
    if (draft && (draft.type === "circle" ? (draft.r ?? 0) > 8 : Math.hypot((draft.x2 ?? 0) - draft.x, (draft.y2 ?? 0) - draft.y) > 15)) setShapes([...list, draft]);
    setDraft(null);
  };

  return (
    <Sheet title={`Mark up · ${title}`} onClose={onClose} wide>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Tool" className="flex gap-1 rounded-full border border-line p-1">
            {TOOLS.map(([k, l, Icon]) => (
              <button key={k} type="button" role="radio" aria-checked={tool === k} onClick={() => setTool(k)} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13.5px] ${tool === k ? "bg-[var(--accent-soft)] text-ink" : "text-ink-3"}`}>
                <Icon className="size-4" strokeWidth={1.75} /> {l}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Colour" className="flex gap-1.5">
            {(Object.keys(COLORS) as Color[]).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} onClick={() => setColor(c)} className={`size-7 rounded-full border-2 ${color === c ? "border-ink" : "border-transparent"}`} style={{ background: COLORS[c] }} />
            ))}
          </div>
          {tool === "text" && <input aria-label="Label text" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="e.g. caries 36" className="h-9 rounded-full border border-line bg-[var(--surface-glass)] px-3 text-[14px] text-ink" />}
          <Button size="sm" variant="secondary" className="ml-auto" disabled={!list.length} onClick={() => setShapes(list.slice(0, -1))}>
            <Undo2 className="size-4" strokeWidth={1.75} /> Undo
          </Button>
        </div>
        <p className="text-[13px] text-ink-3">{tool === "text" ? "Type a label, then click where it goes." : `Drag on the image to draw ${tool === "circle" ? "a circle" : "an arrow"}.`}</p>
        <div className="relative mx-auto w-full max-w-[720px] overflow-hidden rounded-2xl border border-line bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element -- the patient's own file, served by the backend */}
          <img src={src} alt={title} className="block w-full select-none" draggable={false} />
          <svg ref={box} viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 size-full cursor-crosshair touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} aria-label="Drawing layer">
            <defs>
              {(Object.keys(COLORS) as Color[]).map((c) => (
                <marker key={c} id={`ah-${c}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M0 0 10 5 0 10z" fill={COLORS[c]} />
                </marker>
              ))}
            </defs>
            {[...list, ...(draft ? [draft] : [])].map((s, i) =>
              s.type === "circle" ? (
                <circle key={i} cx={s.x} cy={s.y} r={s.r ?? 20} fill="none" stroke={COLORS[s.color]} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 3 }} />
              ) : s.type === "arrow" ? (
                <line key={i} x1={s.x} y1={s.y} x2={s.x2 ?? s.x} y2={s.y2 ?? s.y} stroke={COLORS[s.color]} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 3 }} markerEnd={`url(#ah-${s.color})`} />
              ) : (
                <text key={i} x={s.x} y={s.y} fill={COLORS[s.color]} fontSize={34} fontWeight={600} paintOrder="stroke" stroke="#000" strokeWidth={6} style={{ fontFamily: "inherit" }}>
                  {s.text}
                </text>
              ),
            )}
          </svg>
        </div>
        {layer.data?.author_name && layer.data.created_at && (
          <p className="text-[13px] text-ink-3">
            Last saved by {layer.data.author_name} on {new Date(layer.data.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            {layer.data.versions > 1 && ` · ${layer.data.versions} versions kept`}
          </p>
        )}
        <ErrorLine>{err || layer.err}</ErrorLine>
        <div className="flex gap-2">
          <Button disabled={busy || shapes === null} onClick={() => void run(async () => (await fmd<Layer>(path, { method: "PUT", body: { shapes: list } }), onSaved()))}>
            {busy ? "Saving…" : "Save markup"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
