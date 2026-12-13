import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { ROOT, PLUGIN, SKILL, SCRIPTS, read, frontmatter } from "./helpers.mjs";

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".git" || e.name === "node_modules" || (e.name === "vendor" && dir.replace(/\\/g, "/").endsWith("/wordpress"))) continue;
    const p = path.join(dir, e.name);
    e.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
const files = walk(ROOT);
const rel = (f) => path.relative(ROOT, f).split(path.sep).join("/");

// ---------------------------------------------------------------- licence ----
test("the original MIT licence is intact and attributed", () => {
  const lic = fs.readFileSync(path.join(ROOT, "LICENSE"));
  // sha256 of upstream's LICENSE at v0.3.1. Changing the licence text must be a deliberate, reviewed act.
  // Line endings are normalised first: Windows checkouts convert LF to CRLF.
  const normalised = Buffer.from(lic.toString().replace(/\r\n/g, "\n"));
  assert.equal(crypto.createHash("sha256").update(normalised).digest("hex"), "dd471a27eca72488a53e6ea6fbe9392d81aa3f01e950e63fe328affb2ddfa6e3");
  assert.match(lic.toString(), /^MIT License/);
  assert.match(lic.toString(), /Copyright \(c\) 2026 Nate Herk/);
  const readme = read(ROOT, "README.md");
  assert.match(readme, /nateherkai\/scroll-craft/, "README must credit upstream");
});

// ---------------------------------------------------------------- manifests ----
test("manifests are valid JSON with consistent version and licence", () => {
  const market = JSON.parse(read(ROOT, ".claude-plugin", "marketplace.json"));
  const plugin = JSON.parse(read(PLUGIN, ".claude-plugin", "plugin.json"));
  assert.equal(market.plugins[0].version, plugin.version);
  assert.equal(plugin.license, "MIT");
  assert.equal(market.plugins[0].source, "./plugins/nateherk-design", "Claude Code install path must stay stable");
  assert.equal(plugin.name, "nateherk-design");
  assert.equal(frontmatter(read(SKILL, "SKILL.md")).scalars.name, "scroll-craft");
});

// ------------------------------------------------------- tool permissions ----
test("SKILL.md pre-approves only scoped commands, never bare Bash or the spend path", () => {
  const { lists } = frontmatter(read(SKILL, "SKILL.md"));
  const tools = lists["allowed-tools"];
  assert.ok(Array.isArray(tools) && tools.length > 0, "allowed-tools must be a list");
  assert.ok(!tools.includes("Bash"), "bare Bash pre-approves every shell command");
  for (const t of tools.filter((x) => x.startsWith("Bash"))) {
    assert.match(t, /^Bash\((node|bash) "\$\{CLAUDE_SKILL_DIR\}\/scripts\/[a-z-]+\.(mjs|sh)" \*\)$/, `unscoped rule: ${t}`);
  }
  assert.ok(!tools.some((t) => /kie\.mjs/.test(t)), "kie.mjs spends money and must prompt every time");
  assert.ok(!tools.some((t) => /WebFetch|WebSearch|Agent|Task/.test(t)));
});

test("file-writing pre-approval is scoped to scrollcraft/**, never bare Write or Edit", () => {
  const tools = frontmatter(read(SKILL, "SKILL.md")).lists["allowed-tools"];
  assert.ok(!tools.includes("Write"), "bare Write pre-approves writing anywhere");
  assert.ok(!tools.includes("Edit"), "bare Edit pre-approves editing anywhere");
  const writes = tools.filter((t) => /^(Write|Edit|MultiEdit|NotebookEdit)\b/.test(t));
  assert.ok(writes.length > 0, "the skill needs to write its build files without a prompt");
  for (const w of writes) assert.equal(w, "Edit(scrollcraft/**)", `unexpected write rule: ${w}`);
});

// ------------------------------------------------------------ safety rails ----
test("content safety is never hard-coded off, and generation stays optional", () => {
  for (const f of files.filter((f) => /\.(mjs|js|md|sh)$/.test(f))) {
    if (rel(f).startsWith("tests/") || rel(f) === "ROADMAP.md" || rel(f).startsWith("docs/")) continue;
    assert.ok(!/nsfw_checker\s*:\s*false/.test(fs.readFileSync(f, "utf8")), `${rel(f)} hard-codes nsfw_checker:false`);
  }
  const doctor = read(SCRIPTS, "doctor.mjs");
  assert.match(doctor, /"optional", "KIE_AI_API_KEY"/, "the API key must stay an optional doctor check");
});

