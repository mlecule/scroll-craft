/**
 * Scroll Craft scene schema, version 4: the validator.
 *
 * Each version is a strict superset of the one before. Version 1 scenes (saved
 * by Scroll Craft 0.1.x and 0.2.0), version 2 (0.3.x) and version 3 (0.4.0 to 1.0.0-rc.1) scenes
 * stay valid and are normalised to version 4.
 * New in 2: layer `name` and `hidden`, root `spans` (per-device scroll length).
 * New in 3: root `layout` and `motionControl`; layer `ease` and `fx`; layer
 * types `image` and `stat` with their own keys (`image`, `alt`, `decorative`,
 * `direction`, `depth`, `scaleTo`, `rotateTo`, `value`, `suffix`).
 * New in 4 (1.0.0): root `design` (vertical and responsive text position, text width, relative type
 * scale, statistic layout, split proportion, picture ratio and height, portable heading and body typography),
 * background `want` (a picture or video still to be attached after an import), layer `together` (share the
 * previous piece's step), `x` `y` `w` (placement of a picture), `textSize`, `align` and stat `prefix`.
 * New in 5 (1.0.0-rc.4): layout `free`: every piece may be placed (`x` `y` `w`), turned (`rot`), anchored (`anchor`), faded
 * (`opacity`) and coloured (`color`), with `tablet` and `mobile` overrides of `x` `y` `w` `rot` `textSize` `anchor`.
 * Keys from a newer version are refused in an older document, so a document can
 * never claim to be version 2 while needing a version 3 reader. `minimalVersion()`
 * returns the lowest version that can express a scene: editors save that, so
 * content that does not use version 3 features still opens in 0.3.x (rollback).
 *
 * A *scene* is the one validated shape that editor UIs, the PHP renderer,
 * import/export and any optional automation all share. Nothing else may reach
 * the renderer. The PHP validator in the WordPress plugin implements exactly
 * this specification; tests run the same fixtures through both.
 *
 * Principles
 *  - Closed world: unknown keys are errors, never ignored and never passed on.
 *  - Plain text only: no markup in any string. Output is still escaped.
 *  - No URLs to media: media are Media Library attachment IDs, resolved on the
 *    server at render time. The only URL a scene can hold is a button link.
 *  - Bounded: size, array lengths, string lengths and number ranges all capped.
 *  - Pure: no I/O, no globals, no dependencies.
 *
 * validateScene(input) -> { ok, errors: [{path, code, message}], scene }
 * On ok === false, `scene` is null. On ok === true, `scene` is the normalised
 * scene with every default filled in.
 *
 * Error codes: type, required, unknown_key, unsupported_feature, enum, range,
 * length, format, not_allowed, too_many, too_large, markup_not_allowed.
 */

