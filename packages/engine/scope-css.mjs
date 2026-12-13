/**
 * scope-css: derive the scoped stylesheet from the canonical classic one.
 *
 * The classic stylesheet owns the page: it styles html, body, *, and bare
 * elements, and puts its design tokens on :root. That is right for a standalone
 * build and wrong inside someone else's theme. This module rewrites it so that
 * every rule can only match inside an element with class `sc-root`:
 *
 *   :root                   -> .sc-root                    (tokens live on the root)
 *   body                    -> .sc-root
 *   html                    -> dropped (page-level settings are the host's job)
 *   *, *::before, *::after  -> :where(.sc-root, .sc-root *) ...
 *   ::selection             -> :where(.sc-root) ::selection (and the root itself)
 *   .sc-ready ...           -> :where(.sc-root.sc-ready) ...  (the class moves to the root)
 *   anything else           -> :where(.sc-root) <selector>
 *
 * :where() has zero specificity, so a rewritten rule keeps exactly the
 * specificity it had in the classic file and the cascade inside a build does
 * not change. Containment is checked by auditScopedCss(), which a test runs.
 *
 * Deliberately strict: an at-rule or selector shape this module does not know
 * (@keyframes, @font-face, `html.foo`, a bare `body` in the middle of a
 * selector) is an error, not a guess. Handle it here on purpose when the
 * classic stylesheet first needs it.
 *
 * No dependencies.
 */

const ROOT = ".sc-root";

// ----------------------------------------------------------------- scanning ----
function skipString(css, i) {
  const q = css[i];
  for (i++; i < css.length; i++) {
    if (css[i] === "\\") { i++; continue; }
    if (css[i] === q) return i + 1;
  }
  throw new Error("scope-css: unterminated string");
}
function skipComment(css, i) {
  const end = css.indexOf("*/", i + 2);
  if (end === -1) throw new Error("scope-css: unterminated comment");
  return end + 2;
}
function blockEnd(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") { i = skipString(css, i) - 1; continue; }
    if (c === "/" && css[i + 1] === "*") { i = skipComment(css, i) - 1; continue; }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  throw new Error("scope-css: unbalanced braces");
}

/** Parse a stylesheet level into [{ prelude, body }] (comments dropped). */
function parseLevel(css) {
  const out = [];
  let i = 0;
  while (i < css.length) {
    if (/\s/.test(css[i])) { i++; continue; }
    if (css[i] === "/" && css[i + 1] === "*") { i = skipComment(css, i); continue; }
    let j = i, paren = 0;
    for (; j < css.length; j++) {
      const c = css[j];
      if (c === '"' || c === "'") { j = skipString(css, j) - 1; continue; }
      if (c === "/" && css[j + 1] === "*") { j = skipComment(css, j) - 1; continue; }
      if (c === "(") paren++;
      else if (c === ")") paren--;
      else if (paren === 0 && (c === "{" || c === ";")) break;
    }
    if (j >= css.length) throw new Error("scope-css: trailing text without a block: " + css.slice(i, i + 60));
    if (css[j] === ";") throw new Error("scope-css: unsupported statement: " + css.slice(i, j + 1));
    const end = blockEnd(css, j);
    out.push({ prelude: css.slice(i, j).trim(), body: css.slice(j + 1, end) });
    i = end + 1;
  }
  return out;
}

/** Split on commas that are not inside (), [] or strings. */
function splitTopLevel(s) {
  const out = []; let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'") { i = skipString(s, i) - 1; continue; }
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}

/**
 * Progressive enhancement. The classic stylesheet hides these until the engine
 * has painted its first frame. That is fine on a page that owns its scripts and
 * wrong inside a CMS, where the script can be blocked, delayed, minified into
 * an error or never enqueued. In scoped output they are hidden only while
 * `.sc-ready` is on the root, and the engine adds that class only after it has
 * written the first frame of inline styles. No script, or a script that fails
 * before that point, leaves the content visible.
 */
const GATED_ON_READY = new Set(["[data-sc-cue]", "[data-sc-in]", "[data-sc-stagger] > *"]);

