// Regression guards added because mutation testing (docs/MUTATION-TESTING.md, tools/mutation/run.mjs) showed the
// existing suites did not notice these protections being removed. Each block names the mutation id it answers.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, SCRIPTS, tmp } from "./helpers.mjs";
import { pathToFileURL } from "node:url";
import { SKIP, BROWSER, launch, serve } from "./support/browser.mjs";

const have = spawnSync("php", ["-v"]).status === 0;
const REQUIRED = process.env.SCROLLCRAFT_REQUIRE_PHP === "1";
const PLUGIN = path.join(ROOT, "wordpress", "scroll-craft-wp");

test("php present when required (mutation guards)", () => { if (REQUIRED) assert.ok(have, "php is required here (SCROLLCRAFT_REQUIRE_PHP=1) but not installed"); });

test("library REST authorization and ownership guards hold (permission callback, preset ownership, media checks)", { skip: have ? false : "php CLI not installed" }, () => {
  // Answers mutations lib-rest-*, library-* (PHP, no WordPress: stand-ins in the harness).
  const r = spawnSync("php", [path.join(ROOT, "tests", "mutation-guards", "library-guards.php"), PLUGIN], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /all checks passed/);
});

test("scene validator and importer limits and file-name rules hold (literal limits, not the class constants)", { skip: have ? false : "php CLI not installed" }, () => {
  // Answers mutations scene-link-length, scene-utf8, exchange-max-bytes, exchange-max-depth, exchange-ext-svg,
  // exchange-filename-chars, exchange-dot-file (and tightens the others).
  const r = spawnSync("php", [path.join(ROOT, "tests", "mutation-guards", "scene-guards.php"), PLUGIN], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /all checks passed/);
});

// ---------------------------------------------------------------- Claude plugin scripts (found by mutation testing)

test("safe-download: the declared content-length cap is enforced before the body is read, and redirects are never followed by fetch itself", async () => {
  // Answers mutations safe-download-size-declared and safe-download-manual-redirect.
  const { safeDownload } = await import(pathToFileURL(path.join(SCRIPTS, "lib", "safe-download.mjs")).href);
  const dir = tmp("sc-guards-");
  let seen;
  const liar = async (_u, opts) => { seen = opts; return new Response(new Uint8Array(10).fill(1), { status: 200, headers: { "content-length": "5000" } }); };
  await assert.rejects(safeDownload("https://files.kie.ai/a.png", path.join(dir, "a.png"), { allowedHosts: ["kie.ai"], maxBytes: 100, fetchImpl: liar }), /byte cap/);
  assert.equal(seen.redirect, "manual", "fetch must be told not to follow redirects: every hop is validated by the script");
  assert.ok(seen.signal, "a timeout signal is always passed");
  assert.equal(fs.existsSync(path.join(dir, "a.png")), false, "nothing is written for a refused download");
  assert.deepEqual(fs.readdirSync(dir), [], "no .part file is left behind");
});

test("request guard: a service worker cannot take over requests in the verification browser (it would bypass request interception)", { skip: SKIP || (BROWSER === "chromium" ? false : `service-worker blocking is only asserted on chromium (running ${BROWSER})`) }, async () => {
  // Answers mutation guard-service-workers. Playwright's serviceWorkers:"block" lets register() resolve but stops the
  // worker from controlling the page, so the observable guarantee is that a worker's fetch handler never answers.
  const { newGuardedPage, createRequestPolicy } = await import(pathToFileURL(path.join(SCRIPTS, "lib", "request-guard.mjs")).href);
  const sw = "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(clients.claim())); self.addEventListener('fetch', (e) => { if (new URL(e.request.url).pathname === '/sw-probe') e.respondWith(new Response('from-sw')); });";
  const srv = await serve({ "/index.html": "<!doctype html><title>sw</title>", "/sw.js": sw, "/sw-probe": "from-server" });
  const browser = await launch();
  try {
    const page = await newGuardedPage(browser, {}, createRequestPolicy({ target: srv.url + "/" }), []);
    await page.goto(srv.url + "/");
    const body = await page.evaluate(async () => {
      try { await navigator.serviceWorker.register("/sw.js"); await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* refused: fine */ }
      await new Promise((r) => setTimeout(r, 300));
      return (await fetch("/sw-probe")).text();
    });
    assert.equal(body, "from-server", "a service worker answered a request inside the guarded context");
  } finally { await browser.close(); await srv.close(); }
});
