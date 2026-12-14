#!/usr/bin/env node
// Run Lighthouse CI against the generated Scroll Craft fixture pages (real PHP renderer, synthetic media).
// Pages are written to a temp dir and served by lhci's own static server; Chrome/Edge comes from CHROME_PATH.
//
//   node tools/perf-lhci.mjs [--profile mobile|desktop|both] [--runs 3] [--label name] [--engine dir | --engine-baseline]
//                            [--pages hero,n5,large] [--keep-reports] [--lhci-dir <dir containing node_modules/@lhci/cli>] [--warn-only]
//
// @lhci/cli is pinned in tools/perf-lhci/package.json (own lockfile, needs Node >= 22.19): npm ci --prefix tools/perf-lhci.
// Override the location with --lhci-dir or PERF_LHCI_DIR. Results: docs/perf/lhci/<label>/<profile>/ and docs/perf/lhci-<label>.json.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { ROOT } from "../tests/helpers.mjs";
import { loadEngine, siteFiles, CURRENT_ENGINE_DIR, BASELINE_ENGINE_DIR, PERF_DIR, phpAvailable } from "../tests/perf/lib.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
if (opt("help")) { console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1, 9).join("\n").replace(/^\/\/ ?/gm, "")); process.exit(0); }

const chrome = [process.env.CHROME_PATH, process.env.SCROLLCRAFT_CHROME, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
if (!chrome) { console.error("no Chrome/Chromium/Edge found: set CHROME_PATH"); process.exit(2); }
if (!phpAvailable()) { console.error("php CLI not found (needed to render the fixture pages): set PHP_BIN or put php on PATH"); process.exit(2); }

const own = path.join(ROOT, "tools", "perf-lhci");
const lhciDir = path.resolve(String(opt("lhci-dir", process.env.PERF_LHCI_DIR || (fs.existsSync(path.join(own, "node_modules")) ? own : ROOT))));
let cli;
try { cli = createRequire(path.join(lhciDir, "x.js")).resolve("@lhci/cli/src/cli.js"); }
catch { console.error(`@lhci/cli not found from ${lhciDir}. Install it with: npm ci --prefix tools/perf-lhci (or pass --lhci-dir).`); process.exit(2); }

const label = String(opt("label", "adhoc"));
const profiles = opt("profile", "both") === "both" ? ["mobile", "desktop"] : String(opt("profile")).split(",");
const engine = loadEngine(opt("engine-baseline") ? BASELINE_ENGINE_DIR : opt("engine") ? String(opt("engine")) : CURRENT_ENGINE_DIR);
const pages = String(opt("pages", "hero,n5,large")).split(",");

const site = fs.mkdtempSync(path.join(os.tmpdir(), "sc-lhci-site-"));
const files = siteFiles(pages[0], engine, { scrollVh: 8 });
for (const [name, body] of Object.entries(files)) if (name !== "/index.html") { fs.mkdirSync(path.dirname(path.join(site, name)), { recursive: true }); fs.writeFileSync(path.join(site, name), body); }
for (const p of pages) fs.writeFileSync(path.join(site, `${p}.html`), siteFiles(p, engine, { scrollVh: 8 })["/index.html"]);

const work = fs.mkdtempSync(path.join(os.tmpdir(), "sc-lhci-work-")); // lhci writes .lighthouseci into its cwd
const out = {}; let failed = false;
for (const profile of profiles) {
  // Raw reports are large (about 0.8 MB each): kept in a temp dir unless --keep-reports is given.
  const outputDir = opt("keep-reports") ? path.join(PERF_DIR, "lhci", label, profile) : path.join(site, "..", `sc-lhci-reports-${label}-${profile}`);
  fs.rmSync(outputDir, { recursive: true, force: true }); fs.mkdirSync(outputDir, { recursive: true });
  const r = spawnSync(process.execPath, [cli, "autorun", `--config=${path.join(ROOT, "lighthouserc.cjs")}`, `--collect.staticDistDir=${site}`, "--upload.target=filesystem", `--upload.outputDir=${outputDir}`],
    { cwd: work, stdio: "inherit", env: { ...process.env, CHROME_PATH: chrome, LHCI_PROFILE: profile, LHCI_OUTPUT_DIR: outputDir, LHCI_RUNS: String(opt("runs", process.env.LHCI_RUNS || 3)) } });
  if (r.status !== 0) failed = true;
  // summarise the median run of every page from the saved reports
  const manifestPath = path.join(outputDir, "manifest.json");
  out[profile] = { exitCode: r.status, pages: {} };
  if (fs.existsSync(manifestPath)) {
    for (const m of JSON.parse(fs.readFileSync(manifestPath, "utf8")).filter((x) => x.isRepresentativeRun)) {
      const lhr = JSON.parse(fs.readFileSync(m.jsonPath.startsWith(outputDir) || path.isAbsolute(m.jsonPath) ? m.jsonPath : path.join(outputDir, m.jsonPath), "utf8"));
      const a = lhr.audits, c = lhr.categories;
      out[profile].pages[new URL(lhr.finalUrl).pathname.replace(/^\//, "")] = {
        performance: c.performance.score, accessibility: c.accessibility.score, bestPractices: c["best-practices"].score, seo: c.seo.score,
        fcpMs: Math.round(a["first-contentful-paint"].numericValue), lcpMs: Math.round(a["largest-contentful-paint"].numericValue), tbtMs: Math.round(a["total-blocking-time"].numericValue),
        cls: +a["cumulative-layout-shift"].numericValue.toFixed(4), speedIndexMs: Math.round(a["speed-index"].numericValue), transferKB: Math.round((a["total-byte-weight"].numericValue || 0) / 1024),
        lighthouse: lhr.lighthouseVersion, userAgent: lhr.environment?.hostUserAgent,
      };
    }
  }
}
fs.rmSync(site, { recursive: true, force: true }); fs.rmSync(work, { recursive: true, force: true });
if (!opt("keep-reports")) for (const profile of profiles) fs.rmSync(path.join(os.tmpdir(), `sc-lhci-reports-${label}-${profile}`), { recursive: true, force: true });
fs.writeFileSync(path.join(PERF_DIR, `lhci-${label}.json`), JSON.stringify({ label, createdAt: new Date().toISOString(), engine: { dir: engine.dir, sha256: engine.sha256 }, runs: Number(opt("runs", 3)), profiles: out }, null, 2) + "\n");
console.log("\n| profile | page | perf | a11y | best-pr | seo | FCP ms | LCP ms | TBT ms | CLS | SI ms |\n|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const [pn, p] of Object.entries(out)) for (const [pg, v] of Object.entries(p.pages)) console.log(`| ${pn} | ${pg} | ${v.performance} | ${v.accessibility} | ${v.bestPractices} | ${v.seo} | ${v.fcpMs} | ${v.lcpMs} | ${v.tbtMs} | ${v.cls} | ${v.speedIndexMs} |`);
process.exit(failed && !opt("warn-only") ? 1 : 0);
