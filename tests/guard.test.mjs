// Off-origin request guard (scripts/lib/request-guard.mjs) and the hardened device-diag page.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ROOT, SKILL, SCRIPTS, read, tmp } from "./helpers.mjs";
import { SKIP, CHROME, launch, serve, settle } from "./support/browser.mjs";

const { createRequestPolicy, parseAllowOrigins, flagValues, newGuardedPage } = await import(pathToFileURL(path.join(SCRIPTS, "lib", "request-guard.mjs")).href);

test("policy: target origin and local-only schemes pass, everything else is refused", () => {
  const p = createRequestPolicy({ target: "http://localhost:4500/page" });
  for (const ok of ["http://localhost:4500/x.js", "data:image/png;base64,AA", "blob:http://localhost:4500/uuid", "about:blank"]) assert.equal(p.isAllowed(ok), true, ok);
  for (const no of ["http://localhost:4501/x", "https://localhost:4500/x", "http://evil.example/x", "https://fonts.gstatic.com/a.woff2", "ftp://localhost/x", "ws://localhost:4500/s", "file:///etc/passwd", "not a url"]) assert.equal(p.isAllowed(no), false, no);
});

test("policy: only explicitly approved origins are added", () => {
  const p = createRequestPolicy({ target: "http://localhost:4500/", allowOrigins: ["https://fonts.gstatic.com"] });
  assert.equal(p.isAllowed("https://fonts.gstatic.com/s/x.woff2"), true);
  assert.equal(p.isAllowed("https://fonts.googleapis.com/css"), false, "a sibling host is a different origin");
  assert.equal(p.isAllowed("http://fonts.gstatic.com/s/x.woff2"), false, "scheme is part of the origin");
});

test("--allow-origin values must be bare http(s) origins", () => {
  assert.deepEqual([...parseAllowOrigins(["https://a.example", "https://a.example"])], ["https://a.example"]);
  for (const bad of ["a.example", "https://a.example/path", "https://a.example/?q=1", "https://u:p@a.example", "javascript:alert(1)", "ftp://a.example"]) {
    assert.throws(() => parseAllowOrigins([bad]), /allow-origin/, bad);
  }
  assert.deepEqual(flagValues(["--allow-origin", "https://a.example", "--x", "--allow-origin", "https://b.example"], "--allow-origin"), ["https://a.example", "https://b.example"]);
});

function run(args, env = {}) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, SCROLLCRAFT_CHROME: CHROME, ...env } });
    let stdout = "", stderr = ""; c.stdout.on("data", (d) => (stdout += d)); c.stderr.on("data", (d) => (stderr += d));
    const t = setTimeout(() => c.kill(), 100000);
    c.on("close", (status) => { clearTimeout(t); resolve({ status, stdout, stderr }); });
  });
}

