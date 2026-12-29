"use client";

import { Camera, Check, Plus } from "lucide-react";
import { useState } from "react";
import { Button, Tag, type Tone } from "@/components/app/kit";
import { ErrorLine, Loading, useLoad } from "@/components/clinic/patients/live/ui";
import { lists, setup, type Photo } from "@/lib/api/setup";
import type { StepProps } from "./LiveSetup";

const MAX = 12;
type Need = "check" | "recommended" | "optional";
/** What each shot is for, in the order a clinic would take them. */
const SHOTS: Record<Photo["kind"], { tip: string; need: Need }> = {
  signboard: { tip: "From the street, with your clinic name readable. FMD uses it to confirm the clinic is real.", need: "check" },
  exterior: { tip: "The building or entrance, so patients recognise it when they arrive.", need: "recommended" },
  reception: { tip: "Clean and well lit. This usually makes the best cover photo.", need: "recommended" },
  operatory: { tip: "The dental chair and room, tidy, with the lights on.", need: "recommended" },
  equipment: { tip: "X-ray, scanner, sterilisation: anything patients would value.", need: "optional" },
  team: { tip: "Your dentists and staff together. Ask everyone before you upload.", need: "optional" },
};
const NEED: Record<Need, [string, Tone]> = { check: ["Needed to get listed", "warn"], recommended: ["Recommended", "accent"], optional: ["Optional", "muted"] };

/** Photos upload one kind at a time and save straight away; the first one is the cover. */
export function Photos({ clinicId, profile, canEdit, done }: StepProps) {
  const kinds = useLoad(() => lists.catalog().then((c) => c.photo_kinds));
  const [photos, setPhotos] = useState<Photo[]>(profile.photos);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (kinds.err) return <ErrorLine>{kinds.err}</ErrorLine>;
  if (!kinds.data) return <Loading />;

  const act = async (id: string, fn: () => Promise<Photo[]>) => {
    setErr("");
    setBusy(id);
    try {
      setPhotos(await fn());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const add = (kind: Photo["kind"], files: FileList | null) =>
    act(kind, async () => {
      for (const f of [...(files ?? [])].slice(0, MAX - photos.length)) await setup.addPhoto(clinicId, kind, f);
      return setup.photos(clinicId);
    });
  const cover = photos[0];
  const full = photos.length >= MAX;
  const shots = kinds.data.filter((k): k is typeof k & { code: Photo["kind"] } => k.code in SHOTS);

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-[68ch] text-[14px] text-ink-2">
        The first photo is your cover: patients see it large at the top of your FMD page, and the rest in a gallery. FMD also checks the signboard against the address you gave.
      </p>
      {cover?.kind === "signboard" && photos.length > 1 && <p className="text-[13.5px] text-ink-3">Tip: a reception or treatment-room photo usually makes a better cover than the signboard.</p>}
      <ErrorLine>{err}</ErrorLine>
      <ul className="grid gap-3 md:grid-cols-2">
        {shots.map((k) => {
          const shot = SHOTS[k.code];
          const [need, tone] = NEED[shot.need];
          const mine = photos.filter((p) => p.kind === k.code);
          const id = `photo-${k.code}`;
          const uploading = busy === k.code;
          return (
            <li key={k.code} className="flex flex-col gap-3 rounded-2xl border border-line p-4">
              <div className="flex items-start gap-3">
                <span aria-hidden className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${mine.length ? "bg-[color-mix(in_srgb,var(--tone-ok)_16%,transparent)] text-[var(--tone-ok)]" : "border-2 border-line"}`}>
                  {mine.length > 0 && <Check className="size-3" strokeWidth={2.5} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium text-ink">{k.name}</p>
                  <p className="text-[13px] text-ink-3">{shot.tip}</p>
                </div>
                <Tag tone={tone}>{need}</Tag>
              </div>
              {canEdit && <input id={id} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={uploading || full} onChange={(e) => void add(k.code, e.currentTarget.files).then(() => (e.target.value = ""))} />}
              {mine.length === 0 ? (
                canEdit ? (
                  <label htmlFor={id} className={`flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong text-[13.5px] text-ink-2 transition-colors hover:text-ink ${uploading || full ? "pointer-events-none opacity-50" : ""}`}>
                    <Camera className="size-5" strokeWidth={1.75} />
                    {uploading ? "Uploading…" : `Add a ${k.name.toLowerCase()} photo`}
                  </label>
                ) : (
                  <p className="text-[13.5px] text-ink-3">None yet.</p>
                )
              ) : (
                <div className="flex flex-wrap gap-2">
                  {mine.map((p) => {
                    const isCover = p.id === cover?.id;
                    return (
                      <figure key={p.id} className={`relative w-36 overflow-hidden rounded-xl border ${isCover ? "border-[var(--accent)]" : "border-line"} ${busy === p.id ? "opacity-60" : ""}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- members-only image, sent with the session cookie */}
                        <img src={setup.photoUrl(clinicId, p.id)} alt={`${k.name} photo`} className="aspect-[4/3] w-full object-cover" />
                        <div className="absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
                          {isCover && <Tag tone="accent">Cover</Tag>}
                          {p.hidden_reason && <Tag tone="bad">Hidden by FMD</Tag>}
                        </div>
                        {canEdit && (
                          <figcaption className="flex items-center justify-between gap-1 px-2 py-1.5 text-[12.5px]">
                            {!isCover && !p.hidden_reason ? (
                              <button type="button" disabled={busy !== null} onClick={() => void act(p.id, () => setup.cover(clinicId, p.id))} className="font-medium text-ink-2 hover:text-ink">
                                Make cover
                              </button>
                            ) : (
                              <span />
                            )}
                            <button type="button" disabled={busy !== null} aria-label={`Remove this ${k.name.toLowerCase()} photo`} onClick={() => void act(p.id, async () => { await setup.removePhoto(clinicId, p.id); return setup.photos(clinicId); })} className="text-ink-3 hover:text-[var(--tone-bad)]">
                              Remove
                            </button>
                          </figcaption>
                        )}
                      </figure>
                    );
                  })}
                  {canEdit && !full && (
                    <label htmlFor={id} className={`grid w-24 cursor-pointer place-items-center rounded-xl border border-dashed border-line-strong text-[13px] text-ink-2 hover:text-ink ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                      <span className="flex flex-col items-center gap-1">
                        <Plus className="size-4" strokeWidth={2} />
                        {uploading ? "Uploading…" : "Add"}
                      </span>
                    </label>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-ink-3">
        JPG, PNG or WebP. Location and camera details are removed before saving. <span className="tabular-nums">{photos.length}</span> of {MAX} photos used.
      </p>
      <div className="border-t border-line pt-5">
        <Button onClick={done}>{photos.length ? "Continue" : "Skip for now"}</Button>
      </div>
    </div>
  );
}
