import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { SCRIPTS, tmp } from "./helpers.mjs";

const { resolveWorkspace, ensure } = await import(pathToFileURL(path.join(SCRIPTS, "workspace.mjs")).href);
const clean = () => { delete process.env.SCROLLCRAFT_HOME; };

test("SCROLLCRAFT_HOME wins", () => {
  const d = tmp();
  process.env.SCROLLCRAFT_HOME = path.join(d, "ws");
  try { assert.equal(resolveWorkspace(d).via, "SCROLLCRAFT_HOME"); } finally { clean(); }
});

test(".scrollcraft.json is found walking up, relative to the file", () => {
  clean();
  const d = tmp(); const deep = path.join(d, "a", "b"); fs.mkdirSync(deep, { recursive: true });
  fs.writeFileSync(path.join(d, ".scrollcraft.json"), JSON.stringify({ workspace: "builds-here" }));
  const r = resolveWorkspace(deep);
  assert.equal(r.root, path.join(d, "builds-here"));
});

test("invalid .scrollcraft.json is an error, not a silent fallback", () => {
  clean();
  const d = tmp(); fs.writeFileSync(path.join(d, ".scrollcraft.json"), "{nope");
  assert.throws(() => resolveWorkspace(d), /not valid JSON/);
});

test("falls back to <git root>/scrollcraft, and ensure() seeds an empty registry once", () => {
  clean();
  const d = tmp(); fs.mkdirSync(path.join(d, ".git")); const sub = path.join(d, "src"); fs.mkdirSync(sub);
  const p = ensure(sub);
  assert.equal(p.workspace, path.join(d, "scrollcraft"));
  assert.ok(p.seeded && fs.existsSync(p.fingerprints));
  fs.appendFileSync(p.fingerprints, "\nmine\n");
  assert.equal(ensure(sub).seeded, false);
  assert.match(fs.readFileSync(p.fingerprints, "utf8"), /mine/);
});
