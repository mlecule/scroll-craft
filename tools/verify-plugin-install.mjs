#!/usr/bin/env node
/**
 * Install this repo as a Claude Code plugin marketplace into a THROWAWAY config
 * dir and check what actually got copied. This is how the "only
 * plugins/nateherk-design is installed" assumption was verified, and it is
 * re-runnable. Needs the `claude` CLI on PATH; exits 0 with "SKIPPED" when absent.
 *
 *   npm run verify:install
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const probe = spawnSync("claude", ["--version"], { encoding: "utf8", shell: process.platform === "win32" });
if (probe.error || probe.status !== 0) { console.log("SKIPPED: the `claude` CLI is not installed here."); process.exit(0); }
console.log("claude", probe.stdout.trim());

const cfg = fs.mkdtempSync(path.join(os.tmpdir(), "sc-verify-install-"));
const env = { ...process.env, CLAUDE_CONFIG_DIR: cfg };
const cc = (...a) => { const r = spawnSync("claude", a, { env, encoding: "utf8", shell: process.platform === "win32" }); return { ok: r.status === 0, out: (r.stdout || "") + (r.stderr || "") }; };
const fail = (m, extra = "") => { console.error("FAIL:", m, extra); process.exit(1); };

let r = cc("plugin", "marketplace", "add", REPO); if (!r.ok) fail("marketplace add", r.out);
r = cc("plugin", "install", "nateherk-design@nateherk"); if (!r.ok) fail("plugin install", r.out);

const base = path.join(cfg, "plugins", "cache", "nateherk", "nateherk-design");
const ver = fs.readdirSync(base)[0];
const dir = path.join(base, ver);
const top = fs.readdirSync(dir).sort();
console.log("installed:", dir, "->", top.join(", "));

const must = ["skills/scroll-craft/SKILL.md", "skills/scroll-craft/engine/scrollcraft.js", "skills/scroll-craft/engine/scrollcraft.css"];
for (const m of must) if (!fs.existsSync(path.join(dir, m))) fail("missing from the installed copy: " + m);
for (const m of ["ROADMAP.md", "package.json", "tests", "packages", "wordpress", ".github", "docs"]) {
  if (fs.existsSync(path.join(dir, m))) fail(`${m} leaked into the installed plugin (the install root is no longer plugins/nateherk-design?)`);
}
r = cc("plugin", "validate", path.join(REPO, "plugins", "nateherk-design")); if (!r.ok) fail("plugin validate", r.out);

const kie = spawnSync(process.execPath, [path.join(dir, "skills/scroll-craft/scripts/kie.mjs"), "still", "x", path.join(cfg, "o.png"), "--dry-run"], { encoding: "utf8", env: { ...process.env, KIE_AI_API_KEY: "" } });
if (kie.status !== 0) fail("kie.mjs --dry-run from the installed copy", kie.stdout + kie.stderr);
console.log("OK: installed copy contains the skill and the engine, nothing from outside plugins/nateherk-design, and its scripts run.");
fs.rmSync(cfg, { recursive: true, force: true });
