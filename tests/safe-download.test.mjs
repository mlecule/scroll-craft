import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { SCRIPTS, tmp } from "./helpers.mjs";

const { safeDownload } = await import(pathToFileURL(path.join(SCRIPTS, "lib", "safe-download.mjs")).href);
const hosts = ["kie.ai"];
const body = (n) => new Response(new Uint8Array(n).fill(7), { status: 200, headers: { "content-length": String(n) } });
const dir = tmp("sc-dl-");

test("downloads from an allowlisted host", async () => {
  const out = path.join(dir, "a.png");
  await safeDownload("https://files.kie.ai/a.png", out, { allowedHosts: hosts, fetchImpl: async () => body(10) });
  assert.equal(fs.statSync(out).size, 10);
});

test("refuses disallowed hosts and schemes before any request is made", async () => {
  let called = 0;
  const f = async () => { called++; return body(1); };
  for (const u of ["https://evil.example/a.png", "http://files.kie.ai/a.png", "https://127.0.0.1/a.png"]) {
    await assert.rejects(safeDownload(u, path.join(dir, "x.png"), { allowedHosts: hosts, fetchImpl: f }), undefined, u);
  }
  assert.equal(called, 0);
});

test("re-validates every redirect hop", async () => {
  const f = async (u) => u.includes("files.kie.ai")
    ? new Response(null, { status: 302, headers: { location: "https://evil.example/steal.png" } })
    : body(5);
  await assert.rejects(safeDownload("https://files.kie.ai/a.png", path.join(dir, "r.png"), { allowedHosts: hosts, fetchImpl: f }), /allowlist/);
  assert.equal(fs.existsSync(path.join(dir, "r.png")), false);
});

test("follows a safe redirect, but not forever", async () => {
  let n = 0;
  const ok = async () => (n++ === 0 ? new Response(null, { status: 301, headers: { location: "/b.png" } }) : body(4));
  await safeDownload("https://files.kie.ai/a.png", path.join(dir, "ok.png"), { allowedHosts: hosts, fetchImpl: ok });
  const loop = async () => new Response(null, { status: 302, headers: { location: "/again.png" } });
  await assert.rejects(safeDownload("https://files.kie.ai/a.png", path.join(dir, "l.png"), { allowedHosts: hosts, fetchImpl: loop }), /redirects/);
});

test("enforces the size cap on declared and undeclared sizes, leaving no partial file", async () => {
  const big = path.join(dir, "big.mp4");
  await assert.rejects(safeDownload("https://files.kie.ai/b.mp4", big, { allowedHosts: hosts, maxBytes: 5, fetchImpl: async () => body(100) }), /cap/);
  const sneaky = async () => new Response(new Uint8Array(100), { status: 200 });   // no content-length
  await assert.rejects(safeDownload("https://files.kie.ai/b.mp4", big, { allowedHosts: hosts, maxBytes: 5, fetchImpl: sneaky }), /cap/);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith("big.mp4")), []);
});

test("only writes media extensions", async () => {
  for (const name of ["x.sh", "x.js", "x.html", "x.exe", "x", "x.png.exe"]) {
    await assert.rejects(safeDownload("https://files.kie.ai/a.png", path.join(dir, name), { allowedHosts: hosts, fetchImpl: async () => body(1) }), /extension/, name);
  }
});

test("HTTP errors are reported", async () => {
  await assert.rejects(safeDownload("https://files.kie.ai/a.png", path.join(dir, "e.png"), { allowedHosts: hosts, fetchImpl: async () => new Response("no", { status: 404 }) }), /404/);
});
