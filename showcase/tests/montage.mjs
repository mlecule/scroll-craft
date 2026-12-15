#!/usr/bin/env node
// Contact sheet of screenshots: node showcase/tests/montage.mjs <outfile.png> <cols> <imgwidth> <file1> <file2> ...
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url)); const { chromium } = require("playwright-core");
const [outf, cols, w, ...files] = process.argv.slice(2);
const EXE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: EXE }); const p = await b.newPage({ viewport: { width: +cols * (+w + 6), height: 400 } });
const html=`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;font:11px sans-serif;color:#fff">${files.map((f) => `<div><img src="file:///${path.resolve(f).replace(/\\/g, "/")}" style="width:${w}px;display:block"><div>${path.basename(f).replace(/\.png$/, "")}</div></div>`).join("")}</body>`;
const hf=path.resolve(outf+".html"); fs.writeFileSync(hf,html); await p.goto("file:///"+hf.replace(/\\/g,"/")); await p.waitForTimeout(2500); await p.screenshot(/\.jpe?g$/i.test(outf) ? { path: outf, fullPage: true, type: "jpeg", quality: 78 } : { path: outf, fullPage: true }); await b.close(); fs.unlinkSync(hf);
