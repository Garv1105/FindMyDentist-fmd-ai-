import assert from "node:assert/strict";
import { test } from "node:test";
import { guideFor } from "./treatmentGuide.ts";

test("each need on Find a dentist opens its own guide; anything else opens none", () => {
  const titles = ["tooth pain", "root canal", "braces", "missing tooth", "bleeding gums", "teeth cleaning", "check-up", "child dentist"].map((q) => guideFor(q)?.title);
  assert.deepEqual(titles, ["Tooth pain and root canals", "Tooth pain and root canals", "Braces and aligners", "Replacing a missing tooth", "Gum problems", "Check-ups and cleaning", "Check-ups and cleaning", "Taking a child to the dentist"]);
  assert.equal(guideFor("Dr. Iyer"), null);
  assert.equal(guideFor(undefined), null);
});