test("the engine makes no network calls beyond fetching its own clips and has no dynamic code", () => {
  const js = read(SKILL, "engine", "scrollcraft.js");
  assert.equal((js.match(/\bfetch\(/g) || []).length, 1);
  for (const bad of [/\beval\s*\(/, /new Function\s*\(/, /sendBeacon/, /XMLHttpRequest/, /WebSocket/, /document\.write\s*\(/, /document\.cookie/, /localStorage|sessionStorage/]) {
    assert.ok(!bad.test(js), `engine contains ${bad}`);
  }
});

// ------------------------------------------------------------- reproducible ----
test("dependencies are exact-pinned and lockfiles are committed", () => {
  const manifests = [path.join(ROOT, "package.json"), path.join(SKILL, "templates", "build", "package.json")];
  const versions = new Set();
  for (const m of manifests) {
    const j = JSON.parse(fs.readFileSync(m, "utf8"));
    const deps = { ...j.dependencies, ...j.devDependencies };
    assert.ok(Object.keys(deps).length > 0);
    for (const [name, v] of Object.entries(deps)) {
      assert.match(v, /^\d+\.\d+\.\d+$/, `${name}@${v} in ${rel(m)} is not an exact version`);
      if (name === "playwright-core") versions.add(v);
    }
    const lock = JSON.parse(fs.readFileSync(path.join(path.dirname(m), "package-lock.json"), "utf8"));
    assert.equal(lock.lockfileVersion >= 2, true);
    for (const [name, v] of Object.entries(deps)) {
      assert.equal(lock.packages[`node_modules/${name}`]?.version, v, `${name} lock mismatch in ${rel(m)}`);
    }
  }
  assert.equal(versions.size, 1, "root and build template must pin the same playwright-core");
  const ignore = read(ROOT, ".gitignore");
  assert.ok(!/^package-lock\.json$/m.test(ignore), "lockfiles must not be ignored");
  assert.match(ignore, /^\.env$/m);
});

test("the shipped skill has no runtime dependencies", () => {
  assert.ok(!fs.existsSync(path.join(SKILL, "package.json")));
  assert.ok(!fs.existsSync(path.join(PLUGIN, "package.json")));
});

// ------------------------------------------------------------------- CI ----
test("GitHub Actions use least privilege and SHA-pinned actions", () => {
  const wfDir = path.join(ROOT, ".github", "workflows");
  const wfs = fs.readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f));
  assert.ok(wfs.length > 0);
  for (const f of wfs) {
    const y = fs.readFileSync(path.join(wfDir, f), "utf8");
    assert.match(y, /^permissions:\s*\n\s+contents: read/m, `${f} must declare read-only permissions`);
    assert.ok(!/pull_request_target/.test(y), `${f} must not use pull_request_target`);
    for (const m of y.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
      assert.match(m[1], /@[0-9a-f]{40}$/, `${f}: ${m[1]} is not pinned to a commit SHA`);
    }
  }
});

// ---------------------------------------------------------------- syntax ----
test("every script and the engine parse", () => {
  const js = files.filter((f) => /\.(mjs|js)$/.test(f) && !rel(f).startsWith("tests/"));
  assert.ok(js.length >= 8);
  for (const f of js) {
    const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
    assert.equal(r.status, 0, `${rel(f)}: ${r.stderr}`);
  }
});

test("encode.sh parses", (t) => {
  const r = spawnSync("bash", ["-n", path.join(SCRIPTS, "encode.sh")], { encoding: "utf8" });
  if (r.error) return t.skip("bash not available");
  assert.equal(r.status, 0, r.stderr);
});

// ------------------------------------------------------------ no secrets ----
test("no secrets or env files are committed", () => {
  const tracked = spawnSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" });
  const list = tracked.status === 0 ? tracked.stdout.split(/\r?\n/).filter(Boolean) : files.map(rel);
  for (const f of list) {
    assert.ok(!/(^|\/)\.env($|\.(?!example$))/.test(f), `${f} must not be committed`);
    assert.ok(!/\.(pem|key|p12|pfx)$/.test(f), `${f} looks like a key file`);
  }
  const patterns = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bghp_[A-Za-z0-9]{30,}/, /\bsk-[A-Za-z0-9]{32,}/, /KIE_AI_API_KEY\s*=\s*(?!your-key-here)[A-Za-z0-9]{16,}/];
  for (const f of list.filter((f) => /\.(md|mjs|js|json|sh|html|css|ya?ml|env\.example)$/.test(f))) {
    const body = fs.readFileSync(path.join(ROOT, f), "utf8");
    if (f.startsWith("tests/")) continue;
    for (const p of patterns) assert.ok(!p.test(body), `${f} matches secret pattern ${p}`);
  }
});

// ------------------------------------------------------------------ docs ----
test("fork documentation exists", () => {
  for (const f of ["ROADMAP.md", "docs/CHANGES-FROM-UPSTREAM.md"]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  const road = read(ROOT, "ROADMAP.md");
  assert.match(road, /HTML Edition/);
  assert.match(road, /WordPress Edition/);
  assert.match(road, /Acceptance criteria/i);
  assert.match(read(ROOT, "docs", "CHANGES-FROM-UPSTREAM.md"), /75d81f7/);
});
