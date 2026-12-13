// HTML builders for browser tests. Nothing here is a real theme or a real
// Elementor: the container CSS is a hand-written APPROXIMATION of the structural
// rules that matter to pinning and containment (wrapper nesting, constrained
// widths, flex containers, overflow settings, aggressive element resets).
import fs from "node:fs";
import path from "node:path";
import { ROOT, SKILL } from "../helpers.mjs";

const rd = (...p) => fs.readFileSync(path.join(...p), "utf8");
export const ENGINE = {
  baseline: { js: rd(ROOT, "tests", "fixtures", "engine-0.3.1", "scrollcraft.js"), css: rd(ROOT, "tests", "fixtures", "engine-0.3.1", "scrollcraft.css") },
  classic: { js: rd(SKILL, "engine", "scrollcraft.js"), css: rd(SKILL, "engine", "scrollcraft.css") },
  scoped: { js: rd(ROOT, "wordpress", "scroll-craft-wp", "assets", "engine", "scrollcraft.js"), css: rd(ROOT, "wordpress", "scroll-craft-wp", "assets", "engine", "scrollcraft.scoped.css") },
};

/** Static files for an engine variant. */
export const engineFiles = (kind) => ({ "/scrollcraft.js": ENGINE[kind].js, "/scrollcraft.css": ENGINE[kind].css });

// ------------------------------------------------------------ a scoped section
/** One self-contained section: a pinned act with cues, then a flow act. */
export function section(id, { drift = "", withVideo = false } = {}) {
  return `<div class="sc-root" id="${id}">
  <section data-sc-act="pin" data-sc-span="2" id="${id}-act"${drift ? ` data-sc-drift="${drift}"` : ""}>
    <div class="sc-stage">
      ${withVideo ? `<video data-sc-scrub data-sc-src="/clip-${id}.mp4" muted playsinline></video>` : ""}
      <div class="sc-copy sc-copy--lead">
        <h2 class="sc-display sc-display--md" data-sc-cue="0.05" id="${id}-h">${id} headline</h2>
        <p class="sc-body" data-sc-cue="0.1" id="${id}-p">Body copy for ${id}.</p>
        <a href="#${id}-end" data-sc-cue="0.45" id="${id}-link">Late link</a>
        <div data-sc-parallax="-0.2" id="${id}-par">parallax</div>
        <div data-sc-reveal="up" data-sc-cue="0.1" id="${id}-rev">reveal</div>
      </div>
    </div>
  </section>
  <section class="sc-section" data-sc-act="flow" id="${id}-flow"><h3 data-sc-in id="${id}-in">Flow heading</h3><p>Flow text.</p></section>
  <span id="${id}-end"></span>
</div>`;
}

// ------------------------------------------------------------ simulated hosts
const THEME_COMMON = `
  html{scroll-behavior:auto}
  body{margin:8px;background:#fff;color:#222;font:16px/1.4 Georgia,serif}
  h1,h2,h3{font-family:Georgia,serif;font-size:2.4rem;line-height:1.2;color:#123;margin:0 0 .5em;font-weight:700}
  p{margin:0 0 1em;color:#333} a{color:#0a58ca;text-decoration:underline}
  img{height:auto;max-width:100%} button{background:#222;color:#fff;border-radius:9999px;padding:.6em 1.2em;border:0;font:inherit}
  *,*::before,*::after{box-sizing:content-box}`;

/** Elements OUTSIDE the section, used to prove the section does not restyle the theme. */
const PROBES = `<div id="theme-probes"><h1 id="probe-h1">Theme heading</h1><p id="probe-p">Theme paragraph.</p>
<a id="probe-a" href="#">Theme link</a> <button id="probe-button">Theme button</button>
<img id="probe-img" alt="" width="40" height="20" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div>`;
const SPACER = `<div style="height:60vh" aria-hidden="true"></div>`;

/**
 * Wrap `inner` in a simulated host. kinds:
 *   block-theme      WordPress block theme: .wp-site-blocks > main > constrained post content, section aligned full
 *   block-narrow     same, but the section is NOT aligned full (stays at the 645px content width)
 *   classic-theme    classic theme: #page > #content > article.entry-content
 *   classic-overflow classic theme whose #page has overflow-x:hidden (a very common rule; breaks sticky)
 *   elementor-full   Elementor flex container, full width
 *   elementor-boxed  Elementor flex container, boxed (1140px inner)
 *   elementor-legacy Elementor legacy section/column/widget-wrap
 *   elementor-overflow  Elementor legacy section with Overflow: Hidden (breaks sticky)
 */
export function host(kind, inner) {
  const wrap = HOSTS[kind];
  if (!wrap) throw new Error("unknown host " + kind);
  return wrap(inner);
}

const BLOCK_CSS = `
  .wp-site-blocks{padding:0 1.5rem}
  .wp-block-post-content.is-layout-constrained>*{max-width:645px;margin-left:auto!important;margin-right:auto!important}
  .wp-block-post-content>.alignfull{max-width:none;margin-left:-1.5rem!important;margin-right:-1.5rem!important}
  main.wp-block-group{margin:0;padding:0}`;
