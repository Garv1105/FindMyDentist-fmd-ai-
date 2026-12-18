"use client";

import { AlertTriangle, ArrowLeft, CalendarPlus, Smartphone } from "lucide-react";
import Link from "@/components/Link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, Empty, Panel, Tag, type Tone } from "@/components/app/kit";
import { initialsOf, patients, shortDate, type PatientDetail } from "@/lib/api/patients";
import { fmtPhone } from "@/lib/fmd";
import { useClinic } from "../../Shell";
import { ChartTab } from "./ChartTab";
import { FilesTab } from "./FilesTab";
import { MedicalTab } from "./MedicalTab";
import { MoneyTab } from "./MoneyTab";
import { PerioTab } from "./PerioTab";
import { PlansTab } from "./PlansTab";
import { RxTab } from "./RxTab";
import { TestsTab } from "./TestsTab";
import { ErrorLine, Loading, Tabs, useLoad, useRun, useSay } from "./ui";

const ALL = [
  ["visits", "Visits"],
  ["medical", "Medical"],
  ["chart", "Chart & notes"],
  ["perio", "Gum chart"],
  ["plans", "Plans"],
  ["rx", "Prescriptions"],
  ["tests", "Tests"],
  ["files", "Files"],
  ["money", "Bills"],
] as const;
type Tab = (typeof ALL)[number][0];
/** The front desk sees who the patient is, their visits, files and money; the clinical tabs are for dentists. */
const DESK: Tab[] = ["visits", "files", "money"];
const VISIT: Record<PatientDetail["visits"][number]["status"], [string, Tone]> = {
  requested: ["Requested", "warn"],
  booked: ["Booked", "accent"],
  confirmed: ["Confirmed", "accent"],
  checked_in: ["Checked in", "ok"],
  completed: ["Completed", "ok"],
  no_show: ["No-show", "bad"],
  cancelled: ["Cancelled", "muted"],
};
const SEX = { female: "Female", male: "Male", other: "Other", undisclosed: "Not given" } as const;

/** One patient's record on the FastAPI backend (GET /clinics/{id}/patients/{pid}) with every part as a tab. */
export function LivePatient() {
  const { clinic, base } = useClinic();
  const { patientId } = useParams<{ patientId: string }>();
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const p = useLoad(() => patients.get(clinic.id, patientId));
  const [say, toast] = useSay();

  if (!p.data) {
    if (!p.err) return <Loading tall />;
    return (
      <Panel className="mx-auto max-w-[460px] p-7 text-center">
        <h2 className="text-[length:calc(20px*var(--hs))] font-medium text-ink">Patient not found</h2>
        <p className="mt-2 text-[length:calc(15px*var(--ts))] text-ink-3">{p.err}</p>
        <ButtonLink href={`${base}/patients`} variant="secondary" className="mt-5">
          Back to patients
        </ButtonLink>
      </Panel>
    );
  }
  const d = p.data;
  const tabs = ALL.filter(([t]) => d.can_see_clinical || DESK.includes(t));
  const asked = params.get("tab") as Tab | null;
  const tab: Tab = asked && tabs.some(([t]) => t === asked) ? asked : "visits";
  const setTab = (t: Tab) => {
    const q = new URLSearchParams(params);
    if (t === "visits") q.delete("tab");
    else q.set("tab", t);
    router.replace(`${path}${q.size ? `?${q}` : ""}`, { scroll: false });
  };
  const flags = d.medical?.flags ?? [];
  const props = { clinicId: clinic.id, patientId: d.id, say };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <Link href={`${base}/patients`} className="mr-auto inline-flex items-center gap-1.5 text-[14.5px] text-ink-2 hover:text-ink">
          <ArrowLeft className="size-4" strokeWidth={1.75} />
          All patients
        </Link>
        <ButtonLink variant="secondary" size="sm" href={`${base}/calendar?patient=${d.id}`}>
          <CalendarPlus className="size-4" strokeWidth={1.75} />
          Book
        </ButtonLink>
      </div>
      {toast}

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 self-start">
          <Panel as="section" className="p-5">
            <div className="mb-4 flex items-center gap-3.5">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--surface-elevated)] text-[length:calc(17px*var(--ts))] font-semibold text-ink ring-[1.5px] ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]">{initialsOf(d.full_name)}</span>
              <span className="min-w-0">
                <span className="block text-[length:calc(19px*var(--hs))] font-medium text-ink">{d.full_name}</span>
                <span className="block text-[13.5px] text-ink-3">
                  #{d.number} · since {shortDate(d.created_at)}
                </span>
              </span>
            </div>
            <dl className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[14.5px]">
              {(
                [
                  ["Age · sex", [d.age != null && `${d.age}`, d.sex && SEX[d.sex]].filter(Boolean).join(" · ")],
                  ["Phone", d.phone && fmtPhone(d.phone)],
                  ["Emergency", d.emergency_name && `${d.emergency_name}${d.emergency_phone ? `, ${fmtPhone(d.emergency_phone)}` : ""}`],
                  ["Email", d.email],
                  ["Guardian", d.guardian_name],
                  ["Language", d.language],
                  ["Address", [d.address, d.city, d.postal_code].filter(Boolean).join(", ")],
                  ["Insurance", d.insurer && [d.insurer, d.insurance_plan].filter(Boolean).join(" · ")],
                  ["ABHA", d.abha_number],
                  ["Referred by", d.referred_by],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-ink-3">{k}</dt>
                    <dd className="break-words text-ink">{v}</dd>
                  </div>
                ))}
            </dl>
            {(flags.length > 0 || !!d.alerts?.length) && (
              <div role="note" className="mt-4 rounded-2xl border border-[color-mix(in_srgb,var(--tone-bad)_40%,transparent)] bg-[color-mix(in_srgb,var(--tone-bad)_8%,transparent)] p-3.5 text-[14.5px] text-ink">
                <p className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-[var(--tone-bad)]">
                  <AlertTriangle className="size-3.5" strokeWidth={2.25} /> Medical alerts
                </p>
                {flags.map((f) => (
                  <p key={f.kind + f.text} className={f.severe ? "font-medium" : ""}>
                    {f.text}
                  </p>
                ))}
                {!flags.length && d.alerts?.map((a) => <p key={a}>{a}</p>)}
              </div>
            )}
            {d.same_phone.length > 0 && (
              <div className="mt-4 text-[13.5px] text-ink-3">
                Same mobile:{" "}
                {d.same_phone.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && ", "}
                    <Link href={`${base}/patients/${s.id}`} className="text-ink-2 underline-offset-2 hover:text-ink hover:underline">
                      {s.full_name}
                    </Link>
                  </span>
                ))}
              </div>
            )}
          </Panel>
          {!d.erased && <FmdInvite clinicId={clinic.id} patientId={d.id} say={say} />}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Tabs label="Patient record" tabs={tabs} value={tab} onChange={setTab} />
          {tab === "visits" && <Visits d={d} base={base} />}
          {tab === "medical" && d.medical && <MedicalTab {...props} medical={d.medical} onChange={(m) => p.setData({ ...d, medical: m })} />}
          {tab === "chart" && <ChartTab {...props} />}
          {tab === "perio" && <PerioTab {...props} />}
          {tab === "plans" && <PlansTab {...props} patientName={d.full_name} />}
          {tab === "rx" && <RxTab {...props} />}
          {tab === "tests" && <TestsTab {...props} />}
          {tab === "files" && <FilesTab {...props} />}
          {tab === "money" && <MoneyTab {...props} patientName={d.full_name} base={base} />}
        </div>
      </div>
    </div>
  );
}

