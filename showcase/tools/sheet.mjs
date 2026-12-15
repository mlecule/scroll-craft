// Renders candidates.json as a numbered contact sheet PNG per topic: node sheet.mjs candidates.json outdir
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url)); const { chromium } = require("playwright-core");
const c = JSON.parse(fs.readFileSync(process.argv[2])); fs.mkdirSync(process.argv[3], { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" });
for (const [t, a] of Object.entries(c)) {
  const seen = new Set(); const items = a.filter((x) => !seen.has(x.title) && seen.add(x.title)).slice(0, 36);
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif;display:grid;grid-template-columns:repeat(6,1fr);gap:4px">${items.map((x, i) => `<div><img src="${x.thumb}" style="width:100%;height:130px;object-fit:cover"><div>${i} ${x.w}x${x.h} ${x.lic}<br>${x.title.slice(5, 42)}</div></div>`).join("")}</body>`);
  await p.waitForTimeout(6000); await p.screenshot({ path: `${process.argv[3]}/${t}.png`, fullPage: true }); await p.close();
  fs.writeFileSync(`${process.argv[3]}/${t}.json`, JSON.stringify(items, null, 1));
}
await b.close();
