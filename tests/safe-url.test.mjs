import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { SCRIPTS } from "./helpers.mjs";

const { validateRemoteUrl, assertLocalTarget, downloadHosts, DEFAULT_DOWNLOAD_HOSTS, hostMatches } =
  await import(pathToFileURL(path.join(SCRIPTS, "lib", "safe-url.mjs")).href);

const hosts = DEFAULT_DOWNLOAD_HOSTS;

test("accepts https URLs on allowlisted hosts and their subdomains", () => {
  assert.ok(validateRemoteUrl("https://kie.ai/a.png", { allowedHosts: hosts }));
  assert.ok(validateRemoteUrl("https://cdn.kie.ai/a.png", { allowedHosts: hosts }));
  assert.ok(validateRemoteUrl("https://x.redpandaai.co/f.mp4?sig=1", { allowedHosts: hosts }));
});

test("rejects everything that is not a plain https public host", () => {
  const bad = [
    "http://kie.ai/a.png", "ftp://kie.ai/a.png", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x",
    "https://user:pw@kie.ai/a.png", "https://kie.ai:8443/a.png",
    "https://127.0.0.1/a.png", "https://[::1]/a.png", "https://169.254.169.254/latest/meta-data", "https://2130706433/a",
    "https://0x7f000001/a", "https://localhost/a.png", "https://intranet/a.png", "https://nas.local/a.png", "https://db.internal/a",
    "not a url", "",
  ];
  for (const u of bad) assert.throws(() => validateRemoteUrl(u, { allowedHosts: null }), undefined, u);
});

test("allowlist is enforced and lookalike hosts are rejected", () => {
  for (const u of ["https://evil.example/a.png", "https://kie.ai.evil.example/a.png", "https://notkie.ai/a.png", "https://evilkie.ai/a.png"]) {
    assert.throws(() => validateRemoteUrl(u, { allowedHosts: hosts }), /allowlist/, u);
  }
  assert.equal(hostMatches("KIE.AI.", ["kie.ai"]), true);
});

test("SCROLLCRAFT_DOWNLOAD_HOSTS extends the list and is itself validated", () => {
  assert.ok(downloadHosts({ SCROLLCRAFT_DOWNLOAD_HOSTS: "cdn.example.com, .files.example.org" }).includes("files.example.org"));
  assert.throws(() => downloadHosts({ SCROLLCRAFT_DOWNLOAD_HOSTS: "http://evil" }));
  assert.throws(() => downloadHosts({ SCROLLCRAFT_DOWNLOAD_HOSTS: "localhost" }));
});

test("verification browser targets stay local unless opted out", () => {
  for (const u of ["http://localhost:4500", "http://127.0.0.1:4500/x", "http://[::1]:4500", "https://app.localhost"]) {
    assert.ok(assertLocalTarget(u), u);
  }
  for (const u of ["https://example.com", "http://192.168.1.5:4500", "http://169.254.169.254/"]) {
    assert.throws(() => assertLocalTarget(u), /--allow-remote/, u);
    assert.ok(assertLocalTarget(u, { allowRemote: true }));
  }
  for (const u of ["file:///etc/passwd", "javascript:1", "chrome://settings", "nonsense"]) {
    assert.throws(() => assertLocalTarget(u, { allowRemote: true }), undefined, u);
  }
});