export const SCENE_VERSION = 4;
export const SUPPORTED_VERSIONS = Object.freeze([1, 2, 3, 4, 5]);
export const ANCHORS = Object.freeze(["tl", "tc", "tr", "ml", "c", "mr", "bl", "bc", "br"]);
export const LAYOUTS = Object.freeze(["stage", "hero", "cta", "split", "gallery", "horizontal", "sequence", "typographic", "parallax", "product", "reveal", "free"]);
export const EASES = Object.freeze(["smooth", "linear", "in", "out", "in-out", "expo", "back"]);
export const FXS = Object.freeze(["rise", "fade", "scale", "zoom", "slide-left", "slide-right"]);
export const DIRECTIONS = Object.freeze(["up", "down", "left", "right", "iris"]);
export const LAYER_TYPES = Object.freeze(["heading", "text", "button", "image", "stat"]);
export const VPOS = Object.freeze(["top", "middle", "bottom"]);
export const HALIGN = Object.freeze(["left", "center", "right"]);
export const STATS = Object.freeze(["stack", "row", "grid"]);
export const RATIOS = Object.freeze(["auto", "1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "21:9"]);
export const FITS = Object.freeze(["cover", "contain"]);
export const TRANSFORMS = Object.freeze(["none", "uppercase", "lowercase", "capitalize"]);
export const SIZE_UNITS = Object.freeze(["rem", "vw"]);
/** A font family NAME only: no quotes, URLs or anything that can end a CSS value. */
export const FONT_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$/;
export const LIMITS = Object.freeze({
  maxJsonChars: 20000, maxLayers: 12,
  titleMax: 120, nameMax: 60, headingMax: 160, textMax: 600, buttonMax: 60, urlMax: 2048,
  altMax: 200, captionMax: 160, statLabelMax: 80, suffixMax: 8, statValueMax: 999999999,
  depthMax: 0.6, scaleMin: 0.5, scaleMax: 2.5, rotateMax: 30,
  spanMin: 1.5, spanMax: 8, overlayMax: 0.85,
});

const DEFAULT_PALETTE = Object.freeze({ canvas: "#0b0c10", ink: "#f4f2ef", accent: "#d8ff3e" });
export const KEYS = { root: ["version", "title", "span", "spans", "align", "background", "palette", "layers", "layout", "motionControl", "inlineFormat", "design"], background: ["type", "image", "video", "poster", "overlay", "want"], palette: ["canvas", "ink", "accent"], layer: ["type", "text", "effect", "from", "to", "level", "url", "name", "hidden", "ease", "fx", "image", "alt", "decorative", "direction", "depth", "scaleTo", "rotateTo", "value", "suffix", "together", "x", "y", "w", "textSize", "align", "prefix", "rot", "anchor", "opacity", "color", "tablet", "mobile"], spans: ["tablet", "mobile"], design: ["vpos", "vposTablet", "vposMobile", "alignTablet", "alignMobile", "measure", "scale", "stats", "statCols", "split", "ratio", "mediaHeight", "fit", "heading", "body"], type: ["font", "weight", "size", "sizeTablet", "sizeMobile", "unit", "lh", "ls", "transform"] };
const V4_ROOT = ["design"];
const V4_LAYER = ["together", "x", "y", "w", "textSize", "align", "prefix"];
const V5_LAYER = ["rot", "anchor", "opacity", "color", "tablet", "mobile"];
const DEVICE_KEYS = ["x", "y", "w", "rot", "textSize", "anchor"];
const V2_ROOT = ["spans"];
const V2_LAYER = ["name", "hidden"];
const V3_ROOT = ["layout", "motionControl", "inlineFormat"];
const V3_LAYER = ["ease", "fx", "image", "alt", "decorative", "direction", "depth", "scaleTo", "rotateTo", "value", "suffix"];
const IMAGE_ONLY = ["image", "alt", "decorative", "direction", "depth", "scaleTo", "rotateTo"];
const STAT_ONLY = ["value", "suffix", "prefix"];
const ROOT_KEYS = KEYS.root;
const BG_KEYS = KEYS.background;
const PALETTE_KEYS = ["canvas", "ink", "accent"];
const LAYER_KEYS = KEYS.layer;
const SPANS_KEYS = KEYS.spans;
// Things people (or tools) will try to smuggle in. Named so the message is useful.
const UNSUPPORTED = new Set(["mode", "worldflight", "html", "rawhtml", "css", "customcss", "style", "class", "classname", "js", "script", "onclick", "attributes", "attrs", "id", "src", "href", "iframe", "embed"]);

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isInt = (v) => typeof v === "number" && Number.isInteger(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const round4 = (n) => Math.round(n * 10000) / 10000;

export function validateScene(input) {
  const errors = [];
  const err = (path, code, message) => errors.push({ path, code, message });

  if (!isObj(input)) { err("", "type", "A scene must be an object."); return { ok: false, errors, scene: null }; }
  let size = 0;
  try { size = JSON.stringify(input).length; } catch { err("", "type", "Scene is not serialisable."); return { ok: false, errors, scene: null }; }
  if (size > LIMITS.maxJsonChars) { err("", "too_large", `Scene is larger than ${LIMITS.maxJsonChars} characters.`); return { ok: false, errors, scene: null }; }

  const checkKeys = (obj, allowed, path) => {
    for (const k of Object.keys(obj)) {
      if (allowed.includes(k)) continue;
      const p = path ? `${path}.${k}` : k;
      if (UNSUPPORTED.has(k.toLowerCase())) err(p, "unsupported_feature", `"${k}" is not supported in scenes (no raw HTML, CSS, scripts or modes).`);
      else err(p, "unknown_key", `Unknown property "${k}".`);
    }
  };
  const enumOf = (v, list, path, def) => {
    if (v === undefined) return def;
    if (typeof v !== "string") { err(path, "type", "Must be a string."); return def; }
    if (!list.includes(v)) { err(path, "enum", `Must be one of: ${list.join(", ")}.`); return def; }
    return v;
  };
  const num = (v, min, max, path, def) => {
    if (v === undefined) return def;
    if (!isNum(v)) { err(path, "type", "Must be a finite number."); return def; }
    if (v < min || v > max) { err(path, "range", `Must be between ${min} and ${max}.`); return def; }
    return round4(v);
  };
  const attachment = (v, path) => {
    if (v === undefined) return null;
    if (!isInt(v)) { err(path, "type", "Must be a Media Library attachment ID (a whole number)."); return null; }
    if (v < 1 || v > 2147483647) { err(path, "range", "Must be a positive attachment ID."); return null; }
    return v;
  };
  const plain = (v, min, max, path, { multiline = false } = {}) => {
    if (typeof v !== "string") { err(path, "type", "Must be text."); return ""; }
    const bad = multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/ : /[\u0000-\u001F\u007F]/;
    if (bad.test(v)) { err(path, "format", "Contains control characters."); return ""; }
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(v)) { err(path, "format", "Contains invalid text encoding."); return ""; }
    if (/<\s*\/?\s*[a-zA-Z!?]/.test(v)) { err(path, "markup_not_allowed", "Text is plain text: HTML tags are not allowed."); return ""; }
    const len = [...v].length;
    if (len < min || len > max) { err(path, "length", `Must be ${min} to ${max} characters.`); return ""; }
    return v;
  };
  const color = (v, path, def) => {
    if (v === undefined) return def;
    if (typeof v !== "string") { err(path, "type", "Must be a colour string like #1a2b3c."); return def; }
    if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v)) { err(path, "format", "Must be #rgb or #rrggbb."); return def; }
    let c = v.toLowerCase();
    if (c.length === 4) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return c;
  };
  const link = (v, path) => {
    if (typeof v !== "string") { err(path, "type", "Must be a link."); return ""; }
    if (v.length > LIMITS.urlMax) { err(path, "length", `Link is longer than ${LIMITS.urlMax} characters.`); return ""; }
    const ok = /^https?:\/\/[A-Za-z0-9.\-]+(?::\d{1,5})?(?:[/?#][\x21-\x7E]*)?$/.test(v) && !/["'<>\\`]/.test(v)
      || /^\/(?!\/)[\x21-\x7E]*$/.test(v) && !/["'<>\\`]/.test(v)
      || /^#[A-Za-z0-9_\-]{1,100}$/.test(v)
      || /^mailto:[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/.test(v)
      || /^tel:\+?[0-9\-]{3,25}$/.test(v);
    if (!ok) { err(path, "format", "Link must start with http://, https://, /, #, mailto: or tel:, and use only plain URL characters."); return ""; }
    return v;
  };

  const typeStyle = (t, path) => {
    const out = Object.fromEntries(KEYS.type.map((k) => [k, null]));
    if (!isObj(t)) { err(path, "type", "Must be an object."); return out; }
    checkKeys(t, KEYS.type, path);
    if (t.font !== undefined) {
      if (typeof t.font !== "string") err(`${path}.font`, "type", "Must be a font family name.");
      else if (!FONT_RE.test(t.font)) err(`${path}.font`, "format", "A font family name uses letters, digits, spaces, dots, dashes and underscores only (no quotes, URLs or CSS).");
      else out.font = t.font;
    }
    if (t.weight !== undefined) {
      if (!isInt(t.weight) || t.weight < 100 || t.weight > 900 || t.weight % 100 !== 0) err(`${path}.weight`, "range", "Must be 100, 200 ... 900.");
      else out.weight = t.weight;
    }
    for (const k of ["size", "sizeTablet", "sizeMobile"]) out[k] = num(t[k], 0.5, 24, `${path}.${k}`, null);
    if (t.unit !== undefined) out.unit = enumOf(t.unit, SIZE_UNITS, `${path}.unit`, "rem");
    out.lh = num(t.lh, 0.8, 2.5, `${path}.lh`, null);
    out.ls = num(t.ls, -0.1, 0.5, `${path}.ls`, null);
    if (t.transform !== undefined) out.transform = enumOf(t.transform, TRANSFORMS, `${path}.transform`, "none");
    return out;
  };
  const design = (d) => {
    const out = emptyDesign();
    if (!isObj(d)) { err("design", "type", "Must be an object."); return out; }
    checkKeys(d, KEYS.design, "design");
    for (const k of ["vpos", "vposTablet", "vposMobile"]) if (d[k] !== undefined) out[k] = enumOf(d[k], VPOS, `design.${k}`, "bottom");
    for (const k of ["alignTablet", "alignMobile"]) if (d[k] !== undefined) out[k] = enumOf(d[k], HALIGN, `design.${k}`, "left");
    out.measure = num(d.measure, 16, 80, "design.measure", null);
    out.scale = num(d.scale, 0.5, 1.6, "design.scale", null);
    out.split = num(d.split, 25, 75, "design.split", null);
    out.mediaHeight = num(d.mediaHeight, 30, 90, "design.mediaHeight", null);
    if (d.stats !== undefined) out.stats = enumOf(d.stats, STATS, "design.stats", "stack");
    if (d.ratio !== undefined) out.ratio = enumOf(d.ratio, RATIOS, "design.ratio", "auto");
    if (d.fit !== undefined) out.fit = enumOf(d.fit, FITS, "design.fit", "cover");
    if (d.statCols !== undefined) {
      if (!isInt(d.statCols)) err("design.statCols", "type", "Must be a whole number from 1 to 4.");
      else if (d.statCols < 1 || d.statCols > 4) err("design.statCols", "range", "Must be between 1 and 4.");
      else out.statCols = d.statCols;
    }
    for (const k of ["heading", "body"]) if (d[k] !== undefined) out[k] = typeStyle(d[k], `design.${k}`);
    return out;
  };

  checkKeys(input, ROOT_KEYS, "");

  if (input.version === undefined) err("version", "required", "version is required.");
  else if (!SUPPORTED_VERSIONS.includes(input.version)) err("version", "enum", `Unsupported scene version (this validator understands ${SUPPORTED_VERSIONS.join(" and ")}).`);
  const isV1 = input.version === 1;
  const isV3 = input.version === 3 || input.version === 4 || input.version === 5;
  const isV4 = input.version === 4 || input.version === 5;
  const isV5 = input.version === 5;
  if (isV1) { for (const k of V2_ROOT) if (input[k] !== undefined) err(k, "not_allowed", `"${k}" needs scene version 2.`); }
  if (!isV3) { for (const k of V3_ROOT) if (input[k] !== undefined) err(k, "not_allowed", `"${k}" needs scene version 3.`); }

  if (!isV4) { for (const k of V4_ROOT) if (input[k] !== undefined) err(k, "not_allowed", `"${k}" needs scene version 4.`); }

  const scene = { version: SCENE_VERSION, title: "", span: 3, spans: { tablet: null, mobile: null }, align: "left", layout: "stage", motionControl: false, inlineFormat: false, background: null, palette: { ...DEFAULT_PALETTE }, design: emptyDesign(), layers: [] };
  if (isV4 && input.design !== undefined) scene.design = design(input.design);
  if (isV3) {
    scene.layout = enumOf(input.layout, LAYOUTS, "layout", "stage");
    if (scene.layout === "free" && !isV5) err("layout", "not_allowed", "The free layout needs scene version 5.");
    if (input.motionControl !== undefined) { if (typeof input.motionControl !== "boolean") err("motionControl", "type", "Must be true or false."); else scene.motionControl = input.motionControl; }
    if (input.inlineFormat !== undefined) { if (typeof input.inlineFormat !== "boolean") err("inlineFormat", "type", "Must be true or false."); else scene.inlineFormat = input.inlineFormat; }
  }

  if (input.title !== undefined) scene.title = plain(input.title, 0, LIMITS.titleMax, "title");
  scene.span = num(input.span, LIMITS.spanMin, LIMITS.spanMax, "span", 3);
  if (input.spans !== undefined && !isV1) {
    if (!isObj(input.spans)) err("spans", "type", "Must be an object.");
    else {
      checkKeys(input.spans, SPANS_KEYS, "spans");
      for (const k of SPANS_KEYS) scene.spans[k] = num(input.spans[k], LIMITS.spanMin, LIMITS.spanMax, `spans.${k}`, null);
    }
  }
  scene.align = enumOf(input.align, ["left", "center", "right"], "align", "left");

  // background
  const bg = { type: "color", image: null, video: null, poster: null, overlay: 0.35, want: null };
  if (input.background !== undefined) {
    if (!isObj(input.background)) err("background", "type", "Must be an object.");
    else {
      const b = input.background;
      checkKeys(b, BG_KEYS, "background");
      bg.type = enumOf(b.type, ["color", "image", "video"], "background.type", "color");
      bg.image = attachment(b.image, "background.image");
      bg.video = attachment(b.video, "background.video");
      bg.poster = attachment(b.poster, "background.poster");
      bg.overlay = num(b.overlay, 0, LIMITS.overlayMax, "background.overlay", 0.35);
      if (bg.type === "image" && b.image === undefined) err("background.image", "required", "An image is required when the background type is image.");
      if (bg.type === "video" && b.video === undefined) err("background.video", "required", "A video is required when the background type is video.");
      if (b.want !== undefined) {
        if (!isV4) err("background.want", "not_allowed", '"want" needs scene version 4.');
        else {
          bg.want = enumOf(b.want, ["image", "video"], "background.want", "image");
          if (bg.type !== "color") err("background.want", "not_allowed", "Only used while the background is a plain colour waiting for media.");
        }
      }
      if (bg.type !== "image" && b.image !== undefined) err("background.image", "not_allowed", "Only allowed when the background type is image.");
      if (bg.type !== "video" && b.video !== undefined) err("background.video", "not_allowed", "Only allowed when the background type is video.");
      if (bg.type !== "video" && b.poster !== undefined) err("background.poster", "not_allowed", "Only allowed when the background type is video.");
    }
  }
  scene.background = bg;

  // palette
  if (input.palette !== undefined) {
    if (!isObj(input.palette)) err("palette", "type", "Must be an object.");
    else {
      checkKeys(input.palette, PALETTE_KEYS, "palette");
      for (const k of PALETTE_KEYS) scene.palette[k] = color(input.palette[k], `palette.${k}`, DEFAULT_PALETTE[k]);
    }
  }

  // layers
  if (input.layers === undefined) err("layers", "required", "At least one layer is required.");
  else if (!Array.isArray(input.layers)) err("layers", "type", "Must be a list.");
  else if (input.layers.length < 1) err("layers", "required", "At least one layer is required.");
  else if (input.layers.length > LIMITS.maxLayers) err("layers", "too_many", `At most ${LIMITS.maxLayers} layers.`);
  else {
    input.layers.forEach((l, i) => {
      const path = `layers[${i}]`;
      if (!isObj(l)) { err(path, "type", "Each layer must be an object."); return; }
      checkKeys(l, LAYER_KEYS, path);
      const type = l.type === undefined ? (err(`${path}.type`, "required", "type is required."), "text") : enumOf(l.type, isV3 ? LAYER_TYPES : ["heading", "text", "button"], `${path}.type`, "text");
      const max = type === "heading" ? LIMITS.headingMax : type === "button" ? LIMITS.buttonMax : type === "image" ? LIMITS.captionMax : type === "stat" ? LIMITS.statLabelMax : LIMITS.textMax;
      const out = { type, text: "", effect: "rise", from: 0, to: null, level: null, url: null, name: "", hidden: false,
        ease: "smooth", fx: "rise", image: null, alt: "", decorative: false, direction: "up", depth: 0, scaleTo: null, rotateTo: null, value: null, suffix: "",
        prefix: "", together: false, x: null, y: null, w: null, textSize: null, align: null,
        rot: null, anchor: null, opacity: null, color: null, tablet: null, mobile: null };
      const free = scene.layout === "free";
      if (isV1) {
        for (const k of V2_LAYER) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", `"${k}" needs scene version 2.`);
      } else {
        if (l.name !== undefined) out.name = plain(l.name, 0, LIMITS.nameMax, `${path}.name`);
        if (l.hidden !== undefined) { if (typeof l.hidden !== "boolean") err(`${path}.hidden`, "type", "Must be true or false."); else out.hidden = l.hidden; }
      }
      if (!isV3) {
        for (const k of V3_LAYER) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", `"${k}" needs scene version 3.`);
      } else {
        out.ease = enumOf(l.ease, EASES, `${path}.ease`, "smooth");
        out.fx = enumOf(l.fx, FXS, `${path}.fx`, "rise");
        if (type === "image") {
          // A hidden image layer may wait for its picture (presets and imports leave such placeholders).
          const waiting = l.image === undefined && l.hidden === true;
          if (l.image === undefined) { if (!waiting) err(`${path}.image`, "required", "An image layer needs a Media Library image."); }
          else out.image = attachment(l.image, `${path}.image`);
          if (l.decorative !== undefined) { if (typeof l.decorative !== "boolean") err(`${path}.decorative`, "type", "Must be true or false."); else out.decorative = l.decorative; }
          if (out.decorative) { if (l.alt !== undefined && l.alt !== "") err(`${path}.alt`, "not_allowed", "A decorative image has no alternative text."); }
          else if (l.alt === undefined) { if (!waiting) err(`${path}.alt`, "required", "Describe the image (alternative text), or mark it decorative."); }
          else out.alt = plain(l.alt, 1, LIMITS.altMax, `${path}.alt`);
          out.direction = enumOf(l.direction, DIRECTIONS, `${path}.direction`, "up");
          if (l.direction !== undefined && l.effect !== "reveal") err(`${path}.direction`, "not_allowed", "Only used with the reveal effect.");
          out.depth = num(l.depth, -LIMITS.depthMax, LIMITS.depthMax, `${path}.depth`, 0);
          out.scaleTo = num(l.scaleTo, LIMITS.scaleMin, LIMITS.scaleMax, `${path}.scaleTo`, null);
          out.rotateTo = num(l.rotateTo, -LIMITS.rotateMax, LIMITS.rotateMax, `${path}.rotateTo`, null);
        } else {
          for (const k of IMAGE_ONLY) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", "Only image layers have this.");
        }
        if (type === "stat") {
          if (l.value === undefined) err(`${path}.value`, "required", "A stat needs a number.");
          else if (!isInt(l.value)) err(`${path}.value`, "type", "Must be a whole number.");
          else if (l.value < 0 || l.value > LIMITS.statValueMax) err(`${path}.value`, "range", `Must be between 0 and ${LIMITS.statValueMax}.`);
          else out.value = l.value;
          if (l.suffix !== undefined) out.suffix = plain(l.suffix, 0, LIMITS.suffixMax, `${path}.suffix`);
        } else {
          for (const k of STAT_ONLY) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", "Only stat layers have this.");
        }
      }
      if (!isV4) {
        for (const k of V4_LAYER) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", `"${k}" needs scene version 4.`);
      } else {
        if (l.together !== undefined) { if (typeof l.together !== "boolean") err(`${path}.together`, "type", "Must be true or false."); else out.together = l.together; }
        if (type === "image") {
          out.x = num(l.x, 0, 100, `${path}.x`, null); out.y = num(l.y, 0, 100, `${path}.y`, null); out.w = num(l.w, 8, 100, `${path}.w`, null);
          for (const k of ["textSize", "align"]) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", "Not available for pictures.");
        } else {
          if (free) { out.x = num(l.x, 0, 100, `${path}.x`, null); out.y = num(l.y, 0, 100, `${path}.y`, null); out.w = num(l.w, 8, 100, `${path}.w`, null); }
          else for (const k of ["x", "y", "w"]) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", "Only picture layers can be placed (or any piece in the free layout).");
          out.textSize = num(l.textSize, 0.5, 2.5, `${path}.textSize`, null);
          if (l.align !== undefined) out.align = enumOf(l.align, HALIGN, `${path}.align`, "left");
        }
        if (l.prefix !== undefined && type === "stat") out.prefix = plain(l.prefix, 0, LIMITS.suffixMax, `${path}.prefix`);
      }
      if (!free) {
        for (const k of V5_LAYER) if (l[k] !== undefined) err(`${path}.${k}`, "not_allowed", `"${k}" is only used in the free layout.`);
      } else {
        out.rot = num(l.rot, -180, 180, `${path}.rot`, null);
        out.opacity = num(l.opacity, 0.05, 1, `${path}.opacity`, null);
        if (l.anchor !== undefined) out.anchor = enumOf(l.anchor, ANCHORS, `${path}.anchor`, "c");
        if (l.color !== undefined) {
          if (type === "image") err(`${path}.color`, "not_allowed", "Not available for pictures.");
          else if (typeof l.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(l.color)) err(`${path}.color`, "format", "Must be a colour like #ffffff.");
          else out.color = l.color.toLowerCase();
        }
        for (const dev of ["tablet", "mobile"]) {
          if (l[dev] === undefined) continue;
          if (!isObj(l[dev])) { err(`${path}.${dev}`, "type", "Must be an object."); continue; }
          checkKeys(l[dev], DEVICE_KEYS, `${path}.${dev}`);
          const o = {};
          for (const [k, lo, hi] of [["x", 0, 100], ["y", 0, 100], ["w", 8, 100], ["rot", -180, 180], ["textSize", 0.5, 2.5]]) {
            if (k === "textSize" && type === "image" && l[dev][k] !== undefined) { err(`${path}.${dev}.textSize`, "not_allowed", "Not available for pictures."); continue; }
            const v = num(l[dev][k], lo, hi, `${path}.${dev}.${k}`, null);
            if (v !== null) o[k] = v;
          }
          if (l[dev].anchor !== undefined) o.anchor = enumOf(l[dev].anchor, ANCHORS, `${path}.${dev}.anchor`, "c");
          out[dev] = Object.keys(o).length ? o : null;
        }
      }
      if (l.text === undefined) { if (type !== "image") err(`${path}.text`, "required", "text is required."); }
      else out.text = plain(l.text, type === "image" ? 0 : 1, max, `${path}.text`, { multiline: type === "text" });
      out.effect = enumOf(l.effect, ["rise", "kinetic", "reveal"], `${path}.effect`, "rise");
      if (l.effect === "kinetic" && type !== "heading") err(`${path}.effect`, "not_allowed", "Kinetic text is only available for headings.");
      if (l.effect === "reveal" && (type === "button" || type === "stat")) err(`${path}.effect`, "not_allowed", "Reveal is not available for buttons or stats.");
      const autoFrom = Math.min(round4(0.05 + i * 0.15), 0.9);
      out.from = num(l.from, 0, 0.95, `${path}.from`, autoFrom);
      if (l.to !== undefined) {
        out.to = num(l.to, 0.02, 1, `${path}.to`, null);
        if (out.to !== null && out.to <= out.from) { err(`${path}.to`, "range", "to must be greater than from."); out.to = null; }
      }
      if (type === "heading") {
        if (l.level === undefined) out.level = 2;
        else if (!isInt(l.level)) err(`${path}.level`, "type", "Must be 2, 3 or 4.");
        else if (l.level < 2 || l.level > 4) err(`${path}.level`, "enum", "Must be 2, 3 or 4.");
        else out.level = l.level;
      } else if (l.level !== undefined) err(`${path}.level`, "not_allowed", "Only headings have a level.");
      if (type === "button") {
        if (l.url === undefined) err(`${path}.url`, "required", "A button needs a link.");
        else out.url = link(l.url, `${path}.url`);
      } else if (l.url !== undefined) err(`${path}.url`, "not_allowed", "Only buttons have a link.");
      scene.layers.push(out);
    });
  }

  return errors.length ? { ok: false, errors, scene: null } : { ok: true, errors: [], scene };
}

/**
 * The lowest scene version that can express this normalised scene. Editors save
 * this version, so a scene that does not use version 3 features is still readable
 * by Scroll Craft 0.3.x if the plugin is rolled back.
 */
export function minimalVersion(scene) {
  if (scene.layout === "free") return 5;
  if (Object.keys(designInput(scene.design)).length || scene.background?.want) return 4;
  for (const l of scene.layers) {
    if (l.together || l.align || l.prefix || l.x != null || l.y != null || l.w != null || l.textSize != null) return 4;
  }
  if (scene.layout !== "stage" || scene.motionControl || scene.inlineFormat) return 3;
  for (const l of scene.layers) {
    if (l.type === "image" || l.type === "stat" || l.ease !== "smooth" || l.fx !== "rise") return 3;
  }
  return 2;
}

/** Parse + validate a JSON string (what blocks store and what import/export uses). */
export function validateSceneJson(text) {
  if (typeof text !== "string") return { ok: false, errors: [{ path: "", code: "type", message: "Expected JSON text." }], scene: null };
  if (text.length > LIMITS.maxJsonChars * 2) return { ok: false, errors: [{ path: "", code: "too_large", message: "Too large." }], scene: null };
  let v;
  try { v = JSON.parse(text); } catch { return { ok: false, errors: [{ path: "", code: "type", message: "Not valid JSON." }], scene: null }; }
  return validateScene(v);
}

/** A design with nothing set. */
export function emptyDesign() { return Object.fromEntries(KEYS.design.map((k) => [k, null])); }

/** The compact form of a normalised design: only values that are set. */
export function designInput(design) {
  const out = {};
  if (!design) return out;
  for (const k of KEYS.design) {
    const v = design[k];
    if (v === null || v === undefined) continue;
    if (k === "heading" || k === "body") {
      const t = Object.fromEntries(KEYS.type.filter((tk) => v[tk] !== null && v[tk] !== undefined).map((tk) => [tk, v[tk]]));
      if (Object.keys(t).length) out[k] = t;
    } else out[k] = v;
  }
  return out;
}
