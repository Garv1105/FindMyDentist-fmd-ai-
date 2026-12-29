import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePin } from "./setup.ts";
import { sessionsOf, toWeek, weekProblem, weekSummary } from "./schedule.ts";

test("map pins from pasted links and coordinates", () => {
  assert.deepEqual(parsePin("22.7533, 75.8937"), { lat: 22.7533, lng: 75.8937 });
  assert.deepEqual(parsePin("https://www.google.com/maps/place/X/@22.75,75.89,17z"), { lat: 22.75, lng: 75.89 });
  assert.deepEqual(parsePin("https://maps.google.com/?q=22.75,75.89"), { lat: 22.75, lng: 75.89 });
  assert.deepEqual(parsePin("https://www.google.com/maps/place/X/data=!3d22.7!4d75.8"), { lat: 22.7, lng: 75.8 });
  assert.equal(parsePin("https://maps.app.goo.gl/abc"), null);
  assert.equal(parsePin("95, 75"), null);
});

test("weekly hours round-trip and checks", () => {
  const w = toWeek([
    { weekday: 0, from: "17:00:00", to: "21:00:00" },
    { weekday: 0, from: "10:00:00", to: "14:00:00", chair: "c1" },
  ]);
  assert.deepEqual(w[0], [{ from: "10:00", to: "14:00", chair: "c1" }, { from: "17:00", to: "21:00", chair: "" }]);
  assert.deepEqual(sessionsOf(w)[0], { weekday: 0, starts: "10:00", ends: "14:00", chair_id: "c1" });
  assert.equal(weekProblem(w), null);
  assert.match(weekProblem(toWeek([{ weekday: 1, from: "10:00", to: "09:00" }]))!, /^Tuesday: the end/);
  assert.match(weekProblem(toWeek([{ weekday: 2, from: "10:00", to: "14:00" }, { weekday: 2, from: "13:00", to: "15:00" }]))!, /overlap/);
  assert.equal(weekSummary(w, [{ id: "c1", name: "Chair 1", active: true }]), "Mon 10 am–2 pm (Chair 1), 5 pm–9 pm");
  assert.equal(weekSummary(toWeek([])), "No hours set");
});
