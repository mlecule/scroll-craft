#!/usr/bin/env node
/**
 * scrollcraft asset generator: kie.ai unified jobs API.
 *
 *   POST https://api.kie.ai/api/v1/jobs/createTask   { model, input }
 *   GET  https://api.kie.ai/api/v1/jobs/recordInfo?taskId=...
 *
 * COMMANDS
 *   still  <prompt> <out.png> [--ar 16:9] [--ref a.png]
 *          seedream/5-pro-text-to-image (or -image-to-image with --ref).
 *          Photoreal by default. Stills are cheap; generate, look, reroll.
 *
 *   shot   <prompt> <in.png> <out.mp4> [--tail b.png] [--dur 5]
 *          kling/v2-1-pro image-to-video. --tail pins the LAST frame, which is
 *          the whole trick behind a seamless chain: leg N's tail is leg N+1's
 *          head, so the cut between them is frame-identical and invisible.
 *
 *   probe  print account credit and exit.
 *
 * Env: KIE_AI_API_KEY, read from the project-root .env if not already set.
 *
 * Fork additions (docs/CHANGES-FROM-UPSTREAM.md): generation is optional and can
 * be hard-disabled (SCROLLCRAFT_DISABLE_GENERATION=1); the provider's content
 * safety check is on by default (--no-nsfw-check / SCROLLCRAFT_NSFW_CHECK=0 to
 * opt out); --dry-run prints the request without a key or network; downloads
 * are host-allowlisted, size-capped and redirect-checked
 * (SCROLLCRAFT_DOWNLOAD_HOSTS, SCROLLCRAFT_MAX_DOWNLOAD_MB).
 */

import fs from "node:fs";
import path from "node:path";
import { validateRemoteUrl } from "./lib/safe-url.mjs";
import { safeDownload } from "./lib/safe-download.mjs";

const API = "https://api.kie.ai";
const UPLOAD = "https://kieai.redpandaai.co/api/file-base64-upload";

const MODELS = {
  still:     "seedream/5-pro-text-to-image",
  stillEdit: "seedream/5-pro-image-to-image",
  shot:      "kling/v2-1-pro",
};

// ---------------------------------------------------------------- key ----
function findEnv(start) {
  let dir = path.resolve(start);
  for (let i = 0; i < 8; i++) {
    const p = path.join(dir, ".env");
    if (fs.existsSync(p)) return p;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return null;
}
function loadKey() {
  if (process.env.KIE_AI_API_KEY) return process.env.KIE_AI_API_KEY;
  const envPath = findEnv(process.cwd());
  if (!envPath) throw new Error("KIE_AI_API_KEY not set and no .env found walking up from " + process.cwd());
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*KIE_AI_API_KEY\s*=\s*(.+?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, "");
  }
  throw new Error("KIE_AI_API_KEY not found in " + envPath);
}
// The key is read lazily, on the first authenticated call. The original read it
// at import time, so even `--help` or a dry run failed without a key, which made
// "generation is optional" untrue for anyone running the script by hand.
let _headers;
function authHeaders() {
  if (!_headers) _headers = { "Content-Type": "application/json", Authorization: `Bearer ${loadKey()}` };
  return _headers;
}
const API_TIMEOUT_MS = 60_000;

// ------------------------------------------------------- fork safety rails ----
// Generation is OPTIONAL and spends money. These rails are fork additions.
//   SCROLLCRAFT_DISABLE_GENERATION=1   hard off: still/shot refuse to run
//   SCROLLCRAFT_NSFW_CHECK=0 or --no-nsfw-check
//                                      the provider's content-safety check is ON
//                                      by default; turning it off is explicit
//                                      and prints a warning
//   --dry-run                          print the request that WOULD be sent,
//                                      touch no network, need no key
const truthy = (v) => /^(1|true|yes|on)$/i.test(String(v || ""));
function generationDisabled() { return truthy(process.env.SCROLLCRAFT_DISABLE_GENERATION); }
function nsfwCheck(argv) {
  const off = argv.includes("--no-nsfw-check") || /^(0|false|no|off)$/i.test(String(process.env.SCROLLCRAFT_NSFW_CHECK || ""));
  if (off) process.stderr.write("WARNING: provider content-safety check is OFF for this request.\n");
  return !off;
}

// ------------------------------------------------------------- helpers ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function uploadLocal(file) {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw new Error("input not found: " + abs);
  const ext = path.extname(abs).slice(1).toLowerCase();
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const dataUrl = `data:${mime};base64,${fs.readFileSync(abs).toString("base64")}`;
  const res = await fetch(UPLOAD, {
    method: "POST", headers: authHeaders(), signal: AbortSignal.timeout(API_TIMEOUT_MS),
    body: JSON.stringify({ base64Data: dataUrl, uploadPath: "scrollcraft", fileName: path.basename(abs) }),
  });
  const j = await res.json();
  const url = j?.data?.downloadUrl || j?.data?.fileUrl || j?.data?.url;
  if (!url) throw new Error("upload failed: " + JSON.stringify(j));
  return url;
}

// A local path becomes a hosted URL; an https URL passes through after
// validation. Anything that looks like a URL but is not a safe https URL is
// rejected rather than silently treated as a local path.
const asUrl = (v) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? Promise.resolve(validateRemoteUrl(v).toString()) : uploadLocal(v));

async function createTask(model, input) {
  const res = await fetch(`${API}/api/v1/jobs/createTask`, {
    method: "POST", headers: authHeaders(), signal: AbortSignal.timeout(API_TIMEOUT_MS), body: JSON.stringify({ model, input }),
  });
  const j = await res.json();
  if (j.code !== 200 || !j?.data?.taskId) throw new Error(`createTask ${model}: ${JSON.stringify(j)}`);
  return j.data.taskId;
}

