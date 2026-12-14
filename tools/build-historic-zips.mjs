#!/usr/bin/env node
// Rebuilds the previously released plugin ZIPs (0.1.0, 0.1.1, 0.2.0, 0.3.0, 0.4.0) from their git commits, for upgrade and
// rollback tests. Nothing is downloaded: the sources come from this repository's own history (`git archive`), and each ZIP is
// built with THIS repository's builder, so its layout is the one WordPress receives today.
//   node tools/build-historic-zips.mjs [--out dist/historic]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const i = process.argv.indexOf("--out");
const OUT = path.resolve(i > 0 ? process.argv[i + 1] : path.join(ROOT, "dist", "historic"));
export const HISTORY = [
  { version: "0.1.0", commit: "081c578", scene: 1 },
  { version: "0.1.1", commit: "a81781b", scene: 1 },
  { version: "0.2.0", commit: "fe6f9d6", scene: 1 },
  { version: "0.3.0", commit: "86e5135", scene: 2 },
  { version: "0.4.0", commit: "847f28c", scene: 3 },
];
if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const h of HISTORY) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `sc-hist-${h.version}-`));
    const a = spawnSync("git", ["archive", h.commit, "wordpress/scroll-craft-wp"], { cwd: ROOT, maxBuffer: 1 << 28 });
    if (a.status !== 0) throw new Error(`git archive ${h.commit} failed (is the full history fetched? use fetch-depth: 0): ${a.stderr}`);
    const t = spawnSync("tar", ["-x", "-C", tmp], { input: a.stdout });
    if (t.status !== 0) throw new Error("tar failed");
    const src = path.join(tmp, "wordpress", "scroll-craft-wp");
    const header = /^\s*\*\s*Version:\s*(\S+)/m.exec(fs.readFileSync(path.join(src, "scroll-craft-wp.php"), "utf8"))?.[1];
    if (header !== h.version) throw new Error(`commit ${h.commit} has plugin version ${header}, expected ${h.version}`);
    const b = spawnSync(process.execPath, [path.join(ROOT, "tools", "build-wp-zip.mjs"), "--src", src, "--out", OUT], { encoding: "utf8" });
    if (b.status !== 0) throw new Error(b.stdout + b.stderr);
    process.stdout.write(b.stdout);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
