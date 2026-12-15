// Re-checks the licence of every photo in assets/CREDITS.md against the live Wikimedia Commons metadata.
//   node showcase/tools/verify-licenses.mjs      (exit 1 unless every file is CC0 or public domain)
import fs from "node:fs"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const rows = fs.readFileSync(path.join(here, "../assets/CREDITS.md"), "utf8").split("\n").filter((l) => /^\| [a-z0-9-]+\.jpg \|/.test(l)).map((l) => l.split("|").map((s) => s.trim()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0, n = 0;
for (let i = 0; i < rows.length; i += 20) {
  const chunk = rows.slice(i, i + 20); const titles = chunk.map((r) => "File:" + r[2]).join("|");
  const u = "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=extmetadata&iiextmetadatafilter=LicenseShortName|License|UsageTerms|Restrictions&titles=" + encodeURIComponent(titles);
  let j; for (let a = 0; a < 5; a++) { const r = await fetch(u, { headers: { "User-Agent": "scroll-craft-showcase/1.0 (license check)" } }); if (r.ok) { j = await r.json(); break; } await sleep(8000); }
  for (const p of Object.values(j.query.pages)) { const m = p.imageinfo?.[0]?.extmetadata || {}; const lic = m.LicenseShortName?.value || "MISSING"; const rest = m.Restrictions?.value || ""; n++;
    const ok = /^(CC0|Public domain|PD)/i.test(lic) && !/personality|trademark|insignia/i.test(rest); if (!ok) { bad++; console.log("CHECK", p.title, lic, rest); } }
  await sleep(2500);
}
console.log(`${n} files checked, ${bad} need attention`); process.exit(bad ? 1 : 0);
