// Shared helpers for real-browser tests.
//
//   SCROLLCRAFT_BROWSER=chromium (default) | firefox | webkit
//
// chromium  uses the Chrome/Chromium/Edge already installed (playwright-core ships no browsers); behaviour is
//           exactly what it was before the other two were added.
// firefox, webkit  use Playwright's own builds: `npx playwright-core install firefox webkit` (CI does this).
//           Locally, if one is not installed the tests SKIP with the reason; with SCROLLCRAFT_REQUIRE_BROWSER=1
//           they FAIL instead (a requested browser that is missing must never look like a pass).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { ROOT } from "../helpers.mjs";

export const CHROME = [
  process.env.SCROLLCRAFT_CHROME,
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && fs.existsSync(p));

/** Which engine these tests drive. */
export const BROWSER = (process.env.SCROLLCRAFT_BROWSER || "chromium").trim().toLowerCase();
const KNOWN = ["chromium", "firefox", "webkit"];

const nodeMajor = Number(process.versions.node.split(".")[0]);
const hasPw = fs.existsSync(path.join(ROOT, "node_modules", "playwright-core"));
// Playwright's own build of firefox/webkit, if installed. (Top-level await: ESM, Node 18+.)
let pwExecutable = null;
if (BROWSER !== "chromium" && KNOWN.includes(BROWSER) && hasPw && nodeMajor >= 20) {
  try { pwExecutable = (await import("playwright-core"))[BROWSER].executablePath(); } catch { pwExecutable = null; }
}
/** The browser binary that will be launched, or undefined when it is not available. */
export const EXECUTABLE = BROWSER === "chromium" ? CHROME : (pwExecutable && fs.existsSync(pwExecutable) ? pwExecutable : undefined);
const REASON = !KNOWN.includes(BROWSER) ? `SCROLLCRAFT_BROWSER=${BROWSER} is not one of ${KNOWN.join(", ")}`
  : nodeMajor < 20 ? "playwright-core 1.66 requires Node 20+"
  : BROWSER === "chromium" && !CHROME ? "no Chrome/Chromium/Edge found"
  : !hasPw ? "playwright-core not installed (run npm ci)"
  : !EXECUTABLE ? `${BROWSER} is not installed for Playwright (run: npx playwright-core install ${BROWSER})` : false;
/**
 * CI sets SCROLLCRAFT_REQUIRE_BROWSER=1 wherever browser tests are expected to
 * run (every job except the intentional Node 18 exception). Then a missing
 * browser is a FAILURE, not a quiet skip: tests are not skipped, and launch()
 * and tests/browser-required.test.mjs fail loudly with the reason.
 */
export const REQUIRED = process.env.SCROLLCRAFT_REQUIRE_BROWSER === "1";
export const SKIP_REASON = REASON;
/** Pass to test options: `{ skip: SKIP }`. A string means "skipped, and why". */
export const SKIP = REQUIRED ? false : REASON;

export async function launch() {
  if (REASON) throw new Error(`browser tests are unavailable: ${REASON}${REQUIRED ? " (SCROLLCRAFT_REQUIRE_BROWSER=1: this must not be skipped)" : ""}`);
  const pw = await import("playwright-core");
  if (BROWSER === "chromium") return pw.chromium.launch({ executablePath: CHROME, headless: true });
  return pw[BROWSER].launch({ headless: true });
}

// Firefox does not implement `isMobile` (Playwright throws "isMobile is not supported in Firefox"), so there the
// phone and tablet profiles keep their viewport, touch and scale and lose only that flag. Chromium and WebKit get it.
const mobile = BROWSER === "firefox" ? {} : { isMobile: true };
export const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1, ...mobile, hasTouch: true },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ...mobile, hasTouch: true },
};

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".mp4": "video/mp4" };

/** In-memory static site: { "/path": string|Buffer }. Returns { url, hits, close }. */
export async function serve(files) {
  const hits = [];
  const server = http.createServer((req, res) => {
    const p = req.url.split("?")[0];
    hits.push(p);
    const key = p === "/" ? "/index.html" : p;
    const body = files[key];
    if (body === undefined) { res.writeHead(404).end("nf"); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(key)] || "text/plain", "Cache-Control": "no-store" });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  // closeAllConnections: a failed test must never leave keep-alive sockets that hold the process open.
  return { url: `http://127.0.0.1:${server.address().port}`, hits, close: () => new Promise((r) => { server.close(r); server.closeAllConnections?.(); }) };
}

/** Two animation frames plus a short settle, so inline styles from read() have landed. */
export const settle = (page, ms = 120) =>
  page.evaluate((m) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, m)))), ms);

export async function scrollTo(page, y) {
  await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: "instant" }), y);
  await settle(page);
}