const blockTheme = (aligned) => (inner) => `<style>${THEME_COMMON}${BLOCK_CSS}</style>
<div class="wp-site-blocks"><header class="wp-block-template-part"><p>Site header</p></header>
<main class="wp-block-group"><div class="entry-content wp-block-post-content is-layout-constrained">
${PROBES}${SPACER}<div class="wp-block-scroll-craft${aligned ? " alignfull" : ""}">${inner}</div>${SPACER}
<p>After the section.</p></div></main><footer class="wp-block-template-part"><p>Footer</p></footer></div>`;

const classicTheme = (overflow) => (inner) => `<style>${THEME_COMMON}
  #page.site{${overflow ? "overflow-x:hidden;" : ""}}
  .container{max-width:1100px;margin:0 auto;padding:0 20px}
  #content.site-content{padding:0}</style>
<div id="page" class="site"><header id="masthead"><p>Site header</p></header>
<div id="content" class="site-content"><div class="container"><article class="post entry-content">
${PROBES}${SPACER}${inner}${SPACER}</article></div></div></div>`;

const ELEMENTOR_CSS = `
  .elementor *,.elementor ::after,.elementor ::before{box-sizing:border-box}
  .e-con{--display:flex;--flex-direction:column;--gap:20px;--overflow:visible;--width:100%;position:relative;width:var(--width);min-width:0;display:var(--display);flex-direction:var(--flex-direction);gap:var(--gap);overflow:var(--overflow)}
  .e-con>.e-con-inner{display:flex;flex-direction:column;gap:var(--gap);width:100%;max-width:var(--container-max-width,1140px);margin-inline:auto}
  .elementor-widget{position:relative}
  .elementor-widget:not(:last-child){margin-block-end:20px}
  .elementor-section{position:relative}
  .elementor-container{display:flex;margin-inline:auto;position:relative}
  .elementor-section-boxed>.elementor-container{max-width:1140px}
  .elementor-column{display:flex;position:relative;min-height:1px;width:100%}
  .elementor-widget-wrap{display:flex;flex-wrap:wrap;width:100%;position:relative;align-content:flex-start}
  .elementor-widget-wrap>.elementor-element{width:100%}
  .elementor-kit-5 h1,.elementor-kit-5 h2,.elementor-kit-5 h3{font-family:Georgia,serif;font-weight:600}
  .elementor-kit-5 a{color:#0a58ca}`;
const widget = (inner) => `<div class="elementor-element elementor-widget elementor-widget-scroll-craft" data-element_type="widget"><div class="elementor-widget-container">${inner}</div></div>`;
const elementorContainer = (boxed) => (inner) => `<style>${THEME_COMMON}${ELEMENTOR_CSS}</style>
<div data-elementor-type="wp-page" class="elementor elementor-kit-5 elementor-42">
<div class="elementor-element e-con ${boxed ? "e-con-boxed" : "e-con-full"} e-parent" data-element_type="container">${boxed ? '<div class="e-con-inner">' : ""}
${PROBES}${SPACER}${widget(inner)}${SPACER}${boxed ? "</div>" : ""}</div></div>`;
const elementorLegacy = (overflow) => (inner) => `<style>${THEME_COMMON}${ELEMENTOR_CSS}</style>
<div data-elementor-type="wp-page" class="elementor elementor-kit-5 elementor-42">
<section class="elementor-section elementor-top-section elementor-section-boxed"${overflow ? ' style="overflow:hidden"' : ""}>
<div class="elementor-container elementor-column-gap-default"><div class="elementor-column elementor-col-100 elementor-top-column"><div class="elementor-widget-wrap elementor-element-populated">
${PROBES}${SPACER}${widget(inner)}${SPACER}</div></div></div></section></div>`;

const HOSTS = {
  "block-theme": blockTheme(true), "block-narrow": blockTheme(false),
  "classic-theme": classicTheme(false), "classic-overflow": classicTheme(true),
  "elementor-full": elementorContainer(false), "elementor-boxed": elementorContainer(true),
  "elementor-legacy": elementorLegacy(false), "elementor-overflow": elementorLegacy(true),
};
export const HOST_KINDS = Object.keys(HOSTS);
/** Hosts where pinning is expected to work, and where it is expected to break. */
export const PINS_OK = HOST_KINDS.filter((k) => !/overflow/.test(k));
export const PINS_BROKEN = HOST_KINDS.filter((k) => /overflow/.test(k));

/** A whole page: host markup + optional engine assets + mount script. */
export function page(kind, inner, { engine = "scoped", mount = "ScrollCraft.mountAll();", extraHead = "" } = {}) {
  const assets = engine === "none" ? { head: "", tail: "" } : {
    head: `<link rel="stylesheet" href="/scrollcraft.css">`,
    tail: `<script src="/scrollcraft.js"></script><script>${mount}</script>`,
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><title>${kind}</title>${extraHead}${assets.head}</head><body>${host(kind, inner)}${assets.tail}</body></html>`;
}
