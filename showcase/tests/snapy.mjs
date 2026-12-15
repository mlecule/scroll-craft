#!/usr/bin/env node
// Viewport screenshots at absolute scroll offsets or element selectors: node showcase/tests/snapy.mjs <url> <outprefix> <vp> <y|selector>,<y|selector>...
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url)); const { chromium } = require("playwright-core");
const [url, prefix, vp, list] = process.argv.slice(2);
const V = { desktop: [1440, 900], tablet: [820, 1180], mobile: [390, 844] }[vp];
const EXE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: EXE }); const p = await (await b.newContext({ viewport: { width: V[0], height: V[1] }, isMobile: vp === "mobile", hasTouch: vp !== "desktop" })).newPage();
await p.goto(url, { waitUntil: "load" }); await p.waitForTimeout(2000);
let i = 0;
for (const t of list.split(",")) {
  const y = /^\d+$/.test(t) ? +t : await p.evaluate((s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : 0; }, t);
  await p.evaluate((yy) => scrollTo(0, Math.max(0, yy - 60)), y); await p.waitForTimeout(300); await p.evaluate((yy) => scrollTo(0, yy), y); await p.waitForTimeout(900);
  await p.screenshot({ path: `${prefix}-${vp}-${i++}.png` });
}
await b.close();
