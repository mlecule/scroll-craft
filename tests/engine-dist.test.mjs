// Engine distribution: reproducible local package, per-edition manifests, version consistency, drift detection.
// REAL: every mutation below happens in a temp copy of the needed files; the working tree is never modified.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { ROOT, tmp } from "./helpers.mjs";
import { check, build, versionProblems, sourceDeclared, enginePackage, sha256, SKILL_ENGINE, WP_ENGINE, MANIFEST_NAME } from "../packages/engine/engine.mjs";
import { buildTarball, verifyTarball, readTar, writeTar, gzipFixed } from "../tools/engine-dist.mjs";

const NEEDED = ["packages/engine", "LICENSE", SKILL_ENGINE, WP_ENGINE, "wordpress/scroll-craft-wp/scroll-craft-wp.php"];
const lf = (s) => s.replace(/\r\n/g, "\n");

/** A temp copy of just the files the engine tooling reads. If the working tree's source has not declared the
 *  version literals yet (the engine rewrite lands separately) the copy gets them, so the mechanics are still tested;
 *  the "real tree is consistent" test below is what fails until the source declares them. */
function repoCopy() {
  const dir = tmp("engine-dist-");
  for (const rel of NEEDED) {
    const from = path.join(ROOT, rel);
    if (!fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.cpSync(from, path.join(dir, rel), { recursive: true });
  }
  const decl = sourceDeclared(dir);
  if (decl.version === null || decl.apiVersion === null) {
    const f = path.join(dir, "packages/engine/src/scrollcraft.js");
    fs.appendFileSync(f, `\nglobal.ScrollCraft = { version: '${enginePackage(dir).version}', apiVersion: 1 };\n`);
  }
  build(dir);
  return dir;
}
const manifestOf = (dir, engineDir) => JSON.parse(fs.readFileSync(path.join(dir, engineDir, MANIFEST_NAME), "utf8"));

test("the real tree: package.json version equals the literal in src/scrollcraft.js, and the package stays private", () => {
  assert.deepEqual(versionProblems(ROOT), []);
  assert.equal(enginePackage(ROOT).private, true);
  assert.equal(enginePackage(ROOT).name, "@scroll-craft/engine");
});

test("scene schema range in package.json matches the PHP validator", () => {
  const php = fs.readFileSync(path.join(ROOT, "wordpress/scroll-craft-wp/includes/class-scene.php"), "utf8");
  const supported = /SUPPORTED_VERSIONS\s*=\s*array\(([^)]*)\)/.exec(php)[1].split(",").map((x) => Number(x.trim()));
  const s = enginePackage(ROOT).scrollCraft.sceneSchema;
  assert.equal(s.min, Math.min(...supported), "sceneSchema.min must be the oldest scene version the validator accepts");
  assert.equal(s.max, Math.max(...supported), "sceneSchema.max must be the newest scene version the validator accepts");
});

test("manifests: both editions list every file with matching size and sha256, version and apiVersion agree", () => {
  const dir = repoCopy();
  const pkg = enginePackage(dir);
  const decl = sourceDeclared(dir);
  for (const [engineDir, edition, must] of [[SKILL_ENGINE, "html", ["scrollcraft.js", "scrollcraft.css"]], [WP_ENGINE, "wordpress", ["scrollcraft.js", "scrollcraft.scoped.css", "LICENSE-ENGINE-MIT.txt"]]]) {
    const m = manifestOf(dir, engineDir);
    assert.equal(m.name, "@scroll-craft/engine");
    assert.equal(m.version, pkg.version);
    assert.equal(m.apiVersion, decl.apiVersion);
    assert.equal(m.edition, edition);
    assert.deepEqual(m.sceneSchema, pkg.scrollCraft.sceneSchema);
    assert.deepEqual(m.files.map((f) => f.path), [...m.files.map((f) => f.path)].sort(), "entries sorted");
    for (const need of must) assert.ok(m.files.some((f) => f.path === need), `${edition} manifest lacks ${need}`);
    assert.ok(!m.files.some((f) => f.path === MANIFEST_NAME), "a manifest does not list itself");
    for (const f of m.files) {
      const body = lf(fs.readFileSync(path.join(dir, engineDir, f.path), "utf8")); // sizes and hashes are of the LF form (autocrlf checkouts)
      assert.equal(Buffer.byteLength(body), f.bytes, `size ${f.path}`);
      assert.equal(sha256(body), f.sha256, `sha256 ${f.path}`);
    }
    // every file in the directory (but the manifest) is listed
    const onDisk = fs.readdirSync(path.join(dir, engineDir)).filter((n) => n !== MANIFEST_NAME).sort();
    assert.deepEqual(m.files.map((f) => f.path), onDisk);
    // deterministic: no timestamps or commit ids anywhere
    assert.ok(!/\d{4}-\d\d-\d\d|commit|"date"/i.test(JSON.stringify(m)), "manifest must not carry dates or commit ids");
  }
  // the same JS file in both editions
  const a = manifestOf(dir, SKILL_ENGINE).files.find((f) => f.path === "scrollcraft.js");
  const b = manifestOf(dir, WP_ENGINE).files.find((f) => f.path === "scrollcraft.js");
  assert.equal(a.sha256, b.sha256);
});

