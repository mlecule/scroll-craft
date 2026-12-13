#!/usr/bin/env node
/**
 * scrollcraft static server.
 *
 * A scrollcraft page cannot be verified from file://. The engine fetches each
 * clip as a Blob, and file:// fetches are blocked by CORS in every browser, so
 * the page silently falls back to posters and looks fine while proving nothing.
 * Serve it.
 *
 *   node serve.mjs --root builds/perkform --port 4500
 *   node serve.mjs --root builds/perkform --port 4500 --lan   # real-phone test
 *
 * Binds to 127.0.0.1 by default, so nothing else on the network can read the
 * folder. --lan binds every interface for testing on a phone over Wi-Fi, and
 * makes the servable files under the root readable by anyone on that network
 * while it runs.
 *
 * Fork hardening (docs/CHANGES-FROM-UPSTREAM.md). A development server is
 * usually started in a project folder that also holds secrets, so the policy is
 * an ALLOWLIST of web file types plus a denylist of sensitive names, applied in
 * every mode, --lan included:
 *
 *   - only GET and HEAD
 *   - only file extensions in TYPES are served; everything else is 403
 *   - any path segment starting with "." is refused (.env, .git, .ssh, ...),
 *     except .well-known
 *   - node_modules is refused
 *   - names that look like secrets or package manifests are refused
 *     (.pem, .key, id_rsa, credentials*, secret*, package.json, lockfiles ...)
 *   - symlinks are resolved first, and a link that leaves the root is refused
 *   - without --lan the Host header must be a loopback name, which defeats
 *     DNS-rebinding attacks from web pages open in your browser
 */
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TYPES = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".map": "application/json",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4v": "video/mp4",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".avif": "image/avif", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml",
};

// Names that must never be served even when the extension is on the allowlist.
const SENSITIVE_NAME = /(^|[._-])(secrets?|credentials?|passwords?|passwd|id_rsa|id_ed25519|apikey)([._-]|$)|^package(-lock)?\.json$|^npm-shrinkwrap\.json$|^composer\.(json|lock)$|^tsconfig.*\.json$|\.(pem|key|crt|p12|pfx|kdbx|sqlite3?|db|bak|sql)$/i;

const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

function realOrNull(p) {
  try { return fs.realpathSync(p); } catch { return null; }
}

/**
 * Decide what a request may read. Pure of the network, so tests can call it.
 * Returns { status, file?, type?, reason? }.
 */
export function resolveRequest({ root, url, method = "GET", host = "", lan = false }) {
  if (method !== "GET" && method !== "HEAD") return { status: 405, reason: "method" };
  if (!lan && !LOOPBACK_HOST.test(host || "")) return { status: 403, reason: "host" };

  let pathname;
  try { pathname = decodeURIComponent(String(url).split("?")[0].split("#")[0]); }
  catch { return { status: 400, reason: "bad escape" }; }
  if (pathname.includes("\0")) return { status: 400, reason: "nul byte" };
  if (!pathname.startsWith("/")) return { status: 400, reason: "not origin-form" };

  // Segment checks run on the decoded path, with both separators, so
  // ..%2f, ..\ and encoded dots are all seen as what they are.
  const segments = pathname.split(/[\\/]+/).filter(Boolean);
  for (const seg of segments) {
    if (seg === "..") return { status: 403, reason: "traversal" };
    if (seg.startsWith(".") && seg !== ".well-known") return { status: 403, reason: "dotfile" };
    if (seg.toLowerCase() === "node_modules") return { status: 403, reason: "node_modules" };
    if (SENSITIVE_NAME.test(seg)) return { status: 403, reason: "sensitive name" };
  }

  const rootReal = realOrNull(root);
  if (!rootReal) return { status: 404, reason: "root missing" };
  const base = rootReal.endsWith(path.sep) ? rootReal : rootReal + path.sep;

  let file = path.join(rootReal, ...segments);
  let real = realOrNull(file);
  if (!real) return { status: 404, reason: "not found" };
  try {
    if (fs.statSync(real).isDirectory()) {
      file = path.join(real, "index.html");
      real = realOrNull(file);
      if (!real) return { status: 404, reason: "not found" };
    }
  } catch { return { status: 404, reason: "not found" }; }

  // Containment on the REAL path: a symlink inside the root cannot lead out.
  if (real !== rootReal && !real.startsWith(base)) return { status: 403, reason: "outside root" };
  // The resolved name is checked again, since a symlink can rename a file.
  const name = path.basename(real);
  if (name.startsWith(".") || SENSITIVE_NAME.test(name)) return { status: 403, reason: "sensitive name" };
  if (!fs.statSync(real).isFile()) return { status: 404, reason: "not a file" };

  const type = TYPES[path.extname(real).toLowerCase()];
  if (!type) return { status: 403, reason: "file type not served" };
  return { status: 200, file: real, type };
}

export function createServer({ root, lan = false }) {
  return http.createServer((req, res) => {
    const r = resolveRequest({ root, url: req.url, method: req.method, host: req.headers.host, lan });
    if (r.status !== 200) {
      res.writeHead(r.status, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
      res.end(r.status === 404 ? "not found" : r.status === 405 ? "method not allowed" : r.status === 400 ? "bad request" : "forbidden");
      return;
    }
    const stat = fs.statSync(r.file);
    res.writeHead(200, {
      "Content-Type": r.type,
      "Content-Length": stat.size,
      "X-Content-Type-Options": "nosniff",
      // No caching: verification loops re-shoot the same URLs after edits, and a
      // cached clip or stylesheet makes you screenshot the previous build.
      "Cache-Control": "no-store",
      "Accept-Ranges": "bytes",
    });
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(r.file).pipe(res);
  });
}

// ------------------------------------------------------------------- cli ----
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  const arg = (n, d) => { const i = argv.indexOf(n); return i > -1 && argv[i + 1] ? argv[i + 1] : d; };

  const ROOT = path.resolve(arg("--root", "."));
  const PORT = parseInt(arg("--port", "4500"), 10);
  const LAN = argv.includes("--lan");
  const HOST = LAN ? "0.0.0.0" : "127.0.0.1";

  createServer({ root: ROOT, lan: LAN }).listen(PORT, HOST, () => {
    console.log(`scrollcraft: ${ROOT}\n  http://localhost:${PORT}`);
    if (!LAN) return;
    for (const addrs of Object.values(os.networkInterfaces())) {
      for (const a of addrs || []) {
        if (a.family === "IPv4" && !a.internal) console.log(`  http://${a.address}:${PORT}  (LAN)`);
      }
    }
    console.log("  --lan: the servable files under the root are readable by anyone on this network until you stop the server.");
    console.log("         Dotfiles, secrets-looking names and non-web file types stay blocked.");
  });
}
