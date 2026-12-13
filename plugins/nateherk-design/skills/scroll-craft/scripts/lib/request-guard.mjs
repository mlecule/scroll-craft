/**
 * Off-origin request guard for the verification browser.
 *
 * Fork addition. The harness loads a page in a real browser, and that page can
 * pull in anything: scripts, fonts, trackers, a beacon to somewhere else. During
 * verification only the page's own origin is needed, so everything else is
 * blocked unless it was explicitly approved with --allow-origin.
 *
 * Always allowed (they never leave the machine): data:, blob:, about:.
 * Everything else must match the target page's origin or an approved origin.
 * Service workers are blocked (they would bypass interception) and so are
 * WebSockets.
 */

const ALWAYS = new Set(["data:", "blob:", "about:"]);

/** Turn repeated --allow-origin values into a validated set of origins. */
export function parseAllowOrigins(values) {
  const out = new Set();
  for (const v of values) {
    let u;
    try { u = new URL(v); } catch { throw new Error(`--allow-origin is not a URL: ${v}`); }
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(`--allow-origin must be http(s): ${v}`);
    if ((u.pathname !== "/" && u.pathname !== "") || u.search || u.hash || u.username || u.password) {
      throw new Error(`--allow-origin must be a bare origin like https://fonts.gstatic.com, got ${v}`);
    }
    out.add(u.origin);
  }
  return out;
}

/** Collect every value of a repeated flag from argv. */
export function flagValues(argv, name) {
  const out = [];
  argv.forEach((a, i) => { if (a === name && argv[i + 1] && !argv[i + 1].startsWith("--")) out.push(argv[i + 1]); });
  return out;
}

export function createRequestPolicy({ target, allowOrigins = [] }) {
  const targetOrigin = new URL(target).origin;
  const allowed = new Set([targetOrigin, ...parseAllowOrigins(allowOrigins)]);
  return {
    targetOrigin,
    allowedOrigins: [...allowed],
    isAllowed(rawUrl) {
      let u;
      try { u = new URL(rawUrl); } catch { return false; }
      if (ALWAYS.has(u.protocol)) return true;
      if (u.protocol !== "http:" && u.protocol !== "https:") return false;
      return allowed.has(u.origin);
    },
  };
}

/**
 * Create a context whose every request is checked by `policy`. Blocked requests
 * are appended to `blocked` as { url, resourceType }.
 */
export async function newGuardedPage(browser, pageOptions, policy, blocked) {
  const context = await browser.newContext({ ...pageOptions, serviceWorkers: "block" });
  await context.route("**/*", (route) => {
    const req = route.request();
    if (policy.isAllowed(req.url())) return route.continue();
    blocked.push({ url: req.url(), resourceType: req.resourceType() });
    return route.abort("blockedbyclient");
  });
  if (typeof context.routeWebSocket === "function") {
    await context.routeWebSocket(/.*/, (ws) => { blocked.push({ url: ws.url(), resourceType: "websocket" }); ws.close(); });
  }
  return context.newPage();
}

export function reportBlocked(blocked) {
  if (!blocked.length) return;
  const byOrigin = new Map();
  for (const b of blocked) {
    let o = b.url;
    try { o = new URL(b.url).origin; } catch {}
    byOrigin.set(o, (byOrigin.get(o) || 0) + 1);
  }
  console.log(`\nBLOCKED off-origin requests (${blocked.length}). The page asked for resources outside its own origin:`);
  for (const [o, n] of byOrigin) console.log(`  ${o}  x${n}`);
  console.log("  If the page needs one of these to render correctly (a webfont, say), approve it explicitly:\n  --allow-origin <origin>   (repeatable)");
}
