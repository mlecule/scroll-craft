// Shared pieces of the performance harness: engine loading, synthetic page generation (REAL PHP
// renderer + REAL plugin assets + synthetic media), environment description and statistics.
// Nothing here measures anything; bench.mjs does. Chromium only (needs CDP).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { ROOT } from "../helpers.mjs";

export const PLUGIN = path.join(ROOT, "wordpress", "scroll-craft-wp");
export const MEDIA = path.join(ROOT, "tests", "fixtures", "media");
export const CURRENT_ENGINE_DIR = path.join(PLUGIN, "assets", "engine");
export const BASELINE_ENGINE_DIR = path.join(ROOT, "tests", "fixtures", "engine-0.3.1");
export const PERF_DIR = path.join(ROOT, "docs", "perf");

// ------------------------------------------------------------------------------------ profiles
/** Two fixed profiles. `mobile` follows Lighthouse's mobile defaults (slow 4G, 4x CPU slowdown). */
export const PROFILES = {
  desktop: {
    label: "desktop", context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    cpuThrottle: 1, network: null,
    description: "1440x900, DPR 1, no CPU or network throttling",
  },
  mobile: {
    label: "mid-range mobile", context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
    cpuThrottle: 4, network: { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8) },
    description: "390x844 mobile emulation with touch, CPU 4x slowdown (CDP Emulation.setCPUThrottlingRate), 150 ms RTT, 1.6 Mbps down / 750 kbps up (Lighthouse 'slow 4G')",
  },
};

// ------------------------------------------------------------------------------------ engine
/** Resolve an engine directory to its JS and CSS. Prefers the scoped stylesheet (the WordPress edition). */
export function loadEngine(dir) {
  const abs = path.resolve(dir);
  const jsPath = path.join(abs, "scrollcraft.js");
  const cssPath = ["scrollcraft.scoped.css", "scrollcraft.css"].map((n) => path.join(abs, n)).find((p) => fs.existsSync(p));
  if (!fs.existsSync(jsPath) || !cssPath) throw new Error(`engine dir ${abs} needs scrollcraft.js and scrollcraft.scoped.css or scrollcraft.css`);
  const js = fs.readFileSync(jsPath), css = fs.readFileSync(cssPath);
  const sha = (b) => crypto.createHash("sha256").update(b).digest("hex").slice(0, 12);
  const gz = (b) => zlib.gzipSync(b, { level: 9 }).length;
  return {
    dir: path.relative(ROOT, abs).replace(/\\/g, "/") || ".", js, css, cssName: path.basename(cssPath),
    sha256: { js: sha(js), css: sha(css) },
    bytes: { jsRaw: js.length, cssRaw: css.length, jsGzip: gz(js), cssGzip: gz(css), jsBrotli: zlib.brotliCompressSync(js).length, cssBrotli: zlib.brotliCompressSync(css).length },
  };
}

function git(args) {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "";
}
export function gitInfo(enginePaths = []) {
  return { commit: git(["rev-parse", "--short", "HEAD"]) || "unknown", branch: git(["rev-parse", "--abbrev-ref", "HEAD"]) || "unknown",
    dirty: git(["status", "--porcelain", "--", ...enginePaths, "packages/engine", "wordpress/scroll-craft-wp/assets"]).length > 0 };
}

export function pluginVersion() {
  const m = fs.readFileSync(path.join(PLUGIN, "scroll-craft-wp.php"), "utf8").match(/^\s*\*\s*Version:\s*(\S+)/m);
  return m ? m[1] : "unknown";
}

const plug = (p) => fs.readFileSync(path.join(PLUGIN, p));
/** Plugin assets that ship alongside the engine (not part of the engine under test). */
export function pluginAssets() {
  const css = plug("assets/scroll-craft-wp.css"), js = plug("assets/frontend.js");
  return { css, js, gzip: { css: zlib.gzipSync(css, { level: 9 }).length, js: zlib.gzipSync(js, { level: 9 }).length } };
}