async function waitTask(taskId, { label = "job", timeoutMs = 15 * 60 * 1000 } = {}) {
  const t0 = Date.now();
  let delay = 4000;
  for (;;) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`${label}: timed out after ${Math.round((Date.now() - t0) / 1000)}s`);
    const res = await fetch(`${API}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, { headers: authHeaders(), signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    const j = await res.json();
    const d = j?.data || {};
    const state = d.state || d.status;
    if (state === "success") {
      let out = d.resultJson;
      if (typeof out === "string") { try { out = JSON.parse(out); } catch {} }
      const urls = out?.resultUrls || out?.result_urls || out?.urls || [];
      if (!urls.length) throw new Error(`${label}: success with no result url: ${JSON.stringify(d)}`);
      return urls;
    }
    if (state === "fail" || state === "failed") {
      throw new Error(`${label} failed: ${d.failMsg || d.failCode || JSON.stringify(d)}`);
    }
    process.stderr.write(`  ${label}: ${state || "queued"} (${Math.round((Date.now() - t0) / 1000)}s)\n`);
    await sleep(delay);
    delay = Math.min(delay * 1.25, 15000);
  }
}

// Validated, size-capped, redirect-checked download. See lib/safe-download.mjs.
const download = (url, out) => safeDownload(url, out).then(() => out);

function flag(argv, name, dflt = null) {
  const i = argv.indexOf(name);
  return i > -1 && argv[i + 1] ? argv[i + 1] : dflt;
}
function flags(argv, name) {
  const out = [];
  argv.forEach((a, i) => { if (a === name && argv[i + 1]) out.push(argv[i + 1]); });
  return out;
}

// ---------------------------------------------------------------- main ----
const [cmd, ...rest] = process.argv.slice(2);
const DRY = rest.includes("--dry-run");

function refuseGeneration() {
  console.error(
    "Asset generation is disabled (SCROLLCRAFT_DISABLE_GENERATION is set).\n" +
    "Build from your own photos and footage instead; that route needs no key and no spend."
  );
  process.exit(2);
}
// A dry run never uploads: show what would happen to a local file, validate URLs.
const dryRef = (v) =>
  /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? validateRemoteUrl(v).toString() : `<local file ${path.basename(v)} would be uploaded>`;
const printDry = (model, input) =>
  console.log(JSON.stringify({ dryRun: true, model, input, note: "Nothing was sent. No key was read." }, null, 2));

try {
  if (cmd === "probe") {
    const r = await fetch(`${API}/api/v1/chat/credit`, { headers: authHeaders(), signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    const j = await r.json();
    console.log("credit:", j.data);

  } else if (cmd === "still") {
    if (generationDisabled()) refuseGeneration();
    const [prompt, out] = rest;
    if (!prompt || !out) throw new Error('usage: kie.mjs still "<prompt>" <out.png> [--ar 16:9] [--ref a.png]');
    const ar = flag(rest, "--ar", "16:9");
    const refs = flags(rest, "--ref");
    let model = MODELS.still;
    // aspect_ratio, quality and output_format are all required by seedream;
    // omitting any one returns a bare "This field is required" that does not
    // name the field, so keep them explicit rather than relying on defaults.
    const input = {
      prompt,
      aspect_ratio: ar,
      quality: flag(rest, "--quality", "high"),
      output_format: "png",
      nsfw_checker: nsfwCheck(rest),
    };
    if (refs.length) {
      model = MODELS.stillEdit;
      input.image_urls = DRY ? refs.map(dryRef) : await Promise.all(refs.map(asUrl));
    }
    if (DRY) { printDry(model, input); process.exit(0); }
    const id = await createTask(model, input);
    const urls = await waitTask(id, { label: path.basename(out) });
    await download(urls[0], out);
    console.log(out);

  } else if (cmd === "shot") {
    if (generationDisabled()) refuseGeneration();
    const [prompt, head, out] = rest;
    if (!prompt || !head || !out) {
      throw new Error('usage: kie.mjs shot "<prompt>" <head.png> <out.mp4> [--tail b.png] [--dur 5]');
    }
    const dur = flag(rest, "--dur", "5");
    const tail = flag(rest, "--tail");
    const input = {
      prompt,
      image_url: DRY ? dryRef(head) : await asUrl(head),
      duration: String(dur),
      // Camera-move clips are graded on smoothness, so the negative prompt
      // targets exactly what breaks a scrub: judder, warping, cuts.
      negative_prompt: "blur, distortion, low quality, warping, morphing, jitter, flicker, text, watermark, cut, scene change",
      cfg_scale: 0.5,
    };
    if (tail) input.tail_image_url = DRY ? dryRef(tail) : await asUrl(tail);
    if (DRY) { printDry(MODELS.shot, input); process.exit(0); }
    const id = await createTask(MODELS.shot, input);
    const urls = await waitTask(id, { label: path.basename(out), timeoutMs: 20 * 60 * 1000 });
    await download(urls[0], out);
    console.log(out);

  } else {
    console.error(`scrollcraft asset generator

  node kie.mjs probe
  node kie.mjs still "<prompt>" <out.png> [--ar 16:9] [--ref ref.png] [--dry-run]
  node kie.mjs shot  "<prompt>" <head.png> <out.mp4> [--tail tail.png] [--dur 5] [--dry-run]
`);
    process.exit(1);
  }
} catch (err) {
  console.error("ERROR:", err.message);
  process.exit(1);
}
