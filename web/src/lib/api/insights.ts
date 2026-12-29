/**
 * Clinic OS reports, Home and single figures on the FastAPI backend (/clinics/{id}/insights). The screens and the
 * metric definitions are the ones the demo uses; the backend sends the numbers and this adds each one's definition.
 */
import type { Appointment, ClinicHome } from "@/sample/clinic";
import { METRICS, type MetricDef, type MetricValue, type Tile } from "@/sample/reports";
import type { Trends } from "@/components/clinic/home/Kpis";
import { fmd } from "../fmd.ts";

export type LiveHomeData = Omit<ClinicHome, "followUps"> & { collected: { totalInr: number; count: number } | null; trends: Trends };
export type Query = { start: string; end: string; dentist_id?: string; category?: string; chair_id?: string };

/** Where the backend counts a little differently from the sample clinic, the ⓘ says so. */
const LIVE: Record<string, Partial<MetricDef>> = {
  netRevenue: { formula: "List fees on paid bills − discounts − credit notes, excluding GST, by bill date", exclusions: "Void and unpaid bills; GST" },
  chairUtilisation: { formula: "Minutes of completed visits ÷ open chair-minutes × 100. Open = your clinic's hours for each chair, without closed days" },
  dentistUtilisation: { formula: "Minutes of completed visits ÷ minutes the dentists work here × 100, without closed days and leave", exclusions: undefined },
  emptyChairHours: { exclusions: "Closed days" },
  nextFreeSlot: { formula: "Days from today to each dentist's first free 30 minutes in the next two weeks, averaged. As of now, not for the period" },
  lostRevenue: { formula: "Your price list's fee for the treatments booked in no-shows + late cancels" },
  recallOverdue: { formula: "Patients whose last visit was over 180 days ago (due in the 12 months to the period end) with nothing booked, called or not", exclusions: "Patients who said they're not interested, and wrong numbers" },
  recallCompletion: { exclusions: "Patients who said they're not interested, and wrong numbers" },
  recallConversion: { formula: "Recalls with a call logged in the period that led to a visit or a booking ÷ recalls called × 100" },
  discountTotal: { label: "Discounts and credits", formula: "Discounts and credit notes on paid bills, excluding GST" },
  gstCollected: { label: "GST charged", formula: "GST on every invoice made in the period, paid or not, less credit notes", numerator: "GST on invoices" },
  exemptValue: { formula: "List fee − discount on invoice lines with a 0% GST rate, paid or not, less credit notes" },
};
const def = (id: string): MetricDef => ({ ...METRICS[id], ...LIVE[id] });

const url = (id: string, path: string, q: Record<string, string | undefined>) =>
  `/clinics/${id}/insights/${path}?${new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => Boolean(e[1])))}`;

export const insights = {
  home: (id: string, day: string) => fmd<LiveHomeData>(url(id, "home", { day })),
  day: <T,>(id: string, day: string) => fmd<T>(url(id, "day", { day })),
  /** a report in the shape its screen takes */
  report: async <T,>(id: string, name: string, q: Query) => {
    const r = await fmd<T & { tiles?: Tile[] }>(url(id, `reports/${name}`, q));
    return (r.tiles ? { ...r, tiles: r.tiles.map((t) => ({ ...t, def: def(t.id) })) } : r) as T;
  },
  figure: (id: string, name: string, q: Query) => fmd<MetricValue>(url(id, `figures/${name}`, q)),
  rows: (id: string, name: string, q: Query) => fmd<Appointment[]>(url(id, `rows/${name}`, q)),
};
