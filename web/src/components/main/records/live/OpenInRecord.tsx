"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ButtonLink, Panel } from "@/components/app/kit";
import { ErrorLine, Loading, useLoad } from "@/components/clinic/patients/live/ui";
import { myRecords } from "@/lib/api/myRecords";
import { useRequireMe } from "@/lib/me";

/** /bill/<id> and /rx/<id>: opens that bill or prescription inside the clinic's record it belongs to. */
export function OpenInRecord({ kind }: { kind: "bill" | "rx" }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useRequireMe();
  const { data, err } = useLoad(() => myRecords.all());
  const record = data?.records.find((r) => (kind === "bill" ? r.bills : r.prescriptions).some((x) => x.id === id));
  useEffect(() => {
    if (record) router.replace(kind === "bill" ? `/records/${record.patient_id}?tab=bills&open=${id}` : `/records/${record.patient_id}?tab=rx`);
  }, [record, kind, id, router]);
  if (err) return <ErrorLine>{err}</ErrorLine>;
  if (!me || !data || record) return <Loading tall />;
  return (
    <Panel className="grid justify-items-start gap-3 p-6">
      <h1 className="text-[length:calc(19px*var(--hs))] font-medium text-ink">We couldn&apos;t find that {kind === "bill" ? "bill" : "prescription"}</h1>
      <p className="text-[14.5px] text-ink-3">It may belong to a different mobile number.</p>
      <ButtonLink href="/records" variant="secondary">
        My dental records
      </ButtonLink>
    </Panel>
  );
}
