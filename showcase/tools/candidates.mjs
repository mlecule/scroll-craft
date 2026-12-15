// Builds candidates.json (free-licensed Commons photos) for several searches, politely rate-limited.
import fs from "node:fs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const topics = JSON.parse(process.argv[2]);
const out = {};
for (const [topic, qs] of Object.entries(topics)) {
  out[topic] = [];
  for (const q of qs) {
    const u = new URL("https://commons.wikimedia.org/w/api.php");
    const p = { action: "query", format: "json", generator: "search", gsrnamespace: 6, gsrlimit: 30, gsrsearch: q, prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: 360 };
    for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
    let r; for (let t = 0; t < 4; t++) { const res = await fetch(u, { headers: { "User-Agent": "scroll-craft-showcase/1.0 (asset research)" } }); const tx = await res.text(); try { r = JSON.parse(tx); break; } catch { await sleep(8000); } }
    await sleep(2500);
    for (const pg of Object.values(r?.query?.pages || {})) {
      const i = pg.imageinfo?.[0]; if (!i || i.width < 2400 || !/jpeg/.test(i.mime)) continue;
      const lic = i.extmetadata?.LicenseShortName?.value || "";
      if (!/^(CC0|Public domain|CC BY(-SA)? [0-9.]+)/i.test(lic)) continue;
      out[topic].push({ title: pg.title, w: i.width, h: i.height, lic, artist: (i.extmetadata?.Artist?.value || "").replace(/<[^>]+>/g, "").slice(0, 60), url: i.url, thumb: i.thumburl, page: i.descriptionurl });
    }
  }
}
fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
for (const [t, a] of Object.entries(out)) console.log(t, a.length);
