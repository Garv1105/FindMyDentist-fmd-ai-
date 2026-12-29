import assert from "node:assert/strict";
import { test } from "node:test";
import { ago } from "./content.ts";

test("ago: minutes, hours, days, then a date", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  assert.equal(ago("2026-12-28T11:59:40Z", now), "now");
  assert.equal(ago("2026-12-28T11:15:00Z", now), "45m");
  assert.equal(ago("2026-12-28T07:00:00Z", now), "5h");
  assert.equal(ago("2026-12-25T12:00:00Z", now), "3d");
  assert.equal(ago("2026-11-01T12:00:00Z", now), "1 Nov");
});