test("shoot.mjs blocks an off-origin request, and loads it only when approved", { skip: SKIP, timeout: 200000 }, async () => {
  // A second server on another port plays "the internet". It records every hit.
  const hits = [];
  const external = http.createServer((req, res) => { hits.push(req.url); res.writeHead(200, { "Content-Type": "image/gif" }).end(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64")); });
  await new Promise((r) => external.listen(0, "127.0.0.1", r));
  const extOrigin = `http://127.0.0.1:${external.address().port}`;
  const page = `<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="/scrollcraft.css"></head><body>
<section data-sc-act="pin" data-sc-span="2"><div class="sc-stage"><div class="sc-copy"><h1 data-sc-cue="0.05">Hi</h1></div></div></section>
<img alt="" width="1" height="1" src="${extOrigin}/tracker.gif">
<script src="/scrollcraft.js"></script><script>ScrollCraft.mount(document.body);</script></body></html>`;
  const site = await serve({ "/index.html": page, "/scrollcraft.css": read(SKILL, "engine", "scrollcraft.css"), "/scrollcraft.js": read(SKILL, "engine", "scrollcraft.js") });
  try {
    const out1 = tmp("sc-guard-1-");
    const r1 = await run([path.join(SCRIPTS, "shoot.mjs"), "--url", site.url + "/", "--out", out1, "--per-act", "1"]);
    const rep1 = JSON.parse(fs.readFileSync(path.join(out1, "report.json"), "utf8"));
    assert.equal(hits.length, 0, `the external server was contacted: ${hits}`);
    assert.equal(rep1.blocked.length, 1, r1.stdout + r1.stderr);
    assert.match(rep1.blocked[0].url, /tracker\.gif$/);
    assert.match(r1.stdout, /BLOCKED off-origin requests/);

    const out2 = tmp("sc-guard-2-");
    await run([path.join(SCRIPTS, "shoot.mjs"), "--url", site.url + "/", "--out", out2, "--per-act", "1", "--allow-origin", extOrigin]);
    const rep2 = JSON.parse(fs.readFileSync(path.join(out2, "report.json"), "utf8"));
    assert.ok(hits.length >= 1, "approved origin should have been contacted");
    assert.equal(rep2.blocked.length, 0);
  } finally { await site.close(); await new Promise((r) => external.close(r)); }
});

// ------------------------------------------------------------- redirects ----
// Regression: Playwright routing only sees the first request of a redirect chain.
// With route.continue() an APPROVED origin could 302 the browser to any host.
async function twoServers() {
  const hitsB = [];
  const B = http.createServer((q, r) => { hitsB.push(q.url); r.writeHead(200, { "Content-Type": "image/gif" }).end(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64")); });
  await new Promise((r) => B.listen(0, "127.0.0.1", r));
  const bo = `http://127.0.0.1:${B.address().port}`;
  const A = http.createServer((q, r) => {
    const u = q.url;
    if (u.startsWith("/to-b")) return r.writeHead(302, { Location: bo + "/via-redirect.gif" }).end();
    if (u.startsWith("/hop1")) return r.writeHead(301, { Location: "/hop2.gif" }).end();      // same-origin hop, then off-origin
    if (u.startsWith("/hop2")) return r.writeHead(307, { Location: bo + "/via-two-hops.gif" }).end();
    if (u.startsWith("/same-origin-redirect")) return r.writeHead(302, { Location: "/ok.gif" }).end();
    if (u.startsWith("/ok.gif")) return r.writeHead(200, { "Content-Type": "image/gif" }).end(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"));
    if (u.startsWith("/dir")) return u === "/dir" ? r.writeHead(301, { Location: "/dir/" }).end() : r.writeHead(200, { "Content-Type": "text/html" }).end('<!doctype html><p id="ok">dir ok</p>');
    r.writeHead(200, { "Content-Type": "text/html" }).end(`<!doctype html><img id="a" src="/to-b.gif"><img id="b" src="/hop1.gif"><img id="c" src="/same-origin-redirect.gif">`);
  });
  await new Promise((r) => A.listen(0, "127.0.0.1", r));
  return { ao: `http://127.0.0.1:${A.address().port}`, bo, hitsB, close: () => Promise.all([new Promise((r) => A.close(r)), new Promise((r) => B.close(r))]) };
}

test("redirect from an approved origin to an unapproved one is blocked (single and multi-hop); same-origin redirects still work", { skip: SKIP, timeout: 90000 }, async () => {
  const s = await twoServers();
  const b = await launch();
  try {
    const blocked = [];
    const page = await newGuardedPage(b, {}, createRequestPolicy({ target: s.ao + "/" }), blocked);
    await page.goto(s.ao + "/"); await settle(page, 500);
    assert.deepEqual(s.hitsB, [], "the unapproved origin must never be contacted, including through redirects");
    assert.ok(blocked.some((x) => /via-redirect\.gif/.test(x.url)), "single-hop redirect recorded as blocked");
    assert.ok(blocked.some((x) => /via-two-hops\.gif/.test(x.url)), "multi-hop redirect recorded as blocked");
    assert.ok(blocked.every((x) => x.reason), "each blocked entry says why");
    // a legitimate same-origin redirect (asset, and a directory slash redirect for a document) keeps working
    assert.equal(await page.evaluate(() => document.getElementById("c").naturalWidth), 1);
    await page.goto(s.ao + "/dir"); await settle(page, 100);
    assert.equal(await page.evaluate(() => document.getElementById("ok") && document.getElementById("ok").textContent), "dir ok");
  } finally { await b.close(); await s.close(); }
});

test("an explicitly approved origin may be reached through a redirect", { skip: SKIP, timeout: 90000 }, async () => {
  const s = await twoServers();
  const b = await launch();
  try {
    const blocked = [];
    const page = await newGuardedPage(b, {}, createRequestPolicy({ target: s.ao + "/", allowOrigins: [s.bo] }), blocked);
    await page.goto(s.ao + "/"); await settle(page, 500);
    assert.ok(s.hitsB.length >= 1, "approved origin should have been reached via the redirect");
    assert.deepEqual(blocked, []);
  } finally { await b.close(); await s.close(); }
});

test("a redirect with a malformed or missing Location fails closed", { skip: SKIP, timeout: 60000 }, async () => {
  const A = http.createServer((q, r) => q.url.startsWith("/bad") ? r.writeHead(302).end() : r.writeHead(200, { "Content-Type": "text/html" }).end('<!doctype html><img src="/bad.gif">'));
  await new Promise((r) => A.listen(0, "127.0.0.1", r));
  const ao = `http://127.0.0.1:${A.address().port}`;
  const b = await launch();
  try {
    const blocked = [];
    const page = await newGuardedPage(b, {}, createRequestPolicy({ target: ao + "/" }), blocked);
    await page.goto(ao + "/"); await settle(page, 300);
    assert.ok(blocked.some((x) => /bad\.gif/.test(x.url)));
  } finally { await b.close(); await new Promise((r) => A.close(r)); }
});

test("shoot.mjs rejects a malformed --allow-origin before launching a browser", { skip: SKIP }, async () => {
  const r = await run([path.join(SCRIPTS, "shoot.mjs"), "--url", "http://127.0.0.1:1/", "--out", tmp("sc-guard-3-"), "--allow-origin", "fonts.gstatic.com"]);
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /allow-origin/);
});

// ------------------------------------------------------------- device-diag ----
const DIAG = path.join(SKILL, "references", "device-diag.html");

test("device-diag.html: strict CSP, no innerHTML, no outbound references", () => {
  const html = fs.readFileSync(DIAG, "utf8");
  const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || "";
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'self'/);
  assert.match(csp, /form-action 'none'/);
  assert.ok(!/unsafe-eval/.test(csp));
  const code = html.replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(code), "string-to-HTML sinks are not allowed");
  assert.ok(!/\b(?:src|href|action)=["']https?:\/\//i.test(html), "no absolute external URLs");
  assert.match(html, /name="referrer" content="no-referrer"/);
});

test("device-diag.html runs under its own CSP with no page errors and builds its three cells", { skip: SKIP, timeout: 60000 }, async () => {
  const b = await launch();
  const html = fs.readFileSync(DIAG, "utf8");
  const site = await serve({ "/index.html": html });
  const evilHtml = html.replace("'assets/01-suspect-m.mp4'", "'http://evil.example/x.mp4'");
  assert.notEqual(evilHtml, html, "fixture edit did not apply");
  const evilSite = await serve({ "/index.html": evilHtml });
  try {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
    const requested = []; p.on("request", (r) => requested.push(r.url()));
    await p.goto(site.url + "/"); await settle(p, 400);
    assert.equal(await p.evaluate(() => document.querySelectorAll(".cell").length), 3);
    assert.deepEqual(errs, [], "page errors (404 for the placeholder clips is expected and is not a page error)");

    await p.goto(evilSite.url + "/"); await settle(p, 400);
    assert.ok(!requested.some((u) => /evil\.example/.test(u)), "a cross-origin clip URL must never be requested");
    const log = await p.evaluate(() => document.getElementById("log").textContent);
    assert.match(log, /refused: clip is not on this origin/);
  } finally { await b.close(); await site.close(); await evilSite.close(); }
});

// ---------------------------------------------------------- plugin isolation ----
test("the installed plugin copy is self-contained (nothing outside plugins/nateherk-design is needed)", { skip: SKIP || false, timeout: 120000 }, async () => {
  const copy = tmp("sc-plugin-copy-");
  fs.cpSync(path.join(ROOT, "plugins", "nateherk-design"), path.join(copy, "nateherk-design"), { recursive: true, dereference: false });
  const skill = path.join(copy, "nateherk-design", "skills", "scroll-craft");
  for (const f of ["engine/scrollcraft.js", "engine/scrollcraft.css", "SKILL.md"]) assert.ok(fs.existsSync(path.join(skill, f)), `missing in plugin copy: ${f}`);
  const r = await run([path.join(skill, "scripts", "kie.mjs"), "still", "x", path.join(copy, "o.png"), "--dry-run"], { KIE_AI_API_KEY: "" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const d = await run([path.join(skill, "scripts", "doctor.mjs")]);
  assert.ok(/node/i.test(d.stdout + d.stderr), "doctor should run from the isolated copy");
  assert.ok(!/Cannot find module|ERR_MODULE_NOT_FOUND/.test(d.stdout + d.stderr), d.stderr);
});
