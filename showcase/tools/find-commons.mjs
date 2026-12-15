// Lists free-licensed, large Wikimedia Commons photos for a search phrase. Usage: node find-commons.mjs "query" [minWidth]
const q = process.argv[2]; const minW = +process.argv[3] || 3000;
const u = new URL("https://commons.wikimedia.org/w/api.php");
const p = { action: "query", format: "json", generator: "search", gsrnamespace: 6, gsrlimit: 40, gsrsearch: q + " filetype:bitmap", prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: 400 };
for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
const r = await (await fetch(u, { headers: { "User-Agent": "scroll-craft-showcase/1.0 (asset research)" } })).json();
const ok = /^(cc0|pd|public domain|cc by(-sa)? [0-9.]+|cc-by(-sa)?-[0-9.]+|cc-zero)/i;
for (const pg of Object.values(r.query?.pages || {})) {
  const i = pg.imageinfo?.[0]; if (!i || i.width < minW || !/jpeg/.test(i.mime)) continue;
  const m = i.extmetadata || {}; const lic = m.LicenseShortName?.value || "";
  if (!ok.test(lic) || /nc|nd/i.test(lic.replace(/\bsa\b/i, ""))) continue;
  console.log([pg.title, i.width + "x" + i.height, lic, (m.Artist?.value || "").replace(/<[^>]+>/g, "").slice(0, 40)].join(" | "));
}
