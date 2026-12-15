// Re-downloads every showcase photo listed in ../assets/CREDITS.md (Wikimedia Commons, CC0 / public domain) at 2000 px wide into
// ../assets/photos-original/, politely rate-limited. Then shrink them to 1920 px (see README: ffmpeg `-q:v 6`).
//   node showcase/tools/refetch-photos.mjs
import fs from "node:fs"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const credits = fs.readFileSync(path.join(here, "../assets/CREDITS.md"), "utf8").split("\n").filter((l) => /^\| [a-z0-9-]+\.jpg \|/.test(l));
const out = path.join(here, "../assets/photos-original"); fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const l of credits) {
  const [, file, title] = l.split("|").map((s) => s.trim());
  const dest = path.join(out, file); if (fs.existsSync(dest)) continue;
  const u = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(title.replace(/ /g, "_"))}?width=2000`;
  for (let a = 0; a < 4; a++) { const r = await fetch(u, { headers: { "User-Agent": "scroll-craft-showcase/1.0 (asset download)" } }); if (r.ok) { fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer())); console.log("ok", file); break; } await sleep(6000); }
  await sleep(1500);
}
