#!/usr/bin/env node
// Scroll Craft performance benchmark (Chromium only; needs CDP).
//
//   node tests/perf/bench.mjs --label baseline-0.3.0                 # current generated engine, both profiles
//   node tests/perf/bench.mjs --label upstream-0.3.1 --engine-baseline
//   node tests/perf/bench.mjs --label x --engine path/to/dir --profiles desktop --cases n1,n5 --runs 3
//
// Writes docs/perf/<label>.json and docs/perf/<label>.md. See docs/PERFORMANCE.md.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, serve, DEVICES } from "../support/browser.mjs"; // DEVICES kept for parity with other suites
import {
  CASES, DEFAULT_CASES, PROFILES, CURRENT_ENGINE_DIR, BASELINE_ENGINE_DIR, PERF_DIR,
  loadEngine, gitInfo, pluginVersion, pluginAssets, siteFiles, summarize, percentile, median, round, envInfo, phpAvailable,
} from "./lib.mjs";

void DEVICES;
const NOMINAL_FRAME_MS = 1000 / 60;
/**
 * Playwright's own injected script registers one listener of each of these types on window (hit-target and
 * navigation detection). They are not the page's; one of each is subtracted so that "window+document listeners"
 * counts what the page and the engine registered.
 */
const PLAYWRIGHT_LISTENERS = new Set(["__playwright_global_listeners_check__", "mousemove", "pointerup", "touchcancel", "mousedown", "mouseup", "auxclick", "dblclick", "contextmenu"]);
export function ownWindowListeners(live) {
  return Object.entries(live).filter(([k]) => /^(window|document)\./.test(k))
    .reduce((a, [k, v]) => a + Math.max(0, v - (k.startsWith("window.") && PLAYWRIGHT_LISTENERS.has(k.slice(7)) ? 1 : 0)), 0);
}

// ------------------------------------------------------------------------------------ in-page instrumentation
/** Installed before any page script. Counts what the engine registers, without changing behaviour. */
function instrument(opts) {
  const P = (window.__perf = { rafCalls: 0, fcp: null, lcp: null, ls: [], lt: [], live: {}, added: {}, ioCreated: 0, roCreated: 0, ioObserve: 0, flushers: [] });
  P.raf = window.requestAnimationFrame.bind(window); // unwrapped: used by the harness's own driver
  const origRaf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (cb) { return origRaf.call(window, function (ts) { P.rafCalls++; return cb(ts); }); };

  const reg = new WeakMap();
  const label = (t) => (t === window ? "window" : t === document ? "document" : t instanceof Element ? "element" : "other");
  const cap = (o) => (typeof o === "boolean" ? o : !!(o && o.capture));
  const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    if (fn) {
      let l = reg.get(this); if (!l) { l = []; reg.set(this, l); }
      const c = cap(opts);
      if (!l.some((e) => e.t === type && e.f === fn && e.c === c)) {
        l.push({ t: type, f: fn, c });
        const k = label(this) + "." + type;
        P.live[k] = (P.live[k] || 0) + 1; P.added[k] = (P.added[k] || 0) + 1;
      }
    }
    return add.apply(this, arguments);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    const l = reg.get(this);
    if (l && fn) {
      const c = cap(opts), i = l.findIndex((e) => e.t === type && e.f === fn && e.c === c);
      if (i >= 0) { l.splice(i, 1); const k = label(this) + "." + type; P.live[k] = (P.live[k] || 1) - 1; }
    }
    return rem.apply(this, arguments);
  };
  // The scroll position at the moment a clip is REQUESTED. Resource Timing only lists a fetch once it has finished,
  // which on the throttled profile is a second or more late, so it cannot be used for this.
  P.mediaReq = [];
  if (opts && opts.media) {
  const isClip = (u) => /\.(mp4|webm|m4v|mov)(\?|#|$)/i.test(String(u && u.url ? u.url : u));
  const noteClip = (u) => { if (isClip(u)) P.mediaReq.push({ y: window.scrollY, t: performance.now() }); };
  const origFetch = window.fetch; window.fetch = function (u) { noteClip(u); return origFetch.apply(this, arguments); };
  const xo = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u) { noteClip(u); return xo.apply(this, arguments); };
  for (const Ctor of [HTMLMediaElement, HTMLSourceElement]) {
    const d = Object.getOwnPropertyDescriptor(Ctor.prototype, "src");
    if (d && d.set) Object.defineProperty(Ctor.prototype, "src", { ...d, set(v) { noteClip(v); return d.set.call(this, v); } });
  }
  const sa = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { if (n === "src" && /^(video|source)$/i.test(this.tagName)) noteClip(v); return sa.apply(this, arguments); };
  }
  for (const [name, key] of [["IntersectionObserver", "ioCreated"], ["ResizeObserver", "roCreated"]]) {
    const Orig = window[name];
    if (!Orig) continue;
    window[name] = function (...a) { P[key]++; const o = new Orig(...a); if (name === "IntersectionObserver") { const ob = o.observe.bind(o); o.observe = (t) => { P.ioObserve++; return ob(t); }; } return o; };
    window[name].prototype = Orig.prototype;
  }
  const watch = (type, fn) => {
    try { const o = new PerformanceObserver((l) => fn(l.getEntries())); o.observe({ type, buffered: true }); P.flushers.push(() => fn(o.takeRecords())); } catch (e) { /* unsupported */ }
  };
  watch("layout-shift", (es) => es.forEach((e) => { if (!e.hadRecentInput) P.ls.push([e.startTime, e.value]); }));
  watch("longtask", (es) => es.forEach((e) => P.lt.push([e.startTime, e.duration])));
  watch("paint", (es) => es.forEach((e) => { if (e.name === "first-contentful-paint") P.fcp = e.startTime; }));
  watch("largest-contentful-paint", (es) => es.forEach((e) => { P.lcp = e.startTime; }));
}

