// End-to-end: serve a minimal page with the real engine, run the real
// verification harness (shoot.mjs) against it in a real browser.
// Skipped when no Chrome/Chromium/Edge is installed or playwright-core is absent.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ROOT, SKILL, SCRIPTS, tmp } from "./helpers.mjs";

const CHROME = [
  process.env.SCROLLCRAFT_CHROME,
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && fs.existsSync(p));
const hasPw = fs.existsSync(path.join(ROOT, "node_modules", "playwright-core"));
const nodeMajor = Number(process.versions.node.split(".")[0]);
const skip = nodeMajor < 20 ? "playwright-core 1.66 requires Node 20+" : !CHROME ? "no Chrome/Chromium/Edge found" : !hasPw ? "playwright-core not installed (run npm ci)" : false;

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>smoke</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><link rel="stylesheet" href="scrollcraft.css">
<style>:root{--sc-canvas:#0A0806;--sc-ink:#F5EBDD;--sc-surface:#16110E}</style></head><body>
<main>
<section data-sc-act="pin" data-sc-span="2">
  <div class="sc-stage"><div class="sc-copy">
    <h1 data-sc-cue="0.05">Smoke test headline</h1>
    <p data-sc-cue="0.1">Body copy that must clear contrast.</p>
  </div></div>
</section>
<section class="sc-section" data-sc-act="flow"><h2 data-sc-in>Second section</h2><p>More text.</p></section>
</main>
<script src="scrollcraft.js"></script><script>ScrollCraft.mount(document.body);</script></body></html>`;

test("harness walks a page built on the real engine", { skip, timeout: 120000 }, async () => {
  const site = tmp("sc-smoke-site-");
  fs.copyFileSync(path.join(SKILL, "engine", "scrollcraft.css"), path.join(site, "scrollcraft.css"));
  fs.copyFileSync(path.join(SKILL, "engine", "scrollcraft.js"), path.join(site, "scrollcraft.js"));
  fs.writeFileSync(path.join(site, "index.html"), PAGE);
  fs.writeFileSync(path.join(site, ".env"), "KIE_AI_API_KEY=should-never-be-served");

  const { createServer } = await import(pathToFileURL(path.join(SCRIPTS, "serve.mjs")).href);
  const server = createServer({ root: site, lan: false });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  try {
    // The dev server really does withhold the secret next to the page.
    const env = await fetch(`http://127.0.0.1:${port}/.env`);
    assert.equal(env.status, 403);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200);

    const out = tmp("sc-smoke-out-");
    // Async spawn: spawnSync would block this process's event loop, and the
    // in-process server above would never answer the browser.
    const r = await new Promise((resolve) => {
      const c = spawn(process.execPath, [path.join(SCRIPTS, "shoot.mjs"), "--url", `http://127.0.0.1:${port}/`, "--out", out, "--per-act", "2"], {
        cwd: ROOT, env: { ...process.env, SCROLLCRAFT_CHROME: CHROME },
      });
      let stdout = "", stderr = "";
      c.stdout.on("data", (d) => (stdout += d)); c.stderr.on("data", (d) => (stderr += d));
      const t = setTimeout(() => c.kill(), 100000);
      c.on("close", (status) => { clearTimeout(t); resolve({ status, stdout, stderr }); });
    });
    assert.ok(fs.existsSync(path.join(out, "report.json")), `no report.json\n${r.stdout}\n${r.stderr}`);
    const rep = JSON.parse(fs.readFileSync(path.join(out, "report.json"), "utf8"));
    assert.deepEqual(rep.consoleErrors, [], "page logged console errors");
    assert.ok(fs.readdirSync(out).some((f) => f.endsWith(".png")), "no screenshots written");
  } finally { await new Promise((r) => server.close(r)); }
});

test("the harness refuses to open a remote page without --allow-remote", { skip, timeout: 60000 }, () => {
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, "shoot.mjs"), "--url", "https://example.com", "--out", tmp("sc-smoke-rm-")], {
    cwd: ROOT, encoding: "utf8", timeout: 50000,
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--allow-remote/);
});