function Visits({ d, base }: { d: PatientDetail; base: string }) {
  if (!d.visits.length)
    return (
      <Panel className="p-5">
        <Empty title="No visits yet" hint="Book one from the calendar." />
      </Panel>
    );
  return (
    <Panel as="section" className="p-5">
      <ol className="relative border-l-2 border-line-strong pl-5">
        {d.visits.map((v) => (
          <li key={v.id} className="relative pb-5 last:pb-0">
            <span className="absolute -left-[27px] top-1 size-3 rounded-full bg-[var(--surface-elevated)] ring-2 ring-[var(--accent)]" aria-hidden />
            <p className="text-[13px] text-ink-3">
              {new Date(v.starts_at).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-[length:calc(15.5px*var(--ts))] font-medium text-ink">
              <Link href={`${base}/calendar?visit=${v.id}`} className="hover:underline">
                {v.treatment || "Visit"}
              </Link>
              <Tag tone={VISIT[v.status][1]}>{VISIT[v.status][0]}</Tag>
            </p>
            <p className="text-[14.5px] text-ink-2">{v.dentist_name}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** Invite the patient to the FMD app (GET/POST /fmd-invite): their plans, bills and records then reach them there. */
function FmdInvite({ clinicId, patientId, say }: { clinicId: string; patientId: string; say: (m: string) => void }) {
  const inv = useLoad(() => patients.invite(clinicId, patientId));
  const { busy, err, run } = useRun();
  const [sent, setSent] = useState(false);
  const s = inv.data;
  if (!s) return null;
  return (
    <Panel as="section" className="p-5">
      <p className="mb-1 flex items-center gap-2 text-[length:calc(15px*var(--ts))] font-medium text-ink">
        <Smartphone className="size-4 text-[var(--accent)]" strokeWidth={1.75} /> FMD app
      </p>
      <p className="text-[14px] text-ink-2">
        {s.state === "on_fmd"
          ? "On FMD. Plans, bills and prescriptions reach them in the app."
          : s.state === "no_phone"
            ? "Add a mobile number to invite them to FMD."
            : s.state === "invited"
              ? `Invited${s.last_sent_at ? ` on ${shortDate(s.last_sent_at)}` : ""}. Not joined yet.`
              : "Not on FMD yet. Invite them to see plans and pay bills from their phone."}
      </p>
      <ErrorLine>{err}</ErrorLine>
      {s.can_send && s.state !== "on_fmd" && !sent && (
        <Button
          size="sm"
          variant="secondary"
          className="mt-3"
          disabled={busy}
          onClick={() =>
            run(async () => {
              inv.setData(await patients.sendInvite(clinicId, patientId));
              setSent(true);
              say("Invitation sent by SMS.");
            })
          }
        >
          {s.state === "invited" ? "Send again" : "Send invitation"}
        </Button>
      )}
    </Panel>
  );
}

