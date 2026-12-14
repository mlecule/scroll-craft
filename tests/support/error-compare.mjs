// Decides which browser errors are NOT explained by a baseline (a plain Elementor page with no Scroll Craft widget).
// Rules (kept strict on purpose, see tests/error-compare.test.mjs):
//  1. an error whose stack or source touches Scroll Craft is always reported, even if the baseline has the same text;
//  2. otherwise it is excused only by an unused baseline error with the same kind, exact message and same top scripts;
//  3. each baseline error excuses at most ONE occurrence.
export const frames = (stack) => String(stack || "").split("\n").slice(1).map((l) => l.trim().replace(/\?ver=[^ ):]*/g, "").replace(/:\d+:\d+\)?$/, "").replace(/^at\s+/, "")).filter(Boolean);
export const record = (kind, message, stack) => ({ kind, message: String(message), frames: frames(stack), raw: String(stack || "").split("\n").slice(0, 6).map((l) => l.trim().replace(/\?ver=[^ )]*/g, "")).join(" <- ") });
const touchesPlugin = (e) => /scroll-craft/i.test(e.frames.join("\n") + e.raw);
const sig = (e) => `${e.kind}\u0000${e.message}\u0000${e.frames.slice(0, 3).map((f) => (/([^/\s()]+\.[a-z]+)(?::\d+)*\)?$/i.exec(f) || [0, f])[1]).join(">")}`;
/**
 * Errors raised by WordPress core itself, identified by BOTH an exact message and a stack that lies entirely inside core
 * script files. Each entry names the cause. They are reported separately by the caller (never silently dropped), and
 * any stack that touches a Scroll Craft file is never covered, whatever its message.
 * wp-auth-check.js reads a wrapper element that Elementor's editor page does not provide ("hasClass" of undefined); seen on
 * WordPress 6.6.x with and without this plugin active.
 */
export const KNOWN_CORE = [
  { name: "wp-auth-check hasClass (WordPress 6.6.x, Elementor editor page)", message: /^Cannot read properties of undefined \(reading 'hasClass'\)$/, first: /\/wp-includes\/js\/wp-auth-check(\.min)?\.js/, frameOk: /\/(wp-includes\/js|wp-admin\/load-scripts\.php|wp-admin\/js)/ },
];
export const coreCause = (e) => {
  if (touchesPlugin(e) || !e.frames.length) return null;
  return KNOWN_CORE.find((k) => k.message.test(e.message) && k.first.test(e.frames[0]) && e.frames.every((f) => k.frameOk.test(f))) || null;
};
export function unexplained(errors, baseline) {
  const pool = new Map();
  for (const b of baseline) pool.set(sig(b), (pool.get(sig(b)) || 0) + 1);
  const ours = [];
  for (const e of errors) {
    if (touchesPlugin(e)) { ours.push(e); continue; }
    const left = pool.get(sig(e)) || 0;
    if (left > 0) pool.set(sig(e), left - 1);
    else if (!coreCause(e)) ours.push(e);
  }
  return ours;
}
