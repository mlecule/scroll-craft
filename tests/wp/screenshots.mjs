#!/usr/bin/env node
// Release screenshots from a running WordPress (the shared lab). Synthetic content only; admin pages are cropped to the page body
// so the admin bar (user name) and the site menu are not in the image.
//   SC_WP_BASE=http://wordpress-plugin-lab.local SC_WP_COOKIES=<file> SC_SHOT_BLOCK=<draft page id with a block> SC_SHOT_ELEMENTOR=<elementor page id> node tests/wp/screenshots.mjs [outdir]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
const BASE = (process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local").replace(/\/$/, "");
const OUT = path.resolve(process.argv[2] || "docs/screenshots");
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (!EXE || !process.env.SC_WP_COOKIES) { console.error("need a Chromium-family browser and SC_WP_COOKIES"); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const host = new URL(BASE).hostname;
const cookies = JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true }));
const made = [];
async function unusedShot(name, url, { vp = { width: 1280, height: 860 }, admin = false, scrollTo = 0, wait = 1500, selector, full = false } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
  if (admin) await ctx.addCookies(cookies);
  const p = await ctx.newPage();
  await p.goto(BASE + url, { waitUntil: "load", timeout: 90000 });
  await p.waitForTimeout(wait);
  if (scrollTo) { await p.evaluate((y) => window.scrollTo(0, y), scrollTo); await p.waitForTimeout(900); }
  const file = path.join(OUT, name + ".png");
  if (selector) await (await p.$(selector)).screenshot({ path: file });
  else await p.screenshot({ path: file, fullPage: full });
  made.push(name + ".png");
  await ctx.close();
}
const lib = "/wp-admin/edit.php?post_type=scroll_craft_scene";
// Site-specific admin notices (for example "you are using the auto-generated password") are not part of the product: hide them.
const tidy = async (p) => p.evaluate(() => document.querySelectorAll(".notice, #wpfooter, .update-nag").forEach((n) => n.remove()));
async function adminShot(name, url, vp) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
  await ctx.addCookies(cookies);
  const p = await ctx.newPage();
  await p.goto(BASE + url, { waitUntil: "load", timeout: 90000 });
  await p.waitForTimeout(1200);
  await tidy(p);
  await (await p.$("#wpbody-content")).screenshot({ path: path.join(OUT, name + ".png") });
  made.push(name + ".png");
  await ctx.close();
}
await adminShot("admin-start-here", lib + "&page=scroll-craft-start", { width: 1280, height: 1100 });
await adminShot("admin-library-presets", lib + "&page=scroll-craft-library", { width: 1280, height: 1400 });
await adminShot("admin-ai-settings", "/wp-admin/admin.php?page=scroll-craft-ai", { width: 1280, height: 1500 }).catch((e) => console.error("ai page: " + e.message));

// The Start-here demo button, used for real: it creates a draft page that is then photographed at several scroll positions.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(cookies);
  const p = await ctx.newPage();
  await p.goto(BASE + lib + "&page=scroll-craft-start", { waitUntil: "load" });
  await Promise.all([p.waitForURL(/post\.php\?post=\d+/, { timeout: 60000 }), p.click("text=Create a demo page (draft)")]);
  const id = /post=(\d+)/.exec(p.url())[1];
  console.log("DEMO_PAGE_ID:" + id);
  await ctx.close();
  for (const [name, vp, ys] of [["frontend-desktop", { width: 1440, height: 900 }, [0, 700, 1700, 2900]], ["frontend-mobile", { width: 390, height: 844 }, [0, 900, 2200]]]) {
    const c = await browser.newContext({ viewport: vp });
    await c.addCookies(cookies);
    const pg = await c.newPage();
    await pg.goto(`${BASE}/?page_id=${id}&preview=true`, { waitUntil: "load", timeout: 90000 });
    await pg.waitForTimeout(1500);
    await pg.addStyleTag({ content: "#wpadminbar{display:none!important}html{margin-top:0!important}" });
    let i = 0;
    for (const y of ys) {
      await pg.evaluate((yy) => window.scrollTo(0, yy), y);
      await pg.waitForTimeout(1100);
      await pg.screenshot({ path: path.join(OUT, `${name}-${++i}.png`) });
      made.push(`${name}-${i}.png`);
    }
    await c.close();
  }
}
if (process.env.SC_SHOT_BLOCK) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await ctx.addCookies(cookies);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/wp-admin/post.php?post=${process.env.SC_SHOT_BLOCK}&action=edit`, { waitUntil: "load", timeout: 90000 });
  await p.waitForFunction(() => window.wp && wp.data && wp.data.select("core/block-editor") && wp.data.select("core/block-editor").getBlocks().length > 0, null, { timeout: 60000 });
  await p.evaluate(() => { try { wp.data.dispatch("core/preferences").set("core/edit-post", "welcomeGuide", false); wp.data.dispatch("core/preferences").set("core/edit-post", "fullscreenMode", false); } catch (e) {} const b = wp.data.select("core/block-editor").getBlocks()[0]; wp.data.dispatch("core/block-editor").selectBlock(b.clientId); try { wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/block"); } catch (e) {} });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: path.join(OUT, "block-editor-timeline.png") });
  made.push("block-editor-timeline.png");
  await ctx.close();
}
if (process.env.SC_SHOT_ELEMENTOR) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  await ctx.addCookies(cookies);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/wp-admin/post.php?post=${process.env.SC_SHOT_ELEMENTOR}&action=elementor`, { waitUntil: "load", timeout: 90000 });
  await p.waitForSelector("#elementor-loading", { state: "hidden", timeout: 90000 }).catch(() => {});
  await p.waitForSelector("#elementor-preview-iframe", { timeout: 60000 });
  await p.waitForTimeout(6000);
  try { await p.frameLocator("#elementor-preview-iframe").locator(".elementor-widget-scroll-craft-section, .scroll-craft").first().click({ timeout: 8000 }); await p.waitForTimeout(3000); } catch (e) { console.error("select widget: " + e.message.split("\n")[0]); }
  try { await p.locator("#elementor-panel .elementor-panel-heading-title, #elementor-panel .elementor-control-type-section").filter({ hasText: /^\s*Timeline\s*$/ }).first().click({ timeout: 8000 }); await p.waitForTimeout(2500); } catch (e) { console.error("open timeline: " + e.message.split("\n")[0]); }
  await p.screenshot({ path: path.join(OUT, "elementor-editor-widget.png") });
  made.push("elementor-editor-widget.png");
  await ctx.close();
}
await browser.close();
console.log("wrote " + made.join(", ") + " to " + OUT);
