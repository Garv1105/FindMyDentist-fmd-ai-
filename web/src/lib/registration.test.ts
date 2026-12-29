import assert from "node:assert/strict";
import test from "node:test";
import { nextRegStep, regMark, type RegState } from "./registration.ts";

const at = (owner: RegState["owner"], clinic: Partial<NonNullable<RegState["clinic"]>> | null): RegState => ({ owner, clinic: clinic && { profileReady: false, proofsReady: false, sent: false, ...clinic } });

test("a dentist starts with their own check, then never waits for it", () => {
  assert.equal(nextRegStep("owner", at("unverified", null)), "you");
  assert.equal(nextRegStep("owner", at("pending", null)), "clinic");
  assert.equal(nextRegStep("owner", at("pending", { profileReady: true })), "proofs");
  assert.equal(nextRegStep("owner", at("pending", { profileReady: true, proofsReady: true })), "send");
  assert.equal(nextRegStep("owner", at("rejected", { profileReady: true })), "you");
});

test("a manager starts with the clinic, then brings in the dentist", () => {
  assert.equal(nextRegStep("manager", at("none", null)), "clinic");
  assert.equal(nextRegStep("manager", at("none", { profileReady: true })), "dentist");
  assert.equal(nextRegStep("manager", at("verified", { profileReady: true, proofsReady: true, sent: true })), "send");
});

test("sent means it's with FMD, not finished", () => {
  assert.equal(regMark("send", at("pending", { sent: true })), "waiting");
  assert.equal(regMark("you", at("pending", null)), "waiting");
});
