import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { pathToFileURL } from "node:url";
import { SCRIPTS, tmp, canSymlink } from "./helpers.mjs";

const { resolveRequest, createServer } = await import(pathToFileURL(path.join(SCRIPTS, "serve.mjs")).href);

const outside = tmp("sc-out-");
fs.writeFileSync(path.join(outside, "outside.html"), "outside");
const root = tmp("sc-root-");
const w = (rel, body = "x") => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
w("index.html", "<h1>home</h1>");
w("app.js"); w("style.css"); w("sub/page.html"); w("clip.mp4"); w("fonts/a.woff2"); w(".well-known/security.txt");
w(".env", "KIE_AI_API_KEY=super-secret");
w(".env.local"); w(".git/config"); w(".ssh/id_rsa");
w("secrets.json"); w("credentials.json"); w("my-credentials.txt"); w("server.pem"); w("deploy.key");
w("package.json"); w("package-lock.json"); w("node_modules/x/index.js");
w("notes.exe"); w("backup.sql"); w("data.sqlite"); w("noext");
w("design-token.css");   // must NOT be blocked: ordinary design file
const L = "127.0.0.1:4500";
const get = (url, extra = {}) => resolveRequest({ root, url, host: L, ...extra });

test("serves ordinary web files", () => {
  for (const u of ["/", "/index.html", "/app.js", "/style.css", "/sub/page.html", "/clip.mp4", "/fonts/a.woff2", "/design-token.css", "/.well-known/security.txt"]) {
    assert.equal(get(u).status, 200, u);
  }
  assert.equal(get("/sub/page.html?cache=1#x").status, 200);
});

test("blocks .env, credentials and other sensitive files in every mode", () => {
  const blocked = ["/.env", "/.env.local", "/.git/config", "/.ssh/id_rsa", "/secrets.json", "/credentials.json",
    "/my-credentials.txt", "/server.pem", "/deploy.key", "/package.json", "/package-lock.json",
    "/node_modules/x/index.js", "/backup.sql", "/data.sqlite"];
  for (const lan of [false, true]) {
    for (const u of blocked) {
      assert.equal(get(u, { lan }).status, 403, `${u} lan=${lan}`);
    }
  }
});

test("does not serve file types outside the web allowlist", () => {
  assert.equal(get("/notes.exe").status, 403);
  assert.equal(get("/noext").status, 403);
});

test("encoded and backslash traversal is refused", () => {
  for (const u of ["/../etc/passwd", "/..%2f..%2fetc/passwd", "/%2e%2e/%2e%2e/etc/passwd", "/sub/..%5c..%5csecret", "/sub/../../x", "/%2e%2eenv"]) {
    const r = get(u);
    assert.ok([400, 403, 404].includes(r.status), `${u} -> ${r.status}`);
    assert.notEqual(r.status, 200, u);
  }
  assert.equal(get("/%E0%A4%A").status, 400);
  assert.equal(get("/a%00.html").status, 400);
});

test("encoded dotfile names are still dotfiles", () => {
  assert.equal(get("/%2eenv").status, 403);
  assert.equal(get("/%2Egit/config").status, 403);
});

test("only GET and HEAD", () => {
  assert.equal(get("/", { method: "POST" }).status, 405);
  assert.equal(get("/", { method: "PUT" }).status, 405);
  assert.equal(get("/", { method: "HEAD" }).status, 200);
});

test("Host header must be loopback unless --lan (DNS rebinding)", () => {
  assert.equal(get("/", { host: "evil.example.com" }).status, 403);
  assert.equal(get("/", { host: "localhost:4500" }).status, 200);
  assert.equal(get("/", { host: "[::1]:4500" }).status, 200);
  assert.equal(get("/", { host: "192.168.1.20:4500" }).status, 403);
  assert.equal(get("/", { host: "192.168.1.20:4500", lan: true }).status, 200);
  assert.equal(get("/", { host: undefined }).status, 403);
});

test("symlinks cannot lead out of the root", { skip: !canSymlink() && "symlinks unavailable" }, () => {
  fs.symlinkSync(path.join(outside, "outside.html"), path.join(root, "link-out.html"));
  fs.symlinkSync(outside, path.join(root, "link-dir"));
  fs.symlinkSync(path.join(root, ".env"), path.join(root, "innocent.txt"));
  fs.symlinkSync(path.join(root, "app.js"), path.join(root, "link-in.js"));
  assert.equal(get("/link-out.html").status, 403);
  assert.equal(get("/link-dir/outside.html").status, 403);
  assert.equal(get("/innocent.txt").status, 403, "a symlink must not launder a dotfile");
  assert.equal(get("/link-in.js").status, 200, "links that stay inside are fine");
});

test("sibling directory with the same prefix is not served", () => {
  const sib = root + "-v2";
  fs.mkdirSync(sib, { recursive: true });
  fs.writeFileSync(path.join(sib, "a.html"), "sibling");
  assert.notEqual(get("/../" + path.basename(sib) + "/a.html").status, 200);
});

test("live server end to end", async () => {
  const server = createServer({ root, lan: false });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const raw = (p, headers = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: p, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => resolve({ status: res.statusCode, body: b, headers: res.headers }));
    });
    req.on("error", reject); req.end();
  });
  try {
    const ok = await raw("/");
    assert.equal(ok.status, 200); assert.match(ok.body, /home/); assert.equal(ok.headers["x-content-type-options"], "nosniff");
    const env = await raw("/.env");
    assert.equal(env.status, 403); assert.ok(!env.body.includes("super-secret"));
    assert.equal((await raw("/..%2f..%2f..%2fetc%2fpasswd")).status === 200, false);
    assert.equal((await raw("/", { Host: "attacker.example" })).status, 403);
  } finally { await new Promise((r) => server.close(r)); }
});
