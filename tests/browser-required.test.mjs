// In CI (SCROLLCRAFT_REQUIRE_BROWSER=1) the browser tests must actually run.
// This test is the loud failure: without it a missing browser would only show
// up as a pile of skips that a green check mark hides.
import test from "node:test";
import assert from "node:assert/strict";
import { REQUIRED, SKIP_REASON, EXECUTABLE, BROWSER } from "./support/browser.mjs";

test("browser prerequisites are present wherever browser tests are required", (t) => {
  if (!REQUIRED) return t.skip("SCROLLCRAFT_REQUIRE_BROWSER is not set (local run or the Node 18 exception)");
  assert.equal(SKIP_REASON, false, `browser tests cannot run: ${SKIP_REASON}`);
  assert.ok(EXECUTABLE, `no ${BROWSER} executable found`);
});
