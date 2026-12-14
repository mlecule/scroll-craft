/**
 * Scroll Craft scene schema, version 3: the validator.
 *
 * Each version is a strict superset of the one before. Version 1 scenes (saved
 * by Scroll Craft 0.1.x and 0.2.0) and version 2 scenes (0.3.x) stay valid and
 * are normalised to version 3.
 * New in 2: layer `name` and `hidden`, root `spans` (per-device scroll length).
 * New in 3: root `layout` and `motionControl`; layer `ease` and `fx`; layer
 * types `image` and `stat` with their own keys (`image`, `alt`, `decorative`,
 * `direction`, `depth`, `scaleTo`, `rotateTo`, `value`, `suffix`).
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

export const SCENE_VERSION = 3;
export const SUPPORTED_VERSIONS = Object.freeze([1, 2, 3]);
export const LAYOUTS = Object.freeze(["stage", "hero", "cta", "split", "gallery", "horizontal", "sequence", "typographic", "parallax", "product", "reveal"]);
export const EASES = Object.freeze(["smooth", "linear", "in", "out", "in-out", "expo", "back"]);
export const FXS = Object.freeze(["rise", "fade", "scale", "zoom", "slide-left", "slide-right"]);
export const DIRECTIONS = Object.freeze(["up", "down", "left", "right", "iris"]);
export const LAYER_TYPES = Object.freeze(["heading", "text", "button", "image", "stat"]);
export const LIMITS = Object.freeze({
  maxJsonChars: 20000, maxLayers: 12,
  titleMax: 120, nameMax: 60, headingMax: 160, textMax: 600, buttonMax: 60, urlMax: 2048,
  altMax: 200, captionMax: 160, statLabelMax: 80, suffixMax: 8, statValueMax: 999999999,
  depthMax: 0.6, scaleMin: 0.5, scaleMax: 2.5, rotateMax: 30,
  spanMin: 1.5, spanMax: 8, overlayMax: 0.85,
});

const DEFAULT_PALETTE = Object.freeze({ canvas: "#0b0c10", ink: "#f4f2ef", accent: "#d8ff3e" });
export const KEYS = { root: ["version", "title", "span", "spans", "align", "background", "palette", "layers", "layout", "motionControl", "inlineFormat"], background: ["type", "image", "video", "poster", "overlay"], palette: ["canvas", "ink", "accent"], layer: ["type", "text", "effect", "from", "to", "level", "url", "name", "hidden", "ease", "fx", "image", "alt", "decorative", "direction", "depth", "scaleTo", "rotateTo", "value", "suffix"], spans: ["tablet", "mobile"] };
const V2_ROOT = ["spans"];
const V2_LAYER = ["name", "hidden"];
const V3_ROOT = ["layout", "motionControl", "inlineFormat"];
const V3_LAYER = ["ease", "fx", "image", "alt", "decorative", "direction", "depth", "scaleTo", "rotateTo", "value", "suffix"];
const IMAGE_ONLY = ["image", "alt", "decorative", "direction", "depth", "scaleTo", "rotateTo"];
const STAT_ONLY = ["value", "suffix"];
const ROOT_KEYS = KEYS.root;
const BG_KEYS = ["type", "image", "video", "poster", "overlay"];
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

  checkKeys(input, ROOT_KEYS, "");

  if (input.version === undefined) err("version", "required", "version is required.");
  else if (!SUPPORTED_VERSIONS.includes(input.version)) err("version", "enum", `Unsupported scene version (this validator understands ${SUPPORTED_VERSIONS.join(" and ")}).`);
  const isV1 = input.version === 1;
  const isV3 = input.version === 3;
  if (isV1) { for (const k of V2_ROOT) if (input[k] !== undefined) err(k, "not_allowed", `"${k}" needs scene version 2.`); }
  if (!isV3) { for (const k of V3_ROOT) if (input[k] !== undefined) err(k, "not_allowed", `"${k}" needs scene version 3.`); }

  const scene = { version: SCENE_VERSION, title: "", span: 3, spans: { tablet: null, mobile: null }, align: "left", layout: "stage", motionControl: false, inlineFormat: false, background: null, palette: { ...DEFAULT_PALETTE }, layers: [] };
  if (isV3) {
    scene.layout = enumOf(input.layout, LAYOUTS, "layout", "stage");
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
  const bg = { type: "color", image: null, video: null, poster: null, overlay: 0.35 };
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
        ease: "smooth", fx: "rise", image: null, alt: "", decorative: false, direction: "up", depth: 0, scaleTo: null, rotateTo: null, value: null, suffix: "" };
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