/** The scripted scroll: a fixed number of pixels per animation frame, from the top to targetY. */
function scrollDriver({ pxPerFrame, targetY, watchVideo }) {
  return new Promise((resolve) => {
    const raf = window.__perf.raf, intervals = [];
    let last = null, y = 0, videoSeenAtY = null;
    const t0 = performance.now();
    (function frame(ts) {
      if (last !== null) intervals.push(ts - last);
      last = ts;
      y = Math.min(y + pxPerFrame, targetY);
      window.scrollTo({ top: y, behavior: "instant" });
      if (watchVideo && videoSeenAtY === null && window.__perf.mediaReq.length) videoSeenAtY = window.__perf.mediaReq[0].y;
      if (y >= targetY) { raf(() => resolve({ intervals, videoSeenAtY, t0, t1: performance.now(), endY: y })); return; }
      raf(frame);
    })(performance.now());
  });
}

const readState = () => {
  const P = window.__perf; P.flushers.forEach((f) => f());
  const SC = window.ScrollCraft;
  return { fcp: P.fcp, lcp: P.lcp, ls: P.ls, lt: P.lt, live: { ...P.live }, added: { ...P.added }, rafCalls: P.rafCalls, ioCreated: P.ioCreated, roCreated: P.roCreated, ioObserve: P.ioObserve,
    instances: SC && SC.instances ? SC.instances.length : null, hasEngine: !!SC, now: performance.now(), scrollY: window.scrollY, maxScroll: document.documentElement.scrollHeight - innerHeight,
    ready: document.querySelectorAll(".sc-ready").length, roots: document.querySelectorAll(".sc-root").length,
    mp4: performance.getEntriesByType("resource").filter((r) => /\.mp4/.test(r.name)).length, nodes: document.getElementsByTagName("*").length };
};

// ------------------------------------------------------------------------------------ one run
const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
const inWin = (arr, a, b) => arr.filter((e) => e[0] >= a && e[0] <= b);

async function metricsOf(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}
const delta = (a, b, k) => b[k] - a[k];

