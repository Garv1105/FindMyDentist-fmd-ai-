import assert from "node:assert/strict";
import { test } from "node:test";
import { lineGstPaise } from "./billing.ts";

test("lineGstPaise: discount first, then GST rounded half up to the paisa", () => {
  assert.equal(lineGstPaise(1000, 1, 0, 18), 18000);
  assert.equal(lineGstPaise(1000, 2, 500, 18), 27000);
  assert.equal(lineGstPaise(333, 1, 0, 5), 1665);
  assert.equal(lineGstPaise(1500, 1, 0, 0), 0);
});
