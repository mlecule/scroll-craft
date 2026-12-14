#!/usr/bin/env node
// Dependency-free mutation testing for the protections that must never silently disappear.
//
//   node tools/mutation/run.mjs [--list] [--only id,id|area] [--md <file>] [--json <file>] [--keep]
//
// How it works. mutations.mjs is a declarative list: { id, area, file(s), search, replace, existing[], added[] }.
// The runner copies the directories the tests need into a TEMP tree (never the working tree), applies one
// mutation at a time to the copy, runs the listed test commands there, and restores the file:
//   killed    a test command exited non-zero (reported with the command that caught it, and whether it is an
//             `existing` suite or a test `added` because mutation testing found a gap)
//   survived  every listed command still passed: a protection can be removed unnoticed
//   errored   the mutation could not be applied (search text missing or ambiguous), the mutant no longer
//             parses, or a baseline command already fails. An errored mutation proves nothing either way.
// Nothing is ever reported killed unless a command was actually run and failed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REAL = path.resolve(HERE, "..", "..");
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : undefined; };
const has = (n) => args.includes("--" + n);

const { MUTATIONS, COMMANDS } = await import(pathToFileURL(path.join(HERE, "mutations.mjs")).href);

if (has("list")) {
  for (const m of MUTATIONS) console.log(`${m.id.padEnd(34)} ${m.area.padEnd(22)} ${[].concat(m.file).join(", ")}`);
  console.log(`\n${MUTATIONS.length} mutations`);
  process.exit(0);
}

const only = flag("only")?.split(",");
const selected = MUTATIONS.filter((m) => !only || only.includes(m.id) || only.includes(m.area));
if (!selected.length) { console.error("no mutation matches --only"); process.exit(2); }

// ---------------------------------------------------------------- temp tree
const COPY = ["wordpress/scroll-craft-wp", "wordpress/scroll-craft-ai", "plugins", "packages", "tests", "tools", "docs", "node_modules/playwright-core", "package.json", "LICENSE", "README.md", "EXAMPLES.md", "ROADMAP.md", "CLAUDE.md"];
const SKIP = (p) => /[\\/](\.artifacts|\.git)([\\/]|$)/.test(p);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sc-mutation-"));
if (path.resolve(root) === REAL || !path.resolve(root).startsWith(path.resolve(os.tmpdir()))) throw new Error("refusing to run outside a temp directory");
for (const rel of COPY) {
  const from = path.join(REAL, rel);
  if (!fs.existsSync(from)) continue;
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.cpSync(from, path.join(root, rel), { recursive: true, filter: (s) => !SKIP(s) });
}
// The temp tree is the only thing ever written to.
const inTemp = (p) => { const r = path.resolve(p); if (!r.startsWith(path.resolve(root) + path.sep)) throw new Error("write outside the temp tree refused: " + r); return r; };

// ---------------------------------------------------------------- running
const sh = (cmd) => spawnSync(cmd.bin === "node" ? process.execPath : cmd.bin, cmd.args, {
  cwd: root, encoding: "utf8", timeout: cmd.timeout || 300000, maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, ...(cmd.env || {}), SCROLLCRAFT_MUTATION_RUN: "1" },
});
const label = (c) => c.name;
const passes = (cmd) => { const r = sh(cmd); return { ok: r.status === 0 && !r.error, timedOut: r.error?.code === "ETIMEDOUT", out: (r.stdout || "") + (r.stderr || "") }; };

const need = new Set(selected.flatMap((m) => [...(m.existing || []), ...(m.added || [])]));
console.error(`temp tree: ${root}`);
for (const name of need) {
  const c = COMMANDS[name];
  if (!c) throw new Error("unknown command " + name);
  const b = passes(c);
  if (!b.ok) { console.error(`BASELINE FAILS for ${name}: the unmutated copy does not pass; fix that first.\n${b.out.slice(-1500)}`); process.exit(3); }
  console.error(`baseline ok: ${name}`);
}

const syntaxOk = (file) => {
  if (/\.php$/.test(file)) { const r = spawnSync("php", ["-l", file], { encoding: "utf8" }); return r.status === 0 ? null : (r.stdout + r.stderr).trim().split("\n")[0]; }
  if (/\.m?js$/.test(file)) { const r = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" }); return r.status === 0 ? null : (r.stderr || "").trim().split("\n").find((l) => /Error/.test(l)) || "syntax error"; }
  return null;
};

const results = [];
for (const m of selected) {
  const t0 = Date.now();
  const files = [].concat(m.file);
  const originals = new Map();
  const res = { id: m.id, area: m.area, file: files.join(", "), what: m.what, status: "", by: "", note: "" };
  try {
    for (const f of files) {
      const p = inTemp(path.join(root, f));
      const src = fs.readFileSync(p, "utf8");
      originals.set(p, src);
      const parts = src.replace(/\r\n/g, "\n").split(m.search); // normalise CRLF checkouts for matching
      const n = parts.length - 1;
      if (n === 0) throw Object.assign(new Error("search text not found in " + f), { errored: true });
      if (n > 1 && !m.all) throw Object.assign(new Error(`search text occurs ${n} times in ${f} (set all:true or make it unique)`), { errored: true });
      fs.writeFileSync(p, parts.join(m.replace));
      const bad = syntaxOk(p);
      if (bad) throw Object.assign(new Error("mutant does not parse: " + bad), { errored: true });
    }
    let killed = null;
    for (const [kind, names] of [["existing", m.existing || []], ["added", m.added || []]]) {
      for (const name of names) {
        const r = passes(COMMANDS[name]);
        if (!r.ok) { killed = { name, kind, timedOut: r.timedOut }; break; }
      }
      if (killed) break;
    }
    if (killed) { res.status = "killed"; res.by = label(COMMANDS[killed.name]) + (killed.kind === "added" ? " (added)" : "") + (killed.timedOut ? " (timeout)" : ""); }
    else { res.status = m.equivalent ? "equivalent" : "survived"; res.note = m.equivalent || ""; }
  } catch (e) {
    res.status = "errored"; res.note = e.message;
  } finally {
    for (const [p, src] of originals) fs.writeFileSync(inTemp(p), src);
  }
  res.seconds = Math.round((Date.now() - t0) / 1000);
  results.push(res);
  console.error(`${res.status.padEnd(10)} ${m.id}  ${res.by || res.note}  (${res.seconds}s)`);
}

const count = (s) => results.filter((r) => r.status === s).length;
const summary = { total: results.length, killed: count("killed"), survived: count("survived"), equivalent: count("equivalent"), errored: count("errored") };
console.error(`\n${JSON.stringify(summary)}`);
if (flag("json")) fs.writeFileSync(flag("json"), JSON.stringify({ summary, results }, null, 2) + "\n");
if (flag("md")) {
  const rows = results.map((r) => `| ${r.id} | ${r.area} | ${r.what || ""} | ${r.status} | ${(r.by || r.note || "").replace(/\|/g, "\\|")} |`);
  fs.writeFileSync(flag("md"), `| id | area | mutation | result | caught by / note |\n|---|---|---|---|---|\n${rows.join("\n")}\n\nTotal ${summary.total}: killed ${summary.killed}, survived ${summary.survived}, equivalent ${summary.equivalent}, errored ${summary.errored}.\n`);
}
if (!has("keep")) fs.rmSync(root, { recursive: true, force: true });
else console.error("kept " + root);
process.exit(summary.survived || summary.errored ? 1 : 0);