const HTML_BODY_ROOT = /(^|[\s>+~(,])(html|body|:root)(?![\w-])/;

// ---------------------------------------------------------------- rewriting ----
export function rewriteSelector(sel) {
  const s = sel.trim();
  if (s === ":root" || s === "body") return [ROOT];
  if (s === "html") return [];
  if (s === "*") return [`:where(${ROOT}, ${ROOT} *)`];
  if (s === "*::before" || s === "*::after") return [`:where(${ROOT}, ${ROOT} *)${s.slice(1)}`];
  if (s === "::selection") return [`:where(${ROOT})::selection`, `:where(${ROOT}) ::selection`];
  if (/^(html|body|:root)(?![\w-])/.test(s) || HTML_BODY_ROOT.test(s)) {
    throw new Error(`scope-css: selector needs explicit handling: ${s}`);
  }
  if (/^\*/.test(s)) throw new Error(`scope-css: selector needs explicit handling: ${s}`);
  if (GATED_ON_READY.has(s)) return [`:where(${ROOT}.sc-ready) ${s}`];
  if (s.startsWith(".sc-ready")) return [`:where(${ROOT}.sc-ready)${s.slice(".sc-ready".length)}`];
  return [`:where(${ROOT}) ${s}`];
}

function scopeLevel(css) {
  const out = [];
  for (const { prelude, body } of parseLevel(css)) {
    if (prelude.startsWith("@")) {
      const name = (prelude.match(/^@([a-z-]+)/i) || [])[1];
      if (name !== "media" && name !== "supports") throw new Error(`scope-css: unsupported at-rule @${name}`);
      const inner = scopeLevel(body);
      if (inner.trim()) out.push(`${prelude} {\n${inner.split("\n").map((l) => (l ? "  " + l : l)).join("\n")}\n}`);
      continue;
    }
    const sels = splitTopLevel(prelude).flatMap(rewriteSelector);
    if (sels.length) out.push(`${sels.join(",\n")} {${body}}`);
  }
  return out.join("\n\n");
}

const EXTRAS = `/* ------------------------------------------------ scoped-mode additions --
   Not in the classic stylesheet. */

/* The root is the positioning and stacking context for everything inside it, so
   z-index values here cannot fight the host theme's header or menu. */
.sc-root { position: relative; isolation: isolate; }

/* Classic grain covers the whole viewport. Scoped, it covers the section only. */
:where(.sc-root) .sc-grain { position: absolute; }
`;

export function scopeCss(classicCss) {
  const banner = `/* scrollcraft.scoped.css
   GENERATED from packages/engine/src/scrollcraft.css by packages/engine/scope-css.mjs.
   Do not edit. Every rule below is contained under .sc-root. */\n\n`;
  return banner + scopeLevel(classicCss) + "\n\n" + EXTRAS;
}

// -------------------------------------------------------------------- audit ----
// The only prefixes a scoped selector may start with.
const PREFIXES = [":where(.sc-root, .sc-root *)", ":where(.sc-root.sc-ready)", ":where(.sc-root)", ".sc-root"];

/** Index just past the balanced (...) that opens at `open`. */
function parenEnd(s, open) {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "(") d++;
    else if (s[i] === ")" && --d === 0) return i + 1;
  }
  return -1;
}

/**
 * Why a single selector is not contained in `.sc-root`, or null if it is.
 *
 * A selector starting with `.sc-root` is NOT automatically contained: in
 * `.sc-root + p` or `.sc-root ~ p` the styled element is a sibling OUTSIDE the
 * root. After a prefix that can match the root itself, only a descendant (space)
 * or child (>) combinator, or a continuation of the same compound, is allowed.
 * Sibling combinators are also refused anywhere inside a top-level :is/:not/
 * :has/:where argument list, because those can smuggle a non-contained subject
 * (`:is(.sc-root, body) p`).
 */
export function selectorEscapes(sel) {
  const s = sel.trim();
  const prefix = PREFIXES.find((p) => s.startsWith(p));
  if (!prefix) return "does not start with a .sc-root prefix";
  const rest = s.slice(prefix.length);
  if (/^\s*[+~]/.test(rest)) return "sibling combinator directly after the root";
  if (/^\s*$/.test(rest) && prefix === ".sc-root") return null; // the root itself
  // Anything after the prefix may not re-introduce html/body/:root or a second root-escaping list.
  if (HTML_BODY_ROOT.test(rest)) return "mentions html/body/:root";
  if (/:(is|where|not|has|matches)\(/.test(rest)) {
    // Allowed (they only narrow the subject) except when they contain a bare .sc-root + sibling,
    // or when they look upward in a way that selects outside via sibling: reject sibling combinators inside.
    for (const m of rest.matchAll(/:(is|where|not|has)\(/g)) {
      const open = m.index + m[0].length - 1;
      const end = parenEnd(rest, open);
      if (end === -1) return "unbalanced parentheses";
      const inner = rest.slice(open + 1, end - 1);
      if (/(^|[\s,(])[+~]/.test(inner) && m[1] !== "has") return "sibling combinator inside :" + m[1] + "()";
    }
  }
  return null;
}

/**
 * Prove containment of generated CSS. Returns violations (empty means clean).
 * Rejects at-rules other than @media/@supports, any selector that does not start
 * with a known root prefix, sibling combinators that would style the root's
 * siblings, and html/body/:root references.
 */
export function auditScopedCss(css) {
  const bad = [];
  const walk = (src) => {
    for (const { prelude, body } of parseLevel(src)) {
      if (prelude.startsWith("@")) {
        const name = (prelude.match(/^@([a-z-]+)/i) || [])[1];
        if (name === "media" || name === "supports") walk(body);
        else bad.push(`at-rule not allowed in scoped output: ${prelude}`);
        continue;
      }
      for (const sel of splitTopLevel(prelude)) {
        const why = selectorEscapes(sel);
        if (why) bad.push(`${why}: ${sel}`);
      }
    }
  };
  walk(css);
  return bad;
}
