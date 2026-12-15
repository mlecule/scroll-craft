// Downloads the chosen Commons photos at 2000px wide into ../assets/photos and writes ../assets/CREDITS.md.
//   node fetch-photos.mjs <scratch dir with sheets1..4>
import fs from "node:fs"; import path from "node:path";
const SC = process.argv[2]; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (d, t) => JSON.parse(fs.readFileSync(`${SC}/${d}/${t}.json`));
const src = { auto: load("sheets1", "auto"), arch: load("sheets1", "arch"), adv: load("sheets1", "adventure"), tech: load("sheets2", "tech"), fit: load("sheets3", "fitness"), hotel: load("sheets4", "hotel"), int: load("sheets4", "interior") };
const picks = {
  "auto-hero": ["auto", 12], "auto-wheel": ["auto", 13], "auto-white": ["auto", 4], "auto-classic": ["auto", 9], "auto-cabin": ["auto", 35], "auto-streaks": ["auto", 16], "auto-garage": ["auto", 15], "auto-grille": ["auto", 14],
  "arch-concrete": ["arch", 14], "arch-passage": ["arch", 18], "arch-ceiling": ["arch", 19], "arch-sky": ["arch", 10], "arch-tower": ["arch", 6], "arch-angles": ["arch", 2],
  "int-airy": ["int", 6], "int-minimal": ["int", 3], "int-hanover": ["int", 9], "int-white": ["int", 11], "int-rest": ["int", 30], "int-sofa": ["int", 31], "int-meeting": ["int", 35],
  "adv-ridge": ["adv", 0], "adv-sunrise": ["adv", 1], "adv-summit": ["adv", 2], "adv-fog": ["adv", 3], "adv-silhouette": ["adv", 15], "adv-dolomites": ["adv", 19], "adv-peyto": ["adv", 32], "adv-sunset": ["adv", 33], "adv-snow": ["adv", 22], "adv-icy": ["adv", 34], "adv-tall": ["adv", 25],
  "tech-black": ["tech", 27], "tech-alphacolor": ["tech", 3], "tech-hand": ["tech", 24], "tech-brown": ["tech", 4], "tech-lee": ["tech", 15], "tech-cream": ["tech", 18], "tech-macro": ["tech", 28], "tech-wood": ["tech", 13], "tech-ipad": ["tech", 14],
  "fit-salt": ["fit", 3], "fit-sunrise": ["fit", 5], "fit-cave": ["fit", 6], "fit-beach": ["fit", 1], "fit-cyclists": ["fit", 16], "fit-road": ["fit", 9], "fit-gym": ["fit", 0], "fit-mtb": ["fit", 30],
  "hotel-infinity": ["hotel", 5], "hotel-palms": ["hotel", 7], "hotel-sunset": ["hotel", 16], "hotel-sea": ["hotel", 14], "hotel-meditate": ["hotel", 20], "hotel-deck": ["hotel", 25], "hotel-dusk": ["hotel", 1], "hotel-mountain": ["hotel", 13], "hotel-hall": ["hotel", 29],
  "hotel-chandelier": ["int", 1], "hotel-bar": ["int", 2],
};
const dir = path.resolve("../assets/photos"); fs.mkdirSync(dir, { recursive: true });
const credits = ["# Photo credits", "", "All photographs are from Wikimedia Commons and are CC0 / public domain (originally published on Unsplash under the CC0 dedication used by Commons). Downloaded at 2000 px wide. No purchase, no paid service. Photo files are demonstration content only; the brands in the showcase pages are fictional.", "", "| File | Original title | Author | License | Source |", "|---|---|---|---|---|"];
for (const [key, [t, i]] of Object.entries(picks)) {
  const it = src[t][i]; const f = path.join(dir, key + ".jpg");
  if (!/^(CC0|Public domain)/i.test(it.lic)) { console.log("SKIP license", key, it.lic); continue; }
  if (!fs.existsSync(f) || fs.statSync(f).size < 20000) {
    const name = it.title.replace(/^File:/, "").replace(/ /g, "_");
    const u = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}?width=2000`;
    let ok = false;
    for (let a = 0; a < 4 && !ok; a++) { const r = await fetch(u, { headers: { "User-Agent": "scroll-craft-showcase/1.0 (asset download)" } }); if (r.ok && /image/.test(r.headers.get("content-type"))) { fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); ok = true; } else await sleep(6000); }
    console.log(ok ? "ok" : "FAIL", key, fs.existsSync(f) ? fs.statSync(f).size : 0); await sleep(1500);
  }
  credits.push(`| ${key}.jpg | ${it.title.replace(/^File:/, "")} | ${it.artist || "unknown"} | ${it.lic} | ${it.page} |`);
}
fs.writeFileSync(path.resolve("../assets/CREDITS.md"), credits.join("\n") + "\n");
