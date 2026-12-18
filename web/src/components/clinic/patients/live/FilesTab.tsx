"use client";

import { FileImage, FileText, Upload } from "lucide-react";
import { useState } from "react";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { patients, shortDate, type Doc, type DocKind } from "@/lib/api/patients";
import { ErrorLine, h3, row, useLoad, useRun } from "./ui";

export const KIND: Record<DocKind, string> = {
  xray: "X-ray",
  photo: "Photo",
  report: "Report",
  prescription: "Prescription",
  referral: "Referral",
  consent: "Consent",
  id_proof: "ID proof",
  insurance: "Insurance",
  other: "Other",
};
const kb = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

/** Patient files: GET/POST /documents, open, and remove with a reason (the record keeps who removed it). */
export function FilesTab({ clinicId, patientId, say }: { clinicId: string; patientId: string; say: (m: string) => void }) {
  const docs = useLoad(() => patients.docs(clinicId, patientId));
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Doc | null>(null);
  const [kind, setKind] = useState<DocKind | "">("");

  if (!docs.data) return docs.err ? <ErrorLine>{docs.err}</ErrorLine> : <Panel className="h-[220px] motion-safe:animate-pulse" />;
  const kinds = [...new Set(docs.data.map((d) => d.kind))];
  const shown = kind ? docs.data.filter((d) => d.kind === kind) : docs.data;
  return (
    <>
      <Panel as="section" className="p-4 sm:p-5">
        <h3 className={`${h3} mb-2`}>
          Files
          <Button size="sm" onClick={() => setAdding(true)}>
            <Upload className="size-4" strokeWidth={2} /> Upload
          </Button>
        </h3>
        {kinds.length > 1 && (
          <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Filter files">
            {(["", ...kinds] as (DocKind | "")[]).map((k) => (
              <button key={k || "all"} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`rounded-full border px-3 py-1 text-[13.5px] ${kind === k ? "border-[var(--accent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2"}`}>
                {k ? KIND[k] : "All"}
              </button>
            ))}
          </div>
        )}
        {shown.length === 0 ? (
          <Empty title="No files yet" hint="X-rays, photos and signed forms appear here." />
        ) : (
          <ul>
            {shown.map((d) => (
              <li key={d.id} className={row}>
                <a href={patients.docUrl(clinicId, patientId, d.id)} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-3 hover:text-ink">
                  {d.content_type.startsWith("image/") ? <FileImage className="size-5 shrink-0 text-ink-3" strokeWidth={1.5} /> : <FileText className="size-5 shrink-0 text-ink-3" strokeWidth={1.5} />}
                  <span className="min-w-0">
                    <span className="block truncate text-[length:calc(15px*var(--ts))] text-ink">{d.title}</span>
                    <span className="block text-[13px] text-ink-3">
                      {shortDate(d.taken_on ?? d.created_at)} · {d.uploaded_by_name} · {kb(d.size_bytes)}
                      {d.teeth?.length ? ` · teeth ${d.teeth.join(", ")}` : ""}
                    </span>
                  </span>
                </a>
                <span className="flex items-center gap-2">
                  <Tag tone="muted">{KIND[d.kind]}</Tag>
                  {d.can_remove && (
                    <button type="button" onClick={() => setRemoving(d)} className="text-[13.5px] text-ink-3 hover:text-ink">
                      Remove
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {adding && (
        <UploadSheet
          onClose={() => setAdding(false)}
          onSave={async (f) => {
            const d = await patients.addDoc(clinicId, patientId, f);
            docs.setData((l) => [d, ...(l ?? [])]);
            setAdding(false);
            say(`${d.title} uploaded.`);
          }}
        />
      )}
      {removing && (
        <RemoveSheet
          doc={removing}
          onClose={() => setRemoving(null)}
          onSave={async (reason) => {
            await patients.removeDoc(clinicId, patientId, removing.id, reason);
            docs.setData((l) => l?.filter((x) => x.id !== removing.id) ?? null);
            setRemoving(null);
            say("File removed. The record keeps a note of who removed it and why.");
          }}
        />
      )}
    </>
  );
}

function UploadSheet({ onClose, onSave }: { onClose: () => void; onSave: (f: { kind: DocKind; file: File; title?: string; teeth?: string }) => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<DocKind>("xray");
  const [title, setTitle] = useState("");
  const [teeth, setTeeth] = useState("");
  const { busy, err, setErr, run } = useRun();
  return (
    <Sheet title="Upload a file" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!file) return setErr("Choose a file.");
          void run(() => onSave({ kind, file, title: title.trim() || undefined, teeth: teeth.trim() || undefined }));
        }}
      >
        <label className="grid cursor-pointer place-items-center gap-1 rounded-2xl border border-dashed border-line-strong p-6 text-center text-[14.5px] text-ink-2 hover:border-[var(--accent)]">
          <Upload className="size-5 text-ink-3" strokeWidth={1.75} />
          {file ? file.name : "Choose an image or PDF"}
          <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <Field label="Type">
          <select className={fieldCls} value={kind} onChange={(e) => setKind(e.target.value as DocKind)}>
            {(Object.keys(KIND) as DocKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Title (optional)">
          <input className={fieldCls} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={file?.name} />
        </Field>
        {(kind === "xray" || kind === "photo") && (
          <Field label="Teeth (optional)" hint="FDI numbers, for example 36 37">
            <input className={fieldCls} inputMode="numeric" value={teeth} onChange={(e) => setTeeth(e.target.value)} />
          </Field>
        )}
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Uploading…" : "Upload"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function RemoveSheet({ doc, onClose, onSave }: { doc: Doc; onClose: () => void; onSave: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const { busy, err, run } = useRun();
  return (
    <Sheet title={`Remove ${doc.title}?`} onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSave(reason.trim()));
        }}
      >
        <Field label="Reason" hint="Kept with the record, e.g. uploaded to the wrong patient">
          <input className={fieldCls} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <ErrorLine>{err}</ErrorLine>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            Remove file
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
