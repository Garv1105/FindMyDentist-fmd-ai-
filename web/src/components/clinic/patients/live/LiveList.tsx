"use client";

import { Plus, Search } from "lucide-react";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useState, type FormEvent } from "react";
import { Button, Empty, Panel, Tag } from "@/components/app/kit";
import { EmergencyFields } from "@/components/app/EmergencyFields";
import { Field, fieldCls, Sheet } from "@/components/app/Sheet";
import { initialsOf, patients, shortDate, type PatientFilter, type PatientListItem } from "@/lib/api/patients";
import { fmtPhone } from "@/lib/fmd";
import { useClinic } from "../../Shell";
import { ErrorLine, useRun } from "./ui";

const FILTERS: [PatientFilter, string][] = [
  ["all", "All"],
  ["upcoming", "Coming in"],
  ["in_treatment", "Treatment in progress"],
  ["alerts", "Medical alerts"],
  ["incomplete", "Details missing"],
];
const SEX: Record<string, string> = { female: "F", male: "M", other: "Other", undisclosed: "—" };
const meta = (p: PatientListItem) => [p.sex && SEX[p.sex], p.age != null && `${p.age}`, p.phone && fmtPhone(p.phone)].filter(Boolean).join(" · ");

function Avatar({ name }: { name: string }) {
  return <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--surface-elevated)] text-[13.5px] font-semibold text-ink ring-1 ring-[var(--border-strong)]">{initialsOf(name)}</span>;
}

function Flags({ p }: { p: PatientListItem }) {
  const severe = p.flags?.filter((f) => f.severe) ?? [];
  return (
    <span className="flex flex-wrap gap-1.5">
      {severe.slice(0, 2).map((f) => (
        <Tag key={f.text} tone="bad">
          {f.text}
        </Tag>
      ))}
      {p.incomplete && <Tag tone="warn">Details missing</Tag>}
    </span>
  );
}

/** Clinic OS patients on the FastAPI backend: GET/POST /clinics/{id}/patients. */
export function LivePatientList() {
  const { clinic, base } = useClinic();
  const router = useRouter();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q.trim());
  const [filter, setFilter] = useState<PatientFilter>("all");
  const [page, setPage] = useState<{ items: PatientListItem[]; total: number } | null>(null);
  const [err, setErr] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let live = true;
    patients.list(clinic.id, { q: dq, filter }).then((r) => live && (setPage(r), setErr("")), (e: Error) => live && setErr(e.message));
    return () => void (live = false);
  }, [clinic.id, dq, filter]);

  const rows = page?.items;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative min-w-[240px] flex-1">
          <span className="sr-only">Search patients</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, phone or patient number" className={`${fieldCls} rounded-full pl-11`} />
        </label>
        <Button onClick={() => setAdding(true)}>
          <Plus className="size-4" strokeWidth={2.25} />
          New patient
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter patients">
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3.5 py-1.5 text-[14px] ${filter === f ? "border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent-soft)] text-ink" : "border-line text-ink-2 hover:text-ink"}`}
          >
            {label}
            {filter === f && page ? <span className="text-ink-3"> {page.total}</span> : null}
          </button>
        ))}
      </div>

      <ErrorLine>{err}</ErrorLine>

      <Panel as="section" className="overflow-hidden">
        {!rows ? (
          <div className="h-[360px] motion-safe:animate-pulse" aria-busy />
        ) : rows.length === 0 ? (
          <div className="p-5">
            <Empty title={dq || filter !== "all" ? "No patients match" : "No patients yet"} hint={dq ? "Check the spelling, or search by phone number." : "Add your first patient to start their record."} />
          </div>
        ) : (
          <>
            <table className="hidden w-full text-left lg:table">
              <thead>
                <tr className="border-b border-line text-[13px] text-ink-3">
                  {["Patient", "Number", "Last visit", "Next visit", "Alerts"].map((h) => (
                    <th key={h} className="px-4 py-3 font-medium first:pl-5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={`border-b border-line text-[14.5px] last:border-0 hover:bg-[var(--surface-glass)] ${p.erased ? "opacity-60" : ""}`}>
                    <td className="px-4 py-3">
                      <Link href={`${base}/patients/${p.id}`} className="flex items-center gap-3 whitespace-nowrap">
                        <Avatar name={p.full_name} />
                        <span>
                          <span className="block font-medium text-ink">{p.full_name}</span>
                          <span className="block text-[13px] text-ink-3">{meta(p)}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ink-2">#{p.number}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink">{p.last_visit ? shortDate(p.last_visit) : <span className="text-ink-3">New patient</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink">{p.next_visit ? <Tag tone="accent">{shortDate(p.next_visit)}</Tag> : <span className="text-ink-3">—</span>}</td>
                    <td className="px-4 py-3">
                      <Flags p={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="lg:hidden">
              {rows.map((p) => (
                <li key={p.id} className="border-b border-line last:border-0">
                  <Link href={`${base}/patients/${p.id}`} className="flex items-start gap-3 px-4 py-3.5">
                    <Avatar name={p.full_name} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">{p.full_name}</span>
                      <span className="block text-[13px] text-ink-3">
                        #{p.number} · {meta(p)}
                      </span>
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        {p.next_visit && <Tag tone="accent">Next {shortDate(p.next_visit)}</Tag>}
                        <Flags p={p} />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {page && page.total > rows.length && <p className="border-t border-line px-5 py-3 text-[13.5px] text-ink-3">Showing {rows.length} of {page.total}. Search to find someone further down.</p>}
          </>
        )}
      </Panel>

      {adding && <NewPatient clinicId={clinic.id} onClose={() => setAdding(false)} onAdded={(id) => router.push(`${base}/patients/${id}`)} />}
    </div>
  );
}

function NewPatient({ clinicId, onClose, onAdded }: { clinicId: string; onClose: () => void; onAdded: (id: string) => void }) {
  const [f, setF] = useState({ name: "", phone: "", ecName: "", ecPhone: "", dob: "", sex: "" });
  const { busy, err, run } = useRun();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const p = await run(() =>
      patients.create(clinicId, {
        full_name: f.name.trim(),
        phone: f.phone.trim(),
        date_of_birth: f.dob || null,
        sex: (f.sex || null) as "female" | "male" | "other" | null,
        emergency_name: f.ecName.trim() || null,
        emergency_phone: f.ecPhone.trim() || null,
      }),
    );
    if (p) onAdded(p.id);
  };
  return (
    <Sheet title="New patient" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Full name">
          <input className={fieldCls} required maxLength={200} value={f.name} onChange={set("name")} autoComplete="off" />
        </Field>
        <Field label="Mobile number" hint="Used for reminders once the patient agrees">
          <input className={fieldCls} required type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} placeholder="98450 12345" />
        </Field>
        <EmergencyFields who="their" name={f.ecName} phone={f.ecPhone} onName={(ecName) => setF({ ...f, ecName })} onPhone={(ecPhone) => setF({ ...f, ecPhone })} />
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Date of birth">
            <input className={fieldCls} type="date" value={f.dob} onChange={set("dob")} />
          </Field>
          <Field label="Sex">
            <select className={fieldCls} value={f.sex} onChange={set("sex")}>
              <option value="">Choose</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </Field>
        </div>
        <ErrorLine>{err}</ErrorLine>
        <div className="mt-1 flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Adding…" : "Add patient"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