// ------------------------------------------------------------------------------------ scenes
const lorem = (n) => `Synthetic body copy number ${n}: scrolling should feel effortless while the page stays light.`;
export const SCENES = {
  /** A typical section: heading (kinetic), body, button, image background. */
  basic: { version: 1, title: "Perf basic", span: 3, background: { type: "image", image: 1, overlay: 0.4 }, layers: [
    { type: "heading", text: "Scroll with intent", effect: "kinetic" }, { type: "text", text: lorem(1) }, { type: "button", text: "Continue", url: "#end" }] },
  /** Hero: video background with a poster, at the very top of the page. */
  hero: { version: 1, title: "Perf hero", span: 3, background: { type: "video", video: 3, poster: 2, overlay: 0.4 }, layers: [
    { type: "heading", text: "A hero that scrubs", effect: "kinetic" }, { type: "text", text: lorem(2) }, { type: "button", text: "Continue", url: "#end" }] },
  /** Layer ceiling (the plugin allows 12): headings, text, buttons, all three effects. */
  large: { version: 1, title: "Perf large", span: 6, background: { type: "image", image: 1, overlay: 0.45 }, layers: Array.from({ length: 12 }, (_, i) =>
    i % 6 === 0 ? { type: "heading", text: `Chapter ${i / 6 + 1} heading`, effect: i % 12 === 0 ? "kinetic" : "rise", level: 2 }
      : i % 6 === 5 ? { type: "button", text: `Action ${i}`, url: "#end", effect: "rise" }
      : { type: "text", text: lorem(i), effect: i % 2 ? "reveal" : "rise" }) },
};

/**
 * Cases. Every page is as tall as the scroll path (min-height), so a case with 1 instance
 * and a case with 50 are scrolled over the same distance and per-frame costs are comparable.
 *   count        instances of `scene` (the renderer prepends a 40vh spacer to each one)
 *   groups       list of { scene, count } instead, concatenated
 *   topFiller    viewport heights of plain content before the sections
 *   engine:false no engine at all (the control that measures the harness itself)
 *   reducedMotion  emulate prefers-reduced-motion: reduce
 *   leak         also run the mount/destroy leak cycles
 */
export const CASES = {
  control: { about: "same page, no engine and no sections: the harness's own cost", engine: false, groups: [] },
  n1: { about: "1 instance", groups: [{ scene: "basic", count: 1 }] },
  n5: { about: "5 instances (leak cycles run here)", groups: [{ scene: "basic", count: 5 }], leak: true },
  n20: { about: "20 instances", groups: [{ scene: "basic", count: 20 }] },
  n50: { about: "50 instances", groups: [{ scene: "basic", count: 50 }] },
  large: { about: "4 pinned sections of 12 layers each (span 6)", groups: [{ scene: "large", count: 4 }] },
  hero: { about: "hero: video section at the very top (LCP/FCP, poster-first)", groups: [{ scene: "hero", count: 1, noSpacer: true }], media: true },
  media: { about: "video section 3 viewports below the fold (media loading)", groups: [{ scene: "hero", count: 1 }], topFiller: 3, media: true },
  "media-rm": { about: "same page under prefers-reduced-motion: reduce", groups: [{ scene: "hero", count: 1 }], topFiller: 3, media: true, reducedMotion: "reduce" },
};
export const DEFAULT_CASES = Object.keys(CASES);

const renderCache = new Map();
/** Render scenes with the REAL PHP renderer (tests/php/render-fixture.php), cached per scene and count. */
export function render(sceneName, count, { noSpacer = false } = {}) {
  const key = `${sceneName}:${count}:${noSpacer}`;
  if (renderCache.has(key)) return renderCache.get(key);
  const php = process.env.PHP_BIN || "php";
  const r = spawnSync(php, [path.join(PLUGIN, "tests", "php", "render-fixture.php"), String(count)], { input: JSON.stringify(SCENES[sceneName]), encoding: "utf8", maxBuffer: 64 << 20 });
  if (r.error || r.status !== 0) throw new Error(`PHP renderer failed (${php}): ${r.error?.message || r.stderr}`);
  let html = r.stdout;
  if (noSpacer) html = html.replace(/<div class="entry-spacer"[^>]*><\/div>/, "");
  renderCache.set(key, html);
  return html;
}