test("manifests are rebuilt identically (second build writes nothing) and ignore CRLF checkouts", () => {
  const dir = repoCopy();
  assert.deepEqual(build(dir), [], "a second build is a no-op");
  const before = fs.readFileSync(path.join(dir, WP_ENGINE, MANIFEST_NAME));
  for (const f of ["scrollcraft.js", "scrollcraft.scoped.css", MANIFEST_NAME]) {
    const p = path.join(dir, WP_ENGINE, f);
    fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/\n/g, "\r\n"));
  }
  assert.deepEqual(check(dir), [], "CRLF is not drift");
  build(dir);
  assert.deepEqual(check(dir), []);
  assert.ok(before.length > 0);
});

test("drift detection: altered copy, altered manifest hash, missing manifest, stale version", () => {
  const dir = repoCopy();
  assert.deepEqual(check(dir), []);
  const edit = (rel, fn) => { const f = path.join(dir, rel); const o = fs.readFileSync(f); fs.writeFileSync(f, fn(o.toString("utf8"))); return () => fs.writeFileSync(f, o); };

  let undo = edit(`${WP_ENGINE}/scrollcraft.js`, (s) => s + "\n// tampered\n");
  assert.ok(check(dir).some((p) => p === `drifted: ${WP_ENGINE}/scrollcraft.js`));
  undo();
  undo = edit(`${SKILL_ENGINE}/scrollcraft.css`, (s) => s.replace(/\S/, "X"));
  assert.ok(check(dir).some((p) => p.startsWith("drifted:") && p.endsWith("scrollcraft.css")));
  undo();
  undo = edit(`${SKILL_ENGINE}/${MANIFEST_NAME}`, (s) => s.replace(/"sha256": "([0-9a-f])/, (_, c) => `"sha256": "${c === "0" ? "1" : "0"}`));
  assert.ok(check(dir).some((p) => p === `drifted: ${SKILL_ENGINE}/${MANIFEST_NAME}`));
  undo();
  fs.rmSync(path.join(dir, WP_ENGINE, MANIFEST_NAME));
  assert.ok(check(dir).includes(`missing: ${WP_ENGINE}/${MANIFEST_NAME}`));
  build(dir);
  assert.deepEqual(check(dir), []);

  // the source changing without a rebuild is drift in both editions
  edit("packages/engine/src/scrollcraft.js", (s) => s + "\n/* new behaviour */\n");
  const p = check(dir);
  assert.ok(p.some((x) => x.includes(SKILL_ENGINE)) && p.some((x) => x.includes(WP_ENGINE)), p.join("\n"));
});

test("version consistency: a version bump on one side only is an error with a clear message", () => {
  const dir = repoCopy();
  const pj = path.join(dir, "packages/engine/package.json");
  const j = JSON.parse(fs.readFileSync(pj, "utf8"));
  fs.writeFileSync(pj, JSON.stringify({ ...j, version: "9.9.9" }, null, 2));
  const p = versionProblems(dir);
  assert.equal(p.length, 1);
  assert.match(p[0], new RegExp(`engine version mismatch: src/scrollcraft\\.js says ${j.version.replace(/\./g, "\\.")}, packages/engine/package\\.json says 9\\.9\\.9`));
  assert.ok(check(dir).length >= 1);
  assert.throws(() => build(dir), /inconsistent/);
  fs.writeFileSync(pj, JSON.stringify({ ...j, private: false }, null, 2));
  assert.ok(versionProblems(dir).some((x) => /private/.test(x)));
  fs.writeFileSync(pj, JSON.stringify({ ...j, version: "not-a-version" }, null, 2));
  assert.ok(versionProblems(dir).some((x) => /not semver/.test(x)));
});

test("engine.mjs check exits 1 on drift and 0 when clean (CLI)", () => {
  const dir = repoCopy();
  const script = path.join(ROOT, "packages/engine/engine.mjs");
  // The CLI always works on the repository that contains the script, so run a copy of the script inside the temp repo.
  fs.copyFileSync(script, path.join(dir, "packages/engine/engine.mjs"));
  fs.copyFileSync(path.join(ROOT, "packages/engine/scope-css.mjs"), path.join(dir, "packages/engine/scope-css.mjs"));
  const run = () => spawnSync(process.execPath, [path.join(dir, "packages/engine/engine.mjs"), "check"], { encoding: "utf8" });
  assert.equal(run().status, 0, run().stderr);
  fs.appendFileSync(path.join(dir, WP_ENGINE, "scrollcraft.scoped.css"), "\n/* x */\n");
  const r = run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /drifted: .*scrollcraft\.scoped\.css/);
});

test("tarball: two builds give identical bytes, via the library and via the CLI", () => {
  const dir = repoCopy();
  const a = buildTarball(dir), b = buildTarball(dir);
  assert.ok(a.buffer.equals(b.buffer));
  assert.equal(a.name, `scroll-craft-engine-${enginePackage(dir).version}.tgz`);
  const script = path.join(ROOT, "tools/engine-dist.mjs");
  const o1 = tmp("dist-a-"), o2 = tmp("dist-b-");
  for (const o of [o1, o2]) { const r = spawnSync(process.execPath, [script, "--repo", dir, "--out", o], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); }
  assert.ok(fs.readFileSync(path.join(o1, a.name)).equals(fs.readFileSync(path.join(o2, a.name))));
  assert.ok(fs.readFileSync(path.join(o1, a.name)).equals(a.buffer));
  const sums = fs.readFileSync(path.join(o1, "SHA256SUMS"), "utf8");
  assert.equal(sums, `${sha256(a.buffer)}  ${a.name}\n`);
  assert.equal(sums, fs.readFileSync(path.join(o2, "SHA256SUMS"), "utf8"));
});

test("tarball: canonical entries (sorted, uid/gid 0, fixed mtime), valid gzip, manifest matches, tamper is caught", () => {
  const dir = repoCopy();
  const t = buildTarball(dir);
  assert.deepEqual(verifyTarball(t.buffer), []);
  const tar = readTar(zlib.gunzipSync(t.buffer)); // gunzip verifies the CRC and length trailer
  const names = tar.map((e) => e.name);
  assert.deepEqual(names, [...names].sort());
  assert.ok(names.every((n) => n.startsWith("package/")));
  for (const need of ["package/package.json", "package/src/scrollcraft.js", "package/src/scrollcraft.css", "package/dist/scrollcraft.scoped.css", "package/engine-manifest.json", "package/LICENSE", "package/README.md"]) assert.ok(names.includes(need), need);
  for (const e of tar) { assert.equal(e.uid, 0); assert.equal(e.gid, 0); assert.equal(e.mtime, Date.UTC(2026, 0, 1) / 1000); assert.equal(e.mode, 0o644); }
  // fixed gzip header: no mtime, OS unix (zlib's own header would vary by platform)
  assert.deepEqual([...t.buffer.subarray(0, 10)], [0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 2, 3]);
  // contents equal the generated edition copy
  const js = tar.find((e) => e.name === "package/src/scrollcraft.js").data.toString("utf8");
  assert.equal(js, lf(fs.readFileSync(path.join(dir, WP_ENGINE, "scrollcraft.js"), "utf8")));
  // the package manifest agrees with the edition manifests on version and the JS hash
  const pm = JSON.parse(tar.find((e) => e.name === "package/engine-manifest.json").data.toString("utf8"));
  assert.equal(pm.edition, "package");
  assert.equal(pm.version, manifestOf(dir, WP_ENGINE).version);
  assert.equal(pm.files.find((f) => f.path === "src/scrollcraft.js").sha256, manifestOf(dir, WP_ENGINE).files.find((f) => f.path === "scrollcraft.js").sha256);
  // tamper: change one file's bytes inside the archive
  const forged = readTar(zlib.gunzipSync(t.buffer)).map((e) => ({ name: e.name, data: e.name === "package/src/scrollcraft.js" ? Buffer.concat([e.data, Buffer.from("//x")]) : e.data }));
  const bad = verifyTarball(gzipFixed(writeTar(forged)));
  assert.ok(bad.some((p) => /sha256 mismatch: src\/scrollcraft\.js/.test(p)), bad.join("\n"));
  // a system tar (when present) can list it too
  const r = spawnSync("tar", ["-tzf", "-"], { input: t.buffer, encoding: "utf8" });
  if (!r.error && r.status === 0) assert.match(r.stdout, /package\/src\/scrollcraft\.js/);
});

test("the WordPress ZIP carries engine-manifest.json unchanged, and it still matches the engine files inside the ZIP", async () => {
  const dir = repoCopy();
  const plugin = path.join(dir, "wordpress", "scroll-craft-wp");
  // the ZIP builder needs the whole plugin (version header, block.json, ...): take the real one, with this copy's engine dir
  const tmpPlugin = tmp("zip-plugin-");
  fs.cpSync(path.join(ROOT, "wordpress", "scroll-craft-wp"), tmpPlugin, { recursive: true });
  fs.cpSync(path.join(plugin, "assets", "engine"), path.join(tmpPlugin, "assets", "engine"), { recursive: true });
  const out = tmp("zip-out-");
  const r = spawnSync(process.execPath, [path.join(ROOT, "tools/build-wp-zip.mjs"), "--src", tmpPlugin, "--out", out], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const { readZip } = await import("../tools/zip-lib.mjs");
  const entries = readZip(fs.readFileSync(path.join(out, fs.readdirSync(out)[0])));
  const by = Object.fromEntries(entries.map((e) => [e.name, e.data]));
  const m = JSON.parse(by["scroll-craft-wp/assets/engine/engine-manifest.json"].toString("utf8"));
  assert.equal(m.edition, "wordpress");
  for (const f of m.files) {
    const d = by["scroll-craft-wp/assets/engine/" + f.path];
    assert.ok(d, "ZIP lacks " + f.path);
    assert.equal(d.length, f.bytes);
    assert.equal(sha256(d.toString("utf8")), f.sha256, "ZIP copy of " + f.path + " differs from the manifest");
  }
});
