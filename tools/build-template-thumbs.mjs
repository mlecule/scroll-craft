#!/usr/bin/env node
// Renders a real still of every template (the actual engine, the template with its sample media, in the plugin-lab preview dialog)
// at four scroll positions into a folder; tools/pick-template-thumbs.py then chooses the most informative frame per template and
// writes assets/demo/thumbs/<id>.webp (480x270). Read-only against the lab. Needs SC_WP_COOKIES (see docs/WORDPRESS-PLUGIN-LAB.md).
//   SC_WP_COOKIES=<file> SC_OUT_DIR=<dir> [SC_ONLY=id,id] node tools/build-template-thumbs.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../package.json", import.meta.url));
const pw = require("playwright-core");
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const OUT = process.env.SC_OUT_DIR;
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ executablePath: EXE, headless: true });
const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 } });
const host = new URL(BASE).hostname;
await ctx.addCookies(JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true })));
const p = await ctx.newPage();
await p.goto(`${BASE}/wp-admin/edit.php?post_type=scroll_craft_scene&page=scroll-craft-templates`, { waitUntil: "load" });
const only = (process.env.SC_ONLY || "").split(",").filter(Boolean);
const ids = (await p.$$eval(".scroll-craft-card", (a) => a.map((c) => c.getAttribute("data-id")))).filter((i) => !only.length || only.includes(i));
for (const id of ids) {
  await p.locator(`.scroll-craft-card[data-id="${id}"] .scroll-craft-preview-btn`).click();
  await p.waitForSelector(".sc-pv iframe");
  await p.evaluate(() => { const f = document.querySelector(".sc-pv iframe"); f.style.width = "960px"; f.style.height = "540px"; f.style.maxWidth = "none"; });
  await p.waitForTimeout(1200);
  for (const pos of [10, 30, 60, 95]) {
    await p.fill("#sc-pv-pos", String(pos));
    await p.waitForTimeout(pos === 10 ? 1800 : 700);
    await p.locator(".sc-pv iframe").screenshot({ path: path.join(OUT, `${id}__${pos}.png`) });
  }
  await p.keyboard.press("Escape");
  await p.waitForSelector(".sc-pv", { state: "detached" });
  console.log("ok", id);
}
await b.close();