export const phpAvailable = () => spawnSync(process.env.PHP_BIN || "php", ["-v"]).status === 0;

/** The complete page for a case, in the shape the plugin produces (stylesheets in head, deferred scripts at the end). */
export function buildPage(caseName, { scrollVh }) {
  const c = CASES[caseName];
  const body = (c.topFiller ? `<div style="height:${c.topFiller * 100}vh" aria-hidden="true"></div>` : "")
    + c.groups.map((g) => render(g.scene, g.count, { noSpacer: g.noSpacer })).join("");
  const assets = c.engine === false ? "" : '<link rel="stylesheet" href="/scrollcraft.css">';
  const cfg = `<script>window.ScrollCraftWP=${JSON.stringify({ diagnostics: false, i18n: { stickyBlocked: "Pinned section blocked by %s", dismiss: "Dismiss" } })}</script>`;
  const scripts = c.engine === false ? "" : '<script src="/scrollcraft.js" defer></script><script src="/frontend.js" defer></script>';
  const intro = c.groups[0]?.noSpacer ? "" : "<h1>Scroll Craft performance fixture</h1><p>Synthetic page. The scroll path below is the same length in every case.</p>";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="Synthetic Scroll Craft performance fixture page."><link rel="icon" href="data:,"><title>Scroll Craft perf: ${caseName}</title>
${assets}${c.engine === false ? "" : '<link rel="stylesheet" href="/scroll-craft-wp.css">'}
<style>html{scroll-behavior:auto}body{margin:0;background:#fff;color:#222;font:16px/1.5 system-ui,sans-serif}main{min-height:${(scrollVh + 1) * 100}vh}h1,p{margin:0;padding:1rem 1.5rem}</style></head>
<body><main>${intro}${body}<span id="end"></span></main><footer><p>Footer</p></footer>${cfg}${scripts}</body></html>`;
}

/** Files the static server holds for a case and an engine. */
export function siteFiles(caseName, engine, opts) {
  const pa = pluginAssets();
  return {
    "/index.html": buildPage(caseName, opts), "/scrollcraft.js": engine.js, "/scrollcraft.css": engine.css,
    "/scroll-craft-wp.css": pa.css, "/frontend.js": pa.js,
    "/media/poster.jpg": fs.readFileSync(path.join(MEDIA, "poster.jpg")), "/media/background.jpg": fs.readFileSync(path.join(MEDIA, "background.jpg")),
    "/media/scrub-fixture.mp4": fs.readFileSync(path.join(MEDIA, "scrub-fixture.mp4")),
  };
}

// ------------------------------------------------------------------------------------ stats
export function median(a) {
  const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function percentile(a, p) {
  const s = [...a].sort((x, y) => x - y);
  if (!s.length) return null;
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}
export function summarize(values) {
  const v = values.filter((x) => Number.isFinite(x));
  if (!v.length) return { median: null, min: null, max: null, spreadPct: null, runs: values };
  const med = median(v), min = Math.min(...v), max = Math.max(...v);
  return { median: round(med), min: round(min), max: round(max), spreadPct: med ? round(((max - min) / Math.abs(med)) * 100, 1) : (max === min ? 0 : null), runs: values.map((x) => (Number.isFinite(x) ? round(x) : x)) };
}
export const round = (x, d = 4) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : x);

export function envInfo(browserVersion) {
  const cpus = os.cpus();
  return {
    os: `${os.type()} ${os.release()} (${os.platform()} ${os.arch()})`, cpu: cpus[0]?.model?.trim(), cpuThreads: cpus.length,
    memoryGB: Math.round(os.totalmem() / 2 ** 30), node: process.version, browser: browserVersion, php: spawnSync(process.env.PHP_BIN || "php", ["-v"], { encoding: "utf8" }).stdout?.split("\n")[0] || "n/a",
    loadAvg1: round(os.loadavg()[0], 2), note: "Headless browser on a shared workstation; no CPU pinning. Re-run on an otherwise idle machine for the cleanest numbers.",
  };
}
