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
 * WebSockets. Redirects are checked hop by hop (see newGuardedPage).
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
  // Playwright's route handler sees only the FIRST request of a redirect chain:
  // route.continue() lets the network stack follow redirects internally, so an
  // approved origin could 302 the browser to any host and the guard would never
  // look. (route.fulfill() with a 3xx is not followed by Chromium either.) So the
  // guard follows redirects itself, one hop at a time, requires EVERY hop to be
  // approved, and fulfils the browser's request with the final response. A hop to
  // anything unapproved, a redirect with no usable Location, or a loop of more than
  // MAX_HOPS refuses the whole request. Nothing unexpected is ever allowed through.
  //
  // Consequence, by design: a redirected response is delivered under the URL that
  // was requested. For a redirected HTML document a <base href> for the final URL is
  // inserted (unless the page has its own) so relative links still resolve.
  const MAX_HOPS = 10;
  await context.route("**/*", async (route) => {
    const req = route.request();
    const refuse = (url, why) => { blocked.push({ url, resourceType: req.resourceType(), reason: why }); return route.abort("blockedbyclient"); };
    if (!policy.isAllowed(req.url())) return refuse(req.url(), "origin");
    if (!/^https?:/i.test(req.url())) return route.continue();      // data:, blob:, about: never leave the machine

    let url = req.url(), method = req.method(), res, redirected = false;
    for (let hop = 0; ; hop++) {
      try {
        const opts = { maxRedirects: 0, timeout: 30000 };
        if (hop > 0) { opts.url = url; opts.method = method; if (method === "GET") opts.postData = undefined; }
        res = await route.fetch(opts);
      } catch (e) { return refuse(url, "fetch failed: " + (e && e.message ? String(e.message).split("\n")[0] : e)); }
      const status = res.status();
      if (status < 300 || status >= 400 || status === 304) break;
      const loc = res.headers()["location"];
      let next = null;
      try { next = loc ? new URL(loc, url).href : null; } catch { /* fall through */ }
      if (!next || !policy.isAllowed(next)) return refuse(next || url, "redirect to unapproved origin");
      if (!/^https?:/i.test(next)) return refuse(next, "redirect to non-http(s) URL");
      if (hop + 1 >= MAX_HOPS) return refuse(next, "too many redirects");
      if ((status === 301 || status === 302 || status === 303) && method !== "GET" && method !== "HEAD") method = "GET";
      url = next; redirected = true;
    }
    if (redirected && req.resourceType() === "document" && /text\/html/i.test(res.headers()["content-type"] || "")) {
      let html = await res.text();
      if (!/<base\s/i.test(html)) html = html.replace(/<head([^>]*)>/i, (m) => `${m}<base href="${url.replace(/"/g, "%22")}">`);
      return route.fulfill({ response: res, body: html, headers: { ...res.headers(), "content-length": String(Buffer.byteLength(html)) } });
    }
    return route.fulfill({ response: res });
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
