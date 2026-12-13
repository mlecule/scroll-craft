import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PLUGIN = path.join(ROOT, "plugins", "nateherk-design");
export const SKILL = path.join(PLUGIN, "skills", "scroll-craft");
export const SCRIPTS = path.join(SKILL, "scripts");

export const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
export const tmp = (prefix = "sc-test-") => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

/** Minimal frontmatter reader: returns { scalars, lists } with no YAML dependency. */
export function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) throw new Error("no frontmatter");
  const lists = {};
  const scalars = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+-\s+(.*)$/);
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (item && key) (lists[key] ||= []).push(item[1].trim());
    else if (kv) { key = kv[1]; scalars[key] = kv[2]; }
  }
  return { scalars, lists };
}

export function canSymlink() {
  const d = tmp("sc-sym-");
  try { fs.symlinkSync(d, path.join(d, "l")); return true; } catch { return false; }
  finally { fs.rmSync(d, { recursive: true, force: true }); }
}
