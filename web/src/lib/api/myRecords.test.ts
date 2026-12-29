import assert from "node:assert/strict";
import { test } from "node:test";
import { money, todos, upcoming, type MyRecord } from "./myRecords.ts";

const rec = (o: Partial<MyRecord>): MyRecord =>
  ({ clinic_id: "c1", clinic: { name: "Smile", address: "", phone: null, gstin: null }, timezone: "Asia/Kolkata", patient_id: "p1", patient_number: 1, patient_name: "Asha", date_of_birth: null, alerts: [], visits: [], plans: [], bills: [], prescriptions: [], tests: [], documents: [], due_paise: 0, pay_online: false, chart: { teeth: {}, findings: [], child: false }, ...o }) as MyRecord;

test("money from paise", () => {
  assert.equal(money(125000), "₹1,250");
  assert.equal(money(125050), "₹1,250.50");
});

test("to-dos: waiting plans and dues, with the family member when one clinic has two", () => {
  const plan = { id: "x", number: 2, name: null, status: "proposed", total: 4000 } as unknown as MyRecord["plans"][number];
  const list = todos([rec({ plans: [plan], due_paise: 50000, pay_online: true }), rec({ patient_id: "p2", patient_name: "Ravi" })]);
  assert.equal(list.length, 2);
  assert.equal(list[0].text, "Treatment plan 2 from Smile (Asha) is waiting for your answer (₹4,000).");
  assert.deepEqual([list[1].text, list[1].action, list[1].href], ["₹500 due at Smile (Asha).", "Pay", "/records/p1?tab=bills"]);
});

test("upcoming visits skip past and finished ones", () => {
  const now = Date.parse("2026-12-27T10:00:00Z");
  const v = (id: string, at: string, status: string) => ({ id, starts_at: at, status, treatment: null, dentist_name: "A" });
  const r = rec({ visits: [v("a", "2026-12-28T10:00:00Z", "confirmed"), v("b", "2026-12-20T10:00:00Z", "confirmed"), v("c", "2026-12-29T10:00:00Z", "cancelled"), v("d", "2026-12-27T08:00:00Z", "booked")] });
  assert.deepEqual(upcoming(r, now).map((x) => x.id), ["d", "a"]);
});
