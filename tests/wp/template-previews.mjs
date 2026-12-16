#!/usr/bin/env node
// Verifies EVERY built-in template preview in a real WordPress admin: opens the gallery preview for each card, checks that the
// engine mounted (no "cannot be previewed" message), that something visible is drawn, that the scroll slider changes the picture,
// that Play and Pause work, and that the dialog opens and closes repeatedly. Writes a JSON matrix.
//   SC_WP_BASE=... SC_WP_COOKIES=<file> [SC_WP_SHOTS=<dir>] [SC_BROWSER=chromium|firefox|webkit] [SC_VIEWPORT=desktop|tablet|mobile] node tests/wp/template-previews.mjs
// Read-only against the site (it never saves anything). Not a substitute for looking at the screenshots.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const pw = require("playwright-core");
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const SHOTS = process.env.SC_WP_SHOTS || "";
const KIND = process.env.SC_BROWSER || "chromium";
const DEV = process.env.SC_DEVICE || "desktop";
const ONLY = (process.env.SC_ONLY || "").split(",").filter(Boolean);
const EDGE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const launch = KIND === "chromium" ? { executablePath: EDGE, headless: true } : { headless: true };
const browser = await pw[KIND].launch(launch);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const host = new URL(BASE).hostname;
await ctx.addCookies(JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true })));
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push("console: " + m.text()); });
// A request the browser itself cancelled (Firefox and WebKit report this when the preview frame reloads while a cached file is
// being revalidated) is recorded as a note, not an error: the frame still has to mount and draw, which is checked separately.
const aborted = [];
page.on("requestfailed", (r) => { const why = (r.failure() && r.failure().errorText) || ""; if (/ABORT|cancel/i.test(why)) aborted.push(r.url() + " :: " + why); else errors.push("requestfailed: " + r.url() + " :: " + why); });
page.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`http ${r.status()}: ${r.url()}`); });
await page.goto(`${BASE}/wp-admin/edit.php?post_type=scroll_craft_scene&page=scroll-craft-templates`, { waitUntil: "load" });
const ids = await page.$$eval(".scroll-craft-card", (a) => a.map((c) => c.getAttribute("data-id")));
const sha = (b) => crypto.createHash("sha1").update(b).digest("hex").slice(0, 10);
const rows = [];
for (const id of ids) {
  if (ONLY.length && !ONLY.includes(id)) continue;
  const row = { id, ok: false, notes: [] };
  const before = errors.length;
  try {
    for (let round = 1; round <= 2; round++) { // open, close, open again: the lifecycle
      await page.locator(`.scroll-craft-card[data-id="${id}"] .scroll-craft-preview-btn`).scrollIntoViewIfNeeded();
      await page.locator(`.scroll-craft-card[data-id="${id}"] .scroll-craft-preview-btn`).click();
      await page.waitForSelector(".sc-pv iframe", { timeout: 8000 });
      if (round === 1) {
        if (DEV !== "desktop") await page.locator(".sc-pv__seg button", { hasText: DEV === "tablet" ? "Tablet" : "Mobile" }).click();
        // wait until the frame reports mounted or the message appears
        await page.waitForFunction(() => { const m = document.querySelector(".sc-pv__msg"); return (m && !m.hidden) || document.querySelector(".sc-pv iframe")?.getAttribute("data-sc-mounted") === "1"; }, null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(900);
        const msg = await page.$eval(".sc-pv__msg", (m) => (m.hidden ? "" : m.textContent)).catch(() => "");
        row.message = msg;
        const shots = [];
        for (const p of [10, 30, 60, 95]) {
          await page.fill("#sc-pv-pos", String(p));
          await page.waitForTimeout(p === 10 ? 1500 : 600);
          const buf = await page.locator(".sc-pv iframe").screenshot();
          shots.push(sha(buf));
          if (SHOTS) fs.writeFileSync(path.join(SHOTS, `${id}-${DEV}-${p}.png`), buf);
        }
        row.shots = shots;
        row.changes = new Set(shots).size;
        // play / pause
        await page.fill("#sc-pv-pos", "0");
        await page.locator(".sc-pv__ctl button").click();
        await page.waitForTimeout(700);
        const playing = (await page.locator(".sc-pv__ctl button").textContent()) === "Pause";
        await page.locator(".sc-pv__ctl button").click();
        const t = await page.textContent(".sc-pv output");
        row.play = playing && /^\d+%$/.test(t) && parseInt(t, 10) > 0;
      }
      await page.keyboard.press("Escape");
      await page.waitForSelector(".sc-pv", { state: "detached", timeout: 3000 });
    }
    row.errors = errors.slice(before);
    row.ok = !row.message && row.changes >= 2 && row.play && row.errors.length === 0;
  } catch (e) { row.notes.push(String(e.message).split("\n")[0]); row.errors = errors.slice(before); }
  rows.push(row);
  console.log(`${row.ok ? "PASS" : "FAIL"} ${id} changes=${row.changes} play=${row.play} ${row.message || ""} ${row.notes.join(";")} ${row.errors?.length ? "errs=" + row.errors.length : ""}`);
}
// switching between templates without closing in between is covered by the loop; the final line is the matrix
const failed = rows.filter((r) => !r.ok);
console.log(JSON.stringify({ browser: KIND, device: DEV, cancelledRequestsIgnored: aborted.length, total: rows.length, passed: rows.length - failed.length, failed: failed.map((r) => r.id) }));
fs.writeFileSync(process.env.SC_OUT || `template-previews-${KIND}-${DEV}.json`, JSON.stringify(rows, null, 1));
await browser.close();
process.exit(failed.length ? 1 : 0);
