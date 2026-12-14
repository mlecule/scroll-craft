#!/usr/bin/env node
// Writes wordpress/.wp-env.json for one matrix cell.
//   node tools/wp-env-config.mjs --core 6.6.2 --php 8.2      (minimum supported)
//   node tools/wp-env-config.mjs --core latest --php 8.3     (current stable)
//   node tools/wp-env-config.mjs --core latest --php 8.4 --elementor latest   (Elementor Free: a pinned version such as 3.28.4, or "latest")
//   --extra-plugins "slug:version,slug:version"   optional third-party plugins for compatibility cells (WordPress.org downloads)
// The plugin under test is NOT mapped into plugins/: it is installed from the built ZIP (tests/wp).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const core = arg("core", "latest");
const php = arg("php", "8.2");
const elementorArg = arg("elementor", "3.28.4");
const extra = arg("extra-plugins", "").split(",").filter(Boolean).map((e) => { const [slug, ver] = e.split(":"); if (!/^[a-z0-9-]+$/.test(slug) || !/^(latest|\d+(\.\d+)*)$/.test(ver || "latest")) throw new Error("bad --extra-plugins entry " + e); return !ver || ver === "latest" ? `https://downloads.wordpress.org/plugin/${slug}.latest-stable.zip` : `https://downloads.wordpress.org/plugin/${slug}.${ver}.zip`; });
// Third-party versions are pinned exactly; the versions that actually ran are printed by the CI job and recorded in dist/wp-findings.json.
export const PINS = {
  elementor: "https://downloads.wordpress.org/plugin/elementor.3.28.4.zip",
  "plugin-check": "https://downloads.wordpress.org/plugin/plugin-check.2.2.0.zip",
  "twentytwentyfour": "https://downloads.wordpress.org/theme/twentytwentyfour.1.3.zip",
  "twentytwentyone": "https://downloads.wordpress.org/theme/twentytwentyone.2.4.zip",
  "hello-elementor": "https://downloads.wordpress.org/theme/hello-elementor.3.5.2.zip",
};
const cfg = {
  core: core === "latest" ? null : `WordPress/WordPress#${core}`,
  phpVersion: php,
  plugins: [elementorArg === "latest" ? "https://downloads.wordpress.org/plugin/elementor.latest-stable.zip" : `https://downloads.wordpress.org/plugin/elementor.${elementorArg}.zip`, PINS["plugin-check"], ...extra],
  themes: [PINS.twentytwentyfour, PINS.twentytwentyone, PINS["hello-elementor"]],
  port: 8888,
  testsPort: 8889,
  config: { WP_DEBUG: true, WP_DEBUG_LOG: true, WP_DEBUG_DISPLAY: true, SCRIPT_DEBUG: false, WP_ENVIRONMENT_TYPE: "local", WP_AUTO_UPDATE_CORE: false, AUTOMATIC_UPDATER_DISABLED: true },
  mappings: {
    "wp-content/sc/wordpress": "./",
    "wp-content/sc/packages": "../packages",
    "wp-content/sc/seed": "../tests/wp/seed",
    "wp-content/sc/dist": "../dist",
    "wp-content/sc/media": "../tests/fixtures/media",
  },
};
fs.writeFileSync(path.join(ROOT, "wordpress", ".wp-env.json"), JSON.stringify(cfg, null, 2) + "\n");
console.log(`wrote wordpress/.wp-env.json (core ${core}, PHP ${php}, Elementor ${elementorArg}${extra.length ? ", extra plugins " + extra.length : ""})`);
