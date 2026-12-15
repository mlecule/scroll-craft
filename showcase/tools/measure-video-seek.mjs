#!/usr/bin/env node
// Measures how long a browser takes to seek a video to 120 scattered positions (what scroll scrubbing does on every frame).
//   node showcase/tools/measure-video-seek.mjs clip-a.mp4 clip-b.mp4 ...
// Chromium only (Chrome or Edge, or set SCROLLCRAFT_CHROME). Prints mean, p95 and file size per clip. Local files only; nothing is uploaded.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
const files = process.argv.slice(2);
if (!EXE || !files.length) { console.error("usage: measure-video-seek.mjs <clip.mp4>...  (needs a Chromium-family browser)"); process.exit(2); }
const server = http.createServer((req, res) => {
  if (req.url === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end("<!doctype html><title>seek</title>"); }
  const f = files[Number(req.url.slice(1))];
  if (!f) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(f).size, range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  const a = range && range[1] ? +range[1] : 0, b = range && range[2] ? +range[2] : size - 1;
  res.writeHead(range ? 206 : 200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": b - a + 1, ...(range ? { "content-range": `bytes ${a}-${b}/${size}` } : {}) });
  fs.createReadStream(f, { start: a, end: b }).pipe(res);
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${port}/`);
for (let i = 0; i < files.length; i++) {
  const r = await page.evaluate(async (url) => {
    const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.src = url; document.body.append(v);
    await new Promise((ok) => v.addEventListener("loadeddata", ok, { once: true }));
    const times = [], d = v.duration;
    for (let k = 0; k < 120; k++) {
      const t = ((k * 0.6180339887) % 1) * d, t0 = performance.now();
      v.currentTime = t;
      await new Promise((ok) => v.addEventListener("seeked", ok, { once: true }));
      times.push(performance.now() - t0);
    }
    v.remove(); times.sort((x, y) => x - y);
    return { mean: times.reduce((x, y) => x + y, 0) / times.length, p95: times[Math.floor(times.length * 0.95)], duration: d, w: v.videoWidth, h: v.videoHeight };
  }, `http://127.0.0.1:${port}/${i}`);
  console.log(`${path.basename(files[i])}: ${(fs.statSync(files[i]).size / 1048576).toFixed(2)} MB, ${r.w}x${r.h}, ${r.duration.toFixed(1)} s, seek mean ${r.mean.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms`);
}
await browser.close(); server.close();
