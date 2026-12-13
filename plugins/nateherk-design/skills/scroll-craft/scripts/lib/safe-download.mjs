/**
 * Bounded, validated download for generated assets.
 *
 * Fork addition. The original script fetched whatever URL the generation API
 * returned, followed redirects anywhere, had no size cap and no timeout. This
 * version:
 *
 *   - validates the URL (https, allowlisted host, no IPs or local names)
 *   - follows redirects manually and re-validates every hop (max 3)
 *   - caps the body size (default 600 MB, SCROLLCRAFT_MAX_DOWNLOAD_MB)
 *   - applies a timeout (default 10 minutes)
 *   - only writes files with a media extension
 *   - writes to a temporary file and renames on success, so a failed download
 *     never leaves a truncated asset that looks valid
 */
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { validateRemoteUrl, downloadHosts } from "./safe-url.mjs";

export const MEDIA_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mov", ".webm"]);
const MAX_REDIRECTS = 3;

export async function safeDownload(rawUrl, out, opts = {}) {
  const {
    fetchImpl = fetch,
    allowedHosts = downloadHosts(),
    maxBytes = Number(process.env.SCROLLCRAFT_MAX_DOWNLOAD_MB || 600) * 1024 * 1024,
    timeoutMs = 10 * 60 * 1000,
  } = opts;

  const dest = path.resolve(out);
  const ext = path.extname(dest).toLowerCase();
  if (!MEDIA_EXTENSIONS.has(ext)) {
    throw new Error(`refusing to write ${path.basename(dest)}: extension ${ext || "(none)"} is not a media type`);
  }

  let url = validateRemoteUrl(rawUrl, { allowedHosts }).toString();
  let res;
  for (let hop = 0; ; hop++) {
    res = await fetchImpl(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      if (hop >= MAX_REDIRECTS) throw new Error("too many redirects while downloading");
      const next = new URL(res.headers.get("location"), url).toString();
      url = validateRemoteUrl(next, { allowedHosts }).toString();   // every hop is re-checked
      continue;
    }
    break;
  }
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status} from ${new URL(url).hostname}`);

  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error(`download is ${declared} bytes, over the ${maxBytes} byte cap`);
  if (!res.body) throw new Error("download had no body");

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part-${process.pid}`;
  let seen = 0;
  const cap = new Transform({
    transform(chunk, _enc, cb) {
      seen += chunk.length;
      if (seen > maxBytes) return cb(new Error(`download exceeded the ${maxBytes} byte cap`));
      cb(null, chunk);
    },
  });
  // Open synchronously: createWriteStream(path) opens asynchronously, so on an early failure the file could be
  // created AFTER the cleanup below and be left behind (seen as a flaky leftover .part file on Node 20).
  const fd = fs.openSync(tmp, "w");
  try {
    await pipeline(Readable.fromWeb(res.body), cap, fs.createWriteStream(tmp, { fd }));
    fs.renameSync(tmp, dest);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch {}
    throw e;
  }
  return dest;
}
