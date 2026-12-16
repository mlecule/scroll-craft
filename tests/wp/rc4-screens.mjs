#!/usr/bin/env node
// RC4 evidence run (AUTOMATED, not human acceptance): renders the seeded custom free-layout scene on the front end (shortcode page and
// Elementor page) at desktop and mobile widths at several scroll positions, checks that pieces sit where the scene says, and
// takes the screenshots that are then inspected by eye. Needs tests/wp/seed/seed-rc4-acceptance.php to have run.
//   SC_WP_COOKIES=<file> SC_WP_SHOTS=<dir> SC_IDS='{"scene":..,"pageUrl":..,"elementorUrl":..}' node tests/wp/rc4-screens.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const pw = require("playwright-core");
const ids = JSON.parse(process.env.SC_IDS);
const OUT = process.env.SC_WP_SHOTS;
fs.mkdirSync(OUT, { recursive: true });
const which = process.env.SC_BROWSER || "chromium";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await pw[which].launch({ ...(which === "chromium" && fs.existsSync(EDGE) ? { executablePath: EDGE } : {}), headless: true });
const results = [];
const check = (n, p, d = "") => { results.push({ n, p: !!p }); console.log(p ? "  ok  " : "  FAIL", n, p ? "" : d); };
const errors = [];
for (const [label, url] of [["shortcode", ids.pageUrl], ["elementor", ids.elementorUrl]]) {
  for (const [dev, vp] of [["desktop", { width: 1366, height: 800 }], ["mobile", { width: 390, height: 780 }]]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`${label}/${dev}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(`${label}/${dev}: ${m.text()}`); });
    await page.goto(url, { waitUntil: "load" });
    await page.waitForSelector(".scroll-craft__slot", { timeout: 15000 });
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const slots = await page.evaluate(() => document.querySelectorAll(".scroll-craft__slot").length);
    check(`${label}/${dev}: six pieces drawn`, slots === 6, slots);
    for (const frac of [0.04, 0.5, 0.95]) {
      const at = await page.evaluate((t) => { const s = document.querySelector(".scroll-craft"); const r = s.getBoundingClientRect(); return scrollY + r.top + t * (s.offsetHeight - innerHeight); }, frac);
      await page.evaluate((y) => scrollTo(0, y), at);
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT, `frontend-${label}-${dev}-${Math.round(frac * 100)}.png`) });
    }
    // geometry: at the end of the scene every visible piece sits inside the stage (nothing is lost off the edge)
    const geo = await page.evaluate(() => {
      const stage = document.querySelector(".scroll-craft .sc-stage, .scroll-craft__stage, .scroll-craft").getBoundingClientRect();
      return [...document.querySelectorAll(".scroll-craft__slot")].map((s) => { const r = s.getBoundingClientRect(); return { l: r.left - stage.left, r: stage.right - r.right, w: r.width, vis: getComputedStyle(s).visibility !== "hidden" }; });
    });
    const off = geo.filter((g) => g.l < -40 || g.r < -40);
    check(`${label}/${dev}: no piece is pushed off the side of the stage`, off.length === 0, JSON.stringify(off));
    await ctx.close();
  }
}
check("no console or page errors on the front end", errors.length === 0, errors.slice(0, 4).join(" | "));
await browser.close();
const bad = results.filter((r) => !r.p).length;
console.log(JSON.stringify({ passed: results.length - bad, failed: bad }));
process.exit(bad ? 1 : 0);