async function onceRun(browser, caseName, profileName, engine, opts) {
  const c = CASES[caseName], profile = PROFILES[profileName];
  const files = siteFiles(caseName, engine, { scrollVh: opts.scrollVh });
  const srv = await serve(files);
  const context = await browser.newContext({ ...profile.context, reducedMotion: c.reducedMotion || "no-preference", serviceWorkers: "block" });
  const page = await context.newPage();
  const errors = [], requests = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on("request", (r) => requests.push({ path: new URL(r.url()).pathname, t: Date.now() }));
  await page.addInitScript(instrument, { media: !!c.media });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable", { timeDomain: "timeTicks" });
  await cdp.send("Network.enable");
  const wire = { bytes: 0, byUrl: {} }, urls = new Map();
  cdp.on("Network.responseReceived", (e) => urls.set(e.requestId, new URL(e.response.url).pathname));
  cdp.on("Network.loadingFinished", (e) => { const u = urls.get(e.requestId); wire.bytes += e.encodedDataLength; if (u) wire.byUrl[u] = (wire.byUrl[u] || 0) + e.encodedDataLength; });
  if (profile.cpuThrottle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuThrottle });
  if (profile.network) await cdp.send("Network.emulateNetworkConditions", profile.network);

  const m = { info: {} }; // metrics: id -> number
  try {
    await page.goto(srv.url + "/", { waitUntil: "load" });
    await page.waitForTimeout(opts.settleMs);
    const L = await page.evaluate(readState);
    const mLoad = await metricsOf(cdp);
    const vh = profile.context.viewport.height;
    Object.assign(m, {
      "load.fcpMs": L.fcp, "load.lcpMs": L.lcp,
      "load.cls": sum(L.ls, (e) => e[1]),
      "load.scriptMs": mLoad.ScriptDuration * 1000, "load.taskMs": mLoad.TaskDuration * 1000,
      "load.longTasks": L.lt.length, "load.tbtMs": sum(L.lt, (e) => Math.max(0, e[1] - 50)),
      "load.transferKB": wire.bytes / 1024,
      "load.heapMB": mLoad.JSHeapUsedSize / 2 ** 20, "load.nodes": mLoad.Nodes,
      "instances.atLoad": L.instances, "instances.roots": L.roots, "instances.ready": L.ready,
      "listeners.windowScroll": L.live["window.scroll"] || 0, "listeners.windowResize": L.live["window.resize"] || 0,
      "listeners.documentScroll": L.live["document.scroll"] || 0, "listeners.windowPointermove": (L.live["window.pointermove"] || 0) + (L.live["document.pointermove"] || 0),
      "listeners.windowTotal": ownWindowListeners(L.live),
      "listeners.cdpJSEventListeners": mLoad.JSEventListeners,
      "observers.intersection": L.ioCreated, "observers.resize": L.roCreated,
      "errors.count": errors.length,
    });
    const inst = Math.max(1, L.instances || L.roots || 1);
    m["listeners.windowScrollPerInstance"] = m["listeners.windowScroll"] / (L.roots ? L.roots : inst);
    m["listeners.windowResizePerInstance"] = m["listeners.windowResize"] / (L.roots ? L.roots : inst);
    m.info.liveListeners = L.live; m.info.errors = errors.slice(0, 3); m.info.hasEngine = L.hasEngine;
    const reqAtLoad = requests.map((r) => r.path);
    m["media.videoAtLoad"] = reqAtLoad.some((p) => /\.mp4$/.test(p)) ? 1 : 0;
    m["media.posterAtLoad"] = reqAtLoad.some((p) => /poster\.jpg$/.test(p)) ? 1 : 0;

    // ---- idle at the top of the page: the user has stopped, nothing is scrolling
    const idle = async (name) => {
      const before = await page.evaluate(readState), a = await metricsOf(cdp);
      await page.waitForTimeout(opts.idleMs);
      const after = await page.evaluate(readState), b = await metricsOf(cdp);
      const wall = delta(a, b, "Timestamp");
      m[`${name}.rafPerSec`] = (after.rafCalls - before.rafCalls) / wall;
      m[`${name}.scriptMsPerSec`] = (delta(a, b, "ScriptDuration") * 1000) / wall;
      m[`${name}.busyPct`] = (delta(a, b, "TaskDuration") / wall) * 100;
      m[`${name}.longTasks`] = inWin(after.lt, before.now, after.now).length;
    };
    await idle("idle");

    // ---- scripted scroll
    const maxScroll = (await page.evaluate(readState)).maxScroll;
    const targetY = Math.min(maxScroll, Math.round(opts.scrollVh * vh));
    const s0 = await page.evaluate(readState), a = await metricsOf(cdp);
    const sc = await page.evaluate(scrollDriver, { pxPerFrame: opts.pxPerFrame, targetY, watchVideo: !!c.media });
    const b = await metricsOf(cdp);
    await page.waitForTimeout(250);
    const s1 = await page.evaluate(readState);
    const wall = delta(a, b, "Timestamp"), frames = sc.intervals.length;
    const missed = sum(sc.intervals, (i) => Math.max(0, Math.round(i / NOMINAL_FRAME_MS) - 1));
    Object.assign(m, {
      "scroll.frames": frames, "scroll.distancePx": sc.endY,
      "scroll.scriptMsPerFrame": (delta(a, b, "ScriptDuration") * 1000) / frames,
      "scroll.taskMsPerFrame": (delta(a, b, "TaskDuration") * 1000) / frames,
      "scroll.layoutMsPerFrame": (delta(a, b, "LayoutDuration") * 1000) / frames,
      "scroll.styleMsPerFrame": (delta(a, b, "RecalcStyleDuration") * 1000) / frames,
      "scroll.busyPct": (delta(a, b, "TaskDuration") / wall) * 100,
      "scroll.longTasks": inWin(s1.lt, s0.now, s1.now).length,
      "scroll.longTaskMaxMs": Math.max(0, ...inWin(s1.lt, s0.now, s1.now).map((e) => e[1])),
      "scroll.frameP50Ms": percentile(sc.intervals, 50), "scroll.frameP95Ms": percentile(sc.intervals, 95), "scroll.frameP99Ms": percentile(sc.intervals, 99),
      "scroll.droppedPct": (missed / (frames + missed)) * 100,
      "scroll.cls": sum(inWin(s1.ls, s0.now, s1.now), (e) => e[1]),
      "scroll.rafPerFrame": (s1.rafCalls - s0.rafCalls) / frames,
      "scroll.rafPerSec": (s1.rafCalls - s0.rafCalls) / ((s1.now - s0.now) / 1000),
    });
    m["total.cls"] = sum(s1.ls, (e) => e[1]);
    m["instances.afterScroll"] = s1.instances;
    if (c.media) {
      const sectionTop = await page.evaluate(() => { const r = document.querySelector(".sc-root"); return r ? r.getBoundingClientRect().top + window.scrollY : null; });
      m["media.videoRequests"] = s1.mp4;
      m["media.videoAfterScroll"] = s1.mp4 > 0 ? 1 : 0;
      const first = requests.findIndex((r) => /\.mp4$/.test(r.path)), poster = requests.findIndex((r) => /poster\.jpg$/.test(r.path));
      m["media.posterBeforeVideo"] = first < 0 ? null : (poster >= 0 && poster < first ? 1 : 0);
      m["media.videoFirstRequestVh"] = m["media.videoAtLoad"] || sc.videoSeenAtY === null || sectionTop === null ? null : (sectionTop - (sc.videoSeenAtY + vh)) / vh;
      m["media.videoBytesKB"] = (wire.byUrl["/media/scrub-fixture.mp4"] || 0) / 1024;
      m.info.sectionTopVh = sectionTop === null ? null : round(sectionTop / vh, 2);
    }

    // ---- idle again, wherever the scroll ended (instances are in or near view)
    await idle("idleAfterScroll");

    // ---- leak check: destroy and re-mount every instance, many times
    if (c.leak && s1.hasEngine) {
      const gc = async () => { for (let i = 0; i < 3; i++) await cdp.send("HeapProfiler.collectGarbage"); };
      const cycle = (n) => page.evaluate(async (n) => {
        for (let i = 0; i < n; i++) {
          window.ScrollCraft.instances.slice().forEach((x) => x.destroy());
          document.querySelectorAll(".sc-root").forEach((r) => window.ScrollCraft.mount(r));
          await new Promise((r) => window.__perf.raf(() => window.__perf.raf(r)));
        }
      }, n);
      await cdp.send("HeapProfiler.enable");
      await cycle(opts.leakWarmup); await gc();
      const h0 = await metricsOf(cdp), live0 = (await page.evaluate(readState));
      await cycle(opts.leakCycles); await gc();
      const h1 = await metricsOf(cdp), live1 = (await page.evaluate(readState));
      Object.assign(m, {
        "leak.cycles": opts.leakCycles,
        "leak.heapGrowthKBPerCycle": (h1.JSHeapUsedSize - h0.JSHeapUsedSize) / 1024 / opts.leakCycles,
        "leak.heapGrowthKB": (h1.JSHeapUsedSize - h0.JSHeapUsedSize) / 1024,
        "leak.listenersDelta": h1.JSEventListeners - h0.JSEventListeners,
        "leak.nodesDelta": h1.Nodes - h0.Nodes,
        "leak.instancesDelta": (live1.instances ?? 0) - (live0.instances ?? 0),
        "leak.windowListenersDelta": ownWindowListeners(live1.live) - ownWindowListeners(live0.live),
      });
    }
  } finally {
    await context.close().catch(() => {});
    await srv.close();
  }
  return m;
}

