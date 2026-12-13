// Scene schema v1: the JS reference validator against the shared fixtures.
// The PHP validator is run against the SAME fixtures (tests/php/run.php).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./helpers.mjs";
import { validateScene, validateSceneJson, KEYS, LIMITS } from "../packages/scene-schema/validate.mjs";

const DIR = path.join(ROOT, "packages", "scene-schema");
const load = (kind) => fs.readdirSync(path.join(DIR, "fixtures", kind)).filter((f) => f.endsWith(".json")).sort()
  .map((f) => ({ file: f, ...JSON.parse(fs.readFileSync(path.join(DIR, "fixtures", kind, f), "utf8")) }));

const at = (obj, p) => p.split(".").reduce((o, seg) => {
  const m = seg.match(/^([A-Za-z_]+)\[(\d+)\]$/);
  if (o == null) return undefined;
  return m ? (o[m[1]] || [])[Number(m[2])] : o[seg];
}, obj);
const pairs = (errs) => errs.map((e) => `${e.path}|${e.code}`).sort();

for (const f of load("valid")) {
  test(`valid fixture: ${f.name}`, () => {
    const r = validateScene(structuredClone(f.input));
    assert.deepEqual(r.errors, [], JSON.stringify(r.errors));
    assert.equal(r.ok, true);
    for (const [p, want] of Object.entries(f.expect.values)) assert.deepEqual(at(r.scene, p), want, p);
  });
}
for (const f of load("invalid")) {
  test(`invalid fixture: ${f.name}`, () => {
    const r = validateScene(structuredClone(f.input));
    assert.equal(r.ok, false);
    assert.equal(r.scene, null);
    assert.deepEqual(pairs(r.errors), pairs(f.expect.errors));
    for (const e of r.errors) assert.ok(e.message && typeof e.message === "string");
  });
}

test("the fixture set covers every error code the validator can produce", () => {
  const seen = new Set(load("invalid").flatMap((f) => f.expect.errors.map((e) => e.code)));
  for (const c of ["type", "required", "unknown_key", "unsupported_feature", "enum", "range", "length", "format", "not_allowed", "too_many", "too_large", "markup_not_allowed"]) assert.ok(seen.has(c), `no fixture for ${c}`);
});

test("the JSON Schema file and the validator agree on property names and limits", () => {
  const s = JSON.parse(fs.readFileSync(path.join(DIR, "scene.schema.json"), "utf8"));
  assert.deepEqual(Object.keys(s.properties).sort(), [...KEYS.root].sort());
  assert.deepEqual(Object.keys(s.properties.background.properties).sort(), [...KEYS.background].sort());
  assert.deepEqual(Object.keys(s.properties.palette.properties).sort(), [...KEYS.palette].sort());
  assert.deepEqual(Object.keys(s.properties.layers.items.properties).sort(), [...KEYS.layer].sort());
  assert.equal(s.properties.layers.maxItems, LIMITS.maxLayers);
  assert.equal(s.properties.span.minimum, LIMITS.spanMin);
  assert.equal(s.properties.span.maximum, LIMITS.spanMax);
  assert.equal(s.properties.layers.items.properties.text.maxLength, LIMITS.textMax);
});

test("validateSceneJson: bad JSON, oversize and prototype pollution attempts", () => {
  assert.equal(validateSceneJson("{nope").errors[0].code, "type");
  assert.equal(validateSceneJson("x".repeat(LIMITS.maxJsonChars * 2 + 1)).errors[0].code, "too_large");
  const r = validateSceneJson('{"version":1,"layers":[{"type":"text","text":"x"}],"__proto__":{"polluted":1}}');
  assert.equal(r.ok, false);
  assert.equal(({}).polluted, undefined, "Object.prototype must not be polluted");
});

test("validator never mutates its input and never returns input objects", () => {
  const input = { version: 1, layers: [{ type: "text", text: "x" }] };
  const copy = structuredClone(input);
  const r = validateScene(input);
  assert.deepEqual(input, copy);
  assert.notEqual(r.scene.layers[0], input.layers[0]);
});

test("non-finite and non-number values are rejected", () => {
  for (const bad of [NaN, Infinity, -Infinity, "3", null, true, [], {}]) {
    const r = validateScene({ version: 1, span: bad, layers: [{ type: "text", text: "x" }] });
    assert.equal(r.ok, false, String(bad));
  }
});
