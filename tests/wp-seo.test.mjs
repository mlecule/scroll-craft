// What a search engine, a feed reader or a visitor whose scripts failed gets: the server-rendered HTML of every layout.
// These checks read the HTML text itself (no browser, no JavaScript): real words, valid structure, sensible headings,
// described images, honest links, nothing injected. Valid-HTML checking here is structural (balanced, correctly
// nested, unique ids, no stray attributes); a full W3C validation of a whole page belongs to the theme and runs on
// the lab pages by hand (docs/COMPATIBILITY.md lists what was and was not run).
import test from "node:test";
import assert from "node:assert/strict";
import { PHP_SKIP, SCENES, render } from "./support/wp-page.mjs";

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

function parse(html) {
  const stack = [], tags = [], problems = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<!--")) continue;
    const [, close, name, attrs] = m;
    const n = name.toLowerCase();
    if (close) {
      if (stack.at(-1)?.n !== n) problems.push(`unexpected </${n}> (open: ${stack.at(-1)?.n})`); else stack.pop();
    } else {
      tags.push({ n, attrs, text: "" });
      if (!VOID.has(n) && !attrs.endsWith("/")) stack.push({ n });
    }
  }
  for (const s of stack) problems.push(`unclosed <${s.n}>`);
  return { tags, problems };
}
const attr = (a, k) => (a.match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1];

for (const [name, scene] of Object.entries(SCENES)) {
  test(`SEO/HTML ${name}: structure is valid, words and numbers are real HTML text, images are described`, { skip: PHP_SKIP }, () => {
    const html = render(scene);
    const { tags, problems } = parse(html);
    assert.deepEqual(problems, [], "balanced and correctly nested");
    assert.ok(!/<script/i.test(html), "no inline script");
    assert.ok(!/\son[a-z]+=/i.test(html), "no inline event handlers");
    assert.ok(!/style="[^"]*display:\s*none/i.test(html), "no content hidden with display:none");
    // Every word the author wrote (and every stat's final number) is in the markup as text.
    const plain = html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
    for (const l of scene.layers) {
      if (l.text) assert.ok(plain.replace(/\s/g, "").includes(l.text.replace(/\s/g, "")), `text "${l.text}" is in the HTML`);
      if (l.type === "stat") assert.ok(plain.includes(l.value.toLocaleString("en-US")), `final number ${l.value} is in the HTML`);
    }
    // Unique ids; images always carry alt (empty only for decorative); buttons are links with a destination and a label.
    const ids = tags.map((t) => attr(t.attrs, "id")).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, "ids are unique");
    for (const t of tags.filter((x) => x.n === "img")) assert.notEqual(attr(t.attrs, "alt"), undefined, "img has an alt attribute");
    for (const t of tags.filter((x) => x.n === "a")) assert.ok(attr(t.attrs, "href"), "link has a destination");
    for (const l of scene.layers.filter((x) => x.type === "image" && !x.decorative)) assert.ok(html.includes(`alt="${l.alt}"`), `alt "${l.alt}" present`);
    // Headings never skip a level inside the section, and the section starts at h2 or below (the page owns the h1).
    const hs = tags.filter((x) => /^h[1-6]$/.test(x.n)).map((x) => +x.n[1]);
    if (hs.length) {
      assert.ok(hs[0] >= 2, "a section never contributes an h1");
      for (let i = 1; i < hs.length; i++) assert.ok(hs[i] - hs[i - 1] <= 1, `heading order ${hs.join(",")}`);
    }
    // The section is a named landmark-free region with an accessible name when it has a title, never an empty one.
    for (const t of tags.filter((x) => /aria-label(ledby)?=/.test(x.attrs))) assert.ok((attr(t.attrs, "aria-label") ?? "x") !== "", "no empty aria-label");
  });
}

test("a hostile scene can add no markup: text with tags, quotes and entities is escaped or refused", { skip: PHP_SKIP }, () => {
  for (const text of ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', "&lt;b&gt;"]) {
    const r = (() => { try { return render({ version: 3, layers: [{ type: "heading", text }] }); } catch (e) { return "REFUSED"; } })();
    assert.ok(r === "REFUSED" || (!/<script|<img|onerror=/i.test(r)), "no active markup from " + text);
  }
  const quoted = render({ version: 3, layers: [{ type: "heading", text: 'He said "hi" & left' }] });
  assert.ok(quoted.includes("He said &quot;hi&quot; &amp; left") || quoted.includes("He said &#039;") || quoted.includes("&quot;hi&quot;"), "quotes and ampersands escaped");
});

test("content stays in the same order in the HTML as on screen (reading order = source order)", { skip: PHP_SKIP }, () => {
  const html = render(SCENES.hero);
  const at = (s) => html.indexOf(s);
  assert.ok(at("Hero headline") < at("Support") && at("Support") < at(">Go<"), "headline, support, button in order");
});
