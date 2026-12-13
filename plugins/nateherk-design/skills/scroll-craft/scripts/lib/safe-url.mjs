/**
 * URL validation shared by the scroll-craft scripts.
 *
 * Fork addition (see docs/CHANGES-FROM-UPSTREAM.md). Three policies live here:
 *
 *   validateRemoteUrl   an https URL that a script is about to FETCH from the
 *                       internet (generated asset downloads, reference images).
 *                       No credentials in the URL, no IP literals, no private
 *                       or local names, and, when an allowlist is given, the
 *                       host must be one of it or a subdomain of it.
 *
 *   assertLocalTarget   a URL the verification browser is about to OPEN. The
 *                       browser executes the page's JavaScript, so by default
 *                       it may only be pointed at this machine. Remote pages
 *                       need an explicit opt-in.
 *
 *   downloadHosts       the default allowlist for generated-asset downloads,
 *                       extendable with SCROLLCRAFT_DOWNLOAD_HOSTS.
 */

// Hosts the kie.ai API is known to use. Result files are served from a CDN
// whose name is not part of the documented contract, so the list is
// extendable rather than closed: SCROLLCRAFT_DOWNLOAD_HOSTS=cdn.example.com
export const DEFAULT_DOWNLOAD_HOSTS = ["kie.ai", "redpandaai.co", "aiquickdraw.com"];

export function downloadHosts(env = process.env) {
  const extra = String(env.SCROLLCRAFT_DOWNLOAD_HOSTS || "")
    .split(",")
    .map((h) => h.trim().toLowerCase().replace(/^\.+/, ""))
    .filter(Boolean);
  for (const h of extra) {
    if (!/^[a-z0-9.-]+$/.test(h) || !h.includes(".")) {
      throw new Error(`SCROLLCRAFT_DOWNLOAD_HOSTS entry is not a domain name: ${h}`);
    }
  }
  return [...DEFAULT_DOWNLOAD_HOSTS, ...extra];
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/** True for anything that is an IP literal, in any notation URL accepts. */
export function isIpLiteral(hostname) {
  const h = hostname.replace(/^\[|\]$/g, "");
  return IPV4.test(h) || h.includes(":") || /^0x[0-9a-f]+$/i.test(h) || /^\d+$/.test(h);
}

function isLocalName(hostname) {
  const h = hostname.toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".lan") ||
    !h.includes(".")
  );
}

export function hostMatches(hostname, suffixes) {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  return suffixes.some((s) => h === s || h.endsWith("." + s));
}

/**
 * Validate an https URL a script is going to fetch. Returns the parsed URL or
 * throws. `allowedHosts: null` skips the allowlist (reference images chosen by
 * the user) but keeps every other rule.
 */
export function validateRemoteUrl(raw, { allowedHosts = null } = {}) {
  let u;
  try { u = new URL(String(raw)); } catch { throw new Error(`not a valid URL: ${String(raw).slice(0, 120)}`); }
  if (u.protocol !== "https:") throw new Error(`refusing non-https URL (${u.protocol}//${u.hostname})`);
  if (u.username || u.password) throw new Error("refusing URL with embedded credentials");
  if (u.port && u.port !== "443") throw new Error(`refusing non-standard port ${u.port}`);
  if (isIpLiteral(u.hostname)) throw new Error(`refusing IP-literal host ${u.hostname}`);
  if (isLocalName(u.hostname)) throw new Error(`refusing local or single-label host ${u.hostname}`);
  if (allowedHosts && !hostMatches(u.hostname, allowedHosts)) {
    throw new Error(
      `host ${u.hostname} is not on the download allowlist (${allowedHosts.join(", ")}). ` +
      "If it is the generator's real CDN, add it with SCROLLCRAFT_DOWNLOAD_HOSTS=<host>."
    );
  }
  return u;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * The verification browser runs the target page's JavaScript. Keep it on this
 * machine unless the caller opts in with allowRemote.
 */
export function assertLocalTarget(raw, { allowRemote = false } = {}) {
  let u;
  try { u = new URL(String(raw)); } catch { throw new Error(`--url is not a valid URL: ${String(raw).slice(0, 120)}`); }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error(`--url must be http or https, got ${u.protocol}`);
  }
  const h = u.hostname.toLowerCase();
  const local = LOCAL_HOSTS.has(h) || h.endsWith(".localhost");
  if (!local && !allowRemote) {
    throw new Error(
      `--url points at ${u.hostname}, not this machine. The verification browser runs that page's ` +
      "JavaScript, so remote targets need --allow-remote. Only use it for sites you own."
    );
  }
  return u;
}