// ------------------------------------------------------------------------------------ orchestration
async function browserName(browser) {
  const ctx = await browser.newContext(), pg = await ctx.newPage();
  const ua = await pg.evaluate(() => navigator.userAgent); await ctx.close();
  return `${/Edg\//.test(ua) ? "Microsoft Edge" : "Chromium-family browser"} ${browser.version()}`;
}
const KEY_FOR_DERIVED = "scroll.scriptMsPerFrame";

/**
 * Run the benchmark. Returns the result object (the JSON that is written to docs/perf).
 * opts: { engineDir, label, profiles, cases, runs, idleMs, settleMs, scrollVh, pxPerFrame, leakCycles, leakWarmup, log }
 */
export async function runBench(o = {}) {
  const opts = { engineDir: CURRENT_ENGINE_DIR, label: "adhoc", profiles: Object.keys(PROFILES), cases: DEFAULT_CASES, runs: 5, idleMs: 3000, settleMs: 600,
    scrollVh: 8, pxPerFrame: 32, leakCycles: 20, leakWarmup: 3, log: () => {}, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) };
  if (!phpAvailable()) throw new Error("php CLI not found: the harness renders pages with the real PHP renderer (set PHP_BIN or put php on PATH)");
  const engine = loadEngine(opts.engineDir);
  const browser = await launch();
  const result = { schema: 1, tool: "scroll-craft-perf", label: opts.label, createdAt: new Date().toISOString(),
    engine: { ...(({ js, css, ...rest }) => rest)(engine), git: gitInfo([engine.dir]), pluginVersion: pluginVersion() },
    env: envInfo(await browserName(browser)),
    params: { runs: opts.runs, idleMs: opts.idleMs, settleMs: opts.settleMs, scrollVh: opts.scrollVh, pxPerFrame: opts.pxPerFrame, leakCycles: opts.leakCycles, leakWarmup: opts.leakWarmup, nominalFrameMs: round(NOMINAL_FRAME_MS, 3) },
    static: { engineGzipBytes: engine.bytes.jsGzip + engine.bytes.cssGzip, engineRawBytes: engine.bytes.jsRaw + engine.bytes.cssRaw,
      pluginAssetsGzipBytes: pluginAssets().gzip.css + pluginAssets().gzip.js },
    profiles: {} };
  result.static.totalGzipBytes = result.static.engineGzipBytes + result.static.pluginAssetsGzipBytes;
  try {
    for (const p of opts.profiles) {
      const prof = { description: PROFILES[p].description, cases: {} };
      result.profiles[p] = prof;
      for (const cn of opts.cases) {
        if (!CASES[cn]) throw new Error(`unknown case ${cn}; known: ${Object.keys(CASES).join(", ")}`);
        const runs = [];
        for (let i = 0; i < opts.runs; i++) {
          const t0 = Date.now();
          runs.push(await onceRun(browser, cn, p, engine, opts));
          opts.log(`${p} ${cn} run ${i + 1}/${opts.runs} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
        }
        const ids = [...new Set(runs.flatMap((r) => Object.keys(r).filter((k) => k !== "info")))];
        const metrics = {};
        for (const id of ids) metrics[id] = summarize(runs.map((r) => (r[id] === undefined ? null : r[id])));
        prof.cases[cn] = { about: CASES[cn].about, runs: opts.runs, metrics, info: runs[runs.length - 1].info };
      }
      // derived: what the extra instances cost on top of one
      const c = prof.cases;
      const d = {};
      if (c.n1 && c.n50) d["scaling.n50MinusN1ScriptMsPerFrame"] = round(c.n50.metrics[KEY_FOR_DERIVED].median - c.n1.metrics[KEY_FOR_DERIVED].median);
      if (c.n1 && c.n20) d["scaling.n20MinusN1ScriptMsPerFrame"] = round(c.n20.metrics[KEY_FOR_DERIVED].median - c.n1.metrics[KEY_FOR_DERIVED].median);
      if (c.control && c.n1) d["scaling.n1MinusControlScriptMsPerFrame"] = round(c.n1.metrics[KEY_FOR_DERIVED].median - c.control.metrics[KEY_FOR_DERIVED].median);
      if (c.n1 && c.n50) d["scaling.n50MinusN1IdleRafPerSec"] = round(c.n50.metrics["idle.rafPerSec"].median - c.n1.metrics["idle.rafPerSec"].median);
      prof.derived = d;
    }
  } finally { await browser.close(); }
  return result;
}

// ------------------------------------------------------------------------------------ markdown
const fmt = (v, d = 2) => (v === null || v === undefined ? "n/a" : Number.isInteger(v) && d === 0 ? String(v) : v.toFixed(d));
const COLS = {
  Load: [["load.fcpMs", "FCP ms", 0], ["load.lcpMs", "LCP ms", 0], ["load.cls", "CLS", 3], ["load.scriptMs", "script ms", 0], ["load.longTasks", "long tasks", 0], ["load.tbtMs", "TBT ms", 0], ["load.transferKB", "KB", 0], ["instances.atLoad", "instances", 0]],
  Scroll: [["scroll.scriptMsPerFrame", "script ms/frame", 2], ["scroll.taskMsPerFrame", "task ms/frame", 2], ["scroll.layoutMsPerFrame", "layout ms/frame", 3], ["scroll.busyPct", "busy %", 1], ["scroll.longTasks", "long tasks", 0], ["scroll.frameP50Ms", "p50 ms", 1], ["scroll.frameP95Ms", "p95 ms", 1], ["scroll.frameP99Ms", "p99 ms", 1], ["scroll.droppedPct", "dropped %", 1], ["scroll.cls", "CLS", 3], ["scroll.rafPerFrame", "rAF cb/frame", 1]],
  Idle: [["idle.rafPerSec", "rAF/s (top)", 1], ["idle.scriptMsPerSec", "script ms/s", 1], ["idle.busyPct", "busy %", 2], ["idleAfterScroll.rafPerSec", "rAF/s (after scroll)", 1], ["idleAfterScroll.scriptMsPerSec", "script ms/s", 1], ["idleAfterScroll.busyPct", "busy %", 2]],
  Listeners: [["instances.roots", "sections", 0], ["instances.atLoad", "instances at load", 0], ["instances.afterScroll", "after scroll", 0], ["listeners.windowScroll", "window scroll", 0], ["listeners.windowResize", "window resize", 0], ["listeners.windowPointermove", "pointermove", 0], ["listeners.windowScrollPerInstance", "scroll/instance", 2], ["listeners.windowTotal", "window+document total", 0], ["listeners.cdpJSEventListeners", "CDP JSEventListeners", 0], ["observers.intersection", "IO created", 0]],
  Leak: [["leak.heapGrowthKBPerCycle", "heap KB/cycle", 1], ["leak.heapGrowthKB", "heap KB total", 0], ["leak.listenersDelta", "listeners delta", 0], ["leak.windowListenersDelta", "window listeners delta", 0], ["leak.nodesDelta", "nodes delta", 0], ["leak.instancesDelta", "instances delta", 0]],
  Media: [["media.videoAtLoad", "video at load", 0], ["media.posterAtLoad", "poster at load", 0], ["media.videoAfterScroll", "video after scroll", 0], ["media.videoRequests", "video requests", 0], ["media.posterBeforeVideo", "poster before video", 0], ["media.videoFirstRequestVh", "first request, vh below fold", 2], ["media.videoBytesKB", "video KB", 0]],
};
const NOISE_IDS = ["load.lcpMs", "scroll.scriptMsPerFrame", "scroll.busyPct", "scroll.frameP95Ms", "idle.busyPct", "idle.rafPerSec"];

export function toMarkdown(r) {
  const o = [`# Performance results: ${r.label}`, "",
    `- Engine: \`${r.engine.dir}\` (js sha256 \`${r.engine.sha256.js}\`, css \`${r.engine.sha256.css}\`), plugin ${r.engine.pluginVersion}, git ${r.engine.git.commit} on ${r.engine.git.branch}${r.engine.git.dirty ? " (working tree has uncommitted engine/plugin changes)" : ""}`,
    `- Engine bytes: JS ${r.engine.bytes.jsRaw} raw / ${r.engine.bytes.jsGzip} gzip, CSS ${r.engine.bytes.cssRaw} raw / ${r.engine.bytes.cssGzip} gzip; plugin css+frontend.js ${r.static.pluginAssetsGzipBytes} gzip`,
    `- Machine: ${r.env.cpu} (${r.env.cpuThreads} threads, ${r.env.memoryGB} GB), ${r.env.os}, ${r.env.browser}, Node ${r.env.node}`,
    `- Run: ${r.createdAt}; ${r.params.runs} runs per case (median reported), idle window ${r.params.idleMs} ms, scroll ${r.params.scrollVh} viewport heights at ${r.params.pxPerFrame} px/frame`, ""];
  for (const [pn, prof] of Object.entries(r.profiles)) {
    o.push(`## Profile: ${pn}`, "", `_${prof.description}_`, "");
    for (const [title, cols] of Object.entries(COLS)) {
      const rows = Object.entries(prof.cases).filter(([, c]) => cols.some(([id]) => c.metrics[id] && c.metrics[id].median !== null));
      if (!rows.length) continue;
      o.push(`### ${title}`, "", `| case | ${cols.map((c) => c[1]).join(" | ")} |`, `|---|${cols.map(() => "---:").join("|")}|`);
      for (const [cn, c] of rows) o.push(`| ${cn} | ${cols.map(([id, , d]) => fmt(c.metrics[id]?.median, d)).join(" | ")} |`);
      o.push("");
    }
    if (prof.derived && Object.keys(prof.derived).length) o.push("### Scaling (derived)", "", ...Object.entries(prof.derived).map(([k, v]) => `- ${k}: ${v}`), "");
    o.push("### Run-to-run noise ((max - min) / median over the runs, %)", "", `| case | ${NOISE_IDS.join(" | ")} |`, `|---|${NOISE_IDS.map(() => "---:").join("|")}|`);
    for (const [cn, c] of Object.entries(prof.cases)) o.push(`| ${cn} | ${NOISE_IDS.map((id) => fmt(c.metrics[id]?.spreadPct, 0)).join(" | ")} |`);
    o.push("");
  }
  return o.join("\n");
}

// ------------------------------------------------------------------------------------ CLI
function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith("--")) { const k = t.slice(2); const nx = argv[i + 1]; if (nx === undefined || nx.startsWith("--")) a[k] = true; else { a[k] = nx; i++; } } else a._.push(t);
  }
  return a;
}
export const HELP = `usage: node tests/perf/bench.mjs [options]
  --label <name>          label for the output files and the report (default: adhoc)
  --engine <dir>          engine directory (scrollcraft.js + scrollcraft.scoped.css|scrollcraft.css). Default: the repo's generated copy
  --engine-baseline       use the frozen upstream engine in tests/fixtures/engine-0.3.1
  --profiles a,b          desktop,mobile (default both)
  --cases a,b             ${DEFAULT_CASES.join(",")}
  --runs <n>              runs per case, default 5 (median reported)
  --idle-ms <n>           idle window, default 3000
  --scroll-vh <n>         scroll path in viewport heights, default 8
  --px-per-frame <n>      scroll speed, default 32
  --leak-cycles <n>       default 20
  --out <dir>             default docs/perf
  --quick                 1 run, short windows (smoke)`;

async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help) { console.log(HELP); return; }
  const quick = !!a.quick;
  const engineDir = a["engine-baseline"] ? BASELINE_ENGINE_DIR : a.engine ? path.resolve(String(a.engine)) : CURRENT_ENGINE_DIR;
  const label = String(a.label || "adhoc");
  const r = await runBench({
    engineDir, label, profiles: a.profiles ? String(a.profiles).split(",") : undefined, cases: a.cases ? String(a.cases).split(",") : undefined,
    runs: a.runs ? +a.runs : quick ? 1 : 5, idleMs: a["idle-ms"] ? +a["idle-ms"] : quick ? 1000 : 3000, scrollVh: a["scroll-vh"] ? +a["scroll-vh"] : quick ? 4 : 8,
    pxPerFrame: a["px-per-frame"] ? +a["px-per-frame"] : 32, leakCycles: a["leak-cycles"] ? +a["leak-cycles"] : quick ? 5 : 20,
    log: (s) => console.error(s),
  });
  const out = path.resolve(String(a.out || PERF_DIR));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify(r, null, 2) + "\n");
  fs.writeFileSync(path.join(out, `${label}.md`), toMarkdown(r) + "\n");
  console.log(toMarkdown(r));
  console.error(`wrote ${path.join(out, label + ".json")} and .md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
export { median };
