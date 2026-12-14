# Security and dependency review, 0.4.0 line

Scope: Scroll Craft WordPress plugin 0.3.x (scene library, timeline, import/export, HTML export), the engine, the Claude Code plugin scripts, development dependencies, and the optional `scroll-craft-ai` add-on as it stood on 2026-12-13 (read only; it was still being written). Method: code reading plus the executable evidence named in each row. This is an engineering review, not an external audit. Nothing here was tested against a live WordPress by this review; where a conclusion rests on WordPress core behaviour it says so.

## 1. Composer lockfile (task 2a)

**Cause of the missing lock:** `ROADMAP.md` recorded that the original sandbox could not reach Packagist, and `.gitignore` carried `wordpress/composer.lock`, so a lock generated later was still never committed.

**Done:** `docker run composer:2` (Composer 2.11.3) in `wordpress/`: `composer validate --strict` passes, `composer audit --locked` reports no advisories, and a lock regenerated from scratch in an empty directory is byte-identical to the existing `wordpress/composer.lock` (so it is reproducible). Locked versions equal the exact pins in `composer.json` (PHPCS 3.13.6, WPCS 3.4.1, PHPCompatibilityWP 2.1.7, installer 1.1.2, PHPStan 2.1.17, phpstan-wordpress 2.0.2, wordpress-stubs 6.8.1; platform php 8.2.0). `.gitignore` no longer ignores the lock (it still ignores `wordpress/vendor/`). `wordpress.yml` lint job now runs `composer validate --strict`, `composer install` (never rewrites the lock; fails if lock and manifest disagree) and `composer audit --locked`. The lock cannot reach the plugin ZIP: the ZIP is built from `wordpress/scroll-craft-wp/` only and `tools/build-wp-zip.mjs` also excludes `composer.(json|lock)`; `tests/wp-zip.test.mjs` asserts no dev file ships. Dependabot now watches `/wordpress` for npm and composer.

## 2. npm advisories (task 2b)

| Where | Result |
|---|---|
| repo root (`playwright-core` only) | `npm audit`: 0 vulnerabilities |
| `plugins/.../templates/build` | `npm audit`: 0 vulnerabilities |
| `wordpress/` (`@wordpress/env` 12.3.0) | **11 advisories (6 moderate, 5 high) before; 0 after** the change below |

The 11 are all transitive dependencies of `@wordpress/env` (development tool, never shipped, not in the plugin ZIP, not in the Claude plugin):

| Package | Severity | Advisory | Shipped | Reachable | Fix |
|---|---|---|---|---|---|
| `ws` 8.21.0 | high | memory exhaustion via unbounded pong responses (GHSA-37g9-w4hg-h9qr); also flags `@php-wasm/node`, `@php-wasm/xdebug-bridge`, `@wp-playground/tools`, `@wp-playground/cli` | no | only through wp-env's Playground runtime, which this repo does not use (Docker runtime) | override `ws` 8.23.2 (same major) |
| `qs` 6.15.5 / 6.16.3 | moderate | DoS via attacker-controlled `isBuffer`; `stringify` comma-format TypeError (GHSA-4mjr-xmp4-gh2g, GHSA-6pq8-jhm2-2vcw); also flags `express` | no | Playground's local web server only | override `qs` 6.17.2 (same major) |
| `minimatch` 9.0.9 | moderate | globparts amplification DoS; `escape()` mismatch (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) | no | glob patterns written by the developer | override 11.0.13 |
| `glob` 10.5.0, `rimraf` 5.0.10, `@wordpress/env` | moderate | AbortSignal bypass; absolute `ignore` pattern bypass (GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g) | no | developer-controlled paths | override `glob` 15.0.3 |

`npm audit fix --force` proposes downgrading `@wordpress/env` to 10.13.0, which is wrong (12.3.0 is the newest release and has no fixed version), so it was not used. Applied instead: exact `overrides` in `wordpress/package.json` (`ws 8.23.2`, `qs 6.17.2`, `minimatch 11.0.13`, `glob 15.0.3`) and the regenerated `wordpress/package-lock.json`. Verification: `npm ci --dry-run` succeeds; `npm audit` 0; `rimraf` exercised with the overridden `glob`; and a real `wp-env start` of WordPress 7.2 in Docker, `wp core version`, and `wp-env destroy` all succeeded with the overridden tree (disposable copy, own ports; the existing lab was not touched). The full wp-env CI matrix has not been run with the overrides: the first CI run on the branch is the proof for `glob` 15 and `minimatch` 11 across all wp-env code paths. If CI shows a break, remove the `glob`/`minimatch` overrides first (those are the two major-version jumps); the remaining two advisories classes then stay as documented, unreachable development-tool findings.

## 3. Mutation testing

See `docs/MUTATION-TESTING.md`. It found 4 areas where protections could be removed unnoticed (library authorization, importer limits and file-name rules, engine teardown, two download/guard checks); tests were added.

## 4. Attack-surface review (task 2d)

Legend: OK = reviewed, no defect found. FINDING = a defect or residual risk, listed with file and reasoning in section 5.

| Area | Assessment |
|---|---|
| **Authorization on library REST** (`class-library-rest.php`) | OK. All 12 routes use `can_edit` (`edit_posts`); per-item checks use `edit_post`/`delete_post` and the delete route also requires the post type to be the preset type; scene list filters by `edit_post`; media must pass `read_post` plus a MIME allow-list. Now pinned by `tests/mutation-guards.test.mjs` (SIMULATED, stand-ins for WP). Real-WordPress proof remains `tests/wp/seed/test-library-security.php`. Shared presets are readable by every `edit_posts` user by design (team library). |
| **Nonces / CSRF** | OK. REST uses core cookie authentication, which demands `X-WP-Nonce` (`wp_rest`) for cookie sessions; the editor gets it from `wp_create_nonce('wp_rest')` (`class-elementor.php`). Admin form handlers call `check_admin_referer` then `edit_posts`; the two download handlers use per-scene nonces (`scroll_craft_export_*_<id>`) and the `edit_post` check inside `Library::scene_from_post`. No `admin_post_nopriv_` hooks. Application-password clients are not CSRF-prone and still pass the capability checks. |
| **Stored XSS** | OK. Scenes are validated on write and again on every render (`Scene::validate` in `Block::render`); text is plain-text only (tags rejected), links use a strict allow-list (no `javascript:`, no `//`, no quotes), colours are `#hex`, media are attachment IDs resolved server-side. The renderer escapes with `esc_html`/`esc_attr`/`esc_url` (mutation-tested). Preset thumbnails are SVG built only from validated hex colours and numbers and printed through `wp_kses` in admin; the block editor inserts them with `dangerouslySetInnerHTML`, which is safe only because of that construction (note for future changes: any text added to the thumbnail must be escaped). |
| **Reflected XSS** | OK. The only reflected value is `sc_msg`, mapped to a fixed message table; validation errors come from a per-user transient and are escaped. |
| **Malicious scene documents** | OK. Unknown keys, `html`/`css`/`script`/`id`/`class` and similar keys are rejected, depth 12, 100,000 bytes, 20,000 characters, 12 layers, finite number ranges, `__proto__`-style keys; invalid UTF-8 refused even though WordPress's `wp_json_encode` would sanitise it (found by mutation testing, now pinned). |
| **Media validation** | OK. Scenes and exports carry attachment IDs only (ADR-13); importer rejects SVG, executable and hidden names, `shell.php.png`-style names, path characters and non-whitelisted MIME types. File names in an import are display hints and never written to disk. |
| **Import limits** | OK with note: file limit 100,000 bytes checked before decoding; the admin upload also checks extension `.json` and size. The REST body itself is limited only by the server's `post_max_size`, and `media_map` is iterated before the importer's own limits apply (bounded by the request size; FINDING L2). |
| **Export privacy** | OK. JSON export holds no attachment IDs, no server paths (names reduced to base names), no URLs of its own; HTML export holds the plugin version, the scene's text and the bundled engine, with `--`, `<`, `>` neutralised in comments, `</script` and `</style` escaped in inlined code, `esc_html` on the title; downloads send `nosniff` and a sandboxing CSP. |
| **External requests** | OK. The core plugin makes none (asserted by `tests/wp-zip.test.mjs`: no `wp_remote_*`, `curl`, `fetch` except the editor's same-origin REST call). The AI add-on's single outbound path is reviewed in section 6. |
| **Upgrade / rollback / uninstall** | Mostly OK. Scenes are stored as ordinary posts/blocks and are re-validated on render, so downgrading a plugin degrades to unrendered blocks, not to a fatal. Uninstall removes only bookkeeping by default; with `SCROLL_CRAFT_WP_DELETE_DATA` it deletes saved scenes only (FINDING L3: user presets stay). |
| **Claude plugin scripts** | OK. Download host allow-list with suffix check, IP/credential/port/local-name rejection, per-hop redirect validation, size caps (declared and streamed), extension allow-list; verification browser restricted to the page origin, service workers blocked, redirects followed hop by hop. Mutation-tested; one redundant line judged equivalent. |
| **Engine** | OK. No network code beyond fetching the page's own clips and no dynamic code (`tests/repo.test.mjs`); teardown (listeners, frame loop, observers, blob URLs, in-flight fetch) now pinned by `tests/engine-cleanup.test.mjs` on Chromium, Firefox and WebKit. |

## 5. Findings in code owned by others (not edited)

| ID | Severity | File | Issue |
|---|---|---|---|
| L1 | Low | `wordpress/scroll-craft-wp/includes/class-presets.php`, `write()` (the `MAX_USER` count) | The 100-preset limit is global to the site, not per user. Any user with `edit_posts` (Contributor) can fill all 100 slots and every other user then gets `too_many`. Repro: as a Contributor POST 100 `/scroll-craft/v1/presets`, then as an Editor POST one more. Suggest a per-author limit. |
| L2 | **FIXED in 0.4.0 (lead).** Low | `class-library-rest.php`, `import()` | `media_map` is iterated without a count limit before `Library::import` applies its own limits; bounded only by the request size. Suggest `array_slice( $b['media_map'], 0, 3, true )` (there are 3 roles). |
| L3 | **FIXED in 0.4.0 (lead).** Low (privacy residue) | `uninstall.php` | With `SCROLL_CRAFT_WP_DELETE_DATA` true, posts of type `scroll_craft_scene` are deleted but `scroll_craft_preset` posts are not, so user-authored preset text remains after an opted-in data deletion. |
| L4 | Info | `class-presets.php`, `thumbnail_svg()` + `blocks/section/index.js` | Safe today; the editor's `dangerouslySetInnerHTML` makes that function a security boundary. A comment or test that forbids adding unvalidated text to it would keep it safe. |

No high or medium defect was found in the core plugin.

## 6. `scroll-craft-ai` add-on (read only; unfinished at review time)

Read in detail: `class-url-guard.php`, `class-wp-transport.php`, `class-http-provider.php`, `class-rest.php`, `class-authorisation.php`, `class-secrets.php`, `class-content-guard.php`. Skimmed or not read in depth: `class-service.php`, `class-patch.php`, `class-limits.php`, `class-prompt.php`, the admin screen and the abilities; its PHP tests were not run by this review. Conclusions apply to this snapshot only.

Good: off by default; key only from a constant or environment variable (never stored in the database); every provider call needs a same-session nonce preview and a single-use token bound to user and payload hash (tokens stored hashed, 300 s); https only, no userinfo, port 443 only, public DNS name (no IP literals, local suffixes), host allow-list, all resolved addresses checked against private, reserved, 6to4 and NAT64 ranges, redirects limited to 307/308 with the full check repeated per hop, `reject_unsafe_urls`, size cap; output is untrusted and passes a content guard (no `<`, `>`, script/data schemes, event-handler-like text, template syntax, shortcodes, size, depth), then `Scene::validate`, then link and media policy.

| ID | Severity | File | Issue |
|---|---|---|---|
| A1 | Low | `class-authorisation.php`, `redeem()` | Single use is `get_transient` then `delete_transient`, which is not atomic. Two simultaneous requests with the same token can both pass, so a token could authorise two sends. Needs the same user and payload, so the impact is a duplicate request, not an escalation. An atomic delete result (or an option-based add/delete) closes it. |
| A2 | Low (residual) | `class-url-guard.php` + `class-wp-transport.php` | DNS is resolved by the guard and again by cURL/`reject_unsafe_urls` (check-then-connect). A rebinding allow-listed host could pass both checks and connect elsewhere. Requires control of an allow-listed host's DNS; pinning the resolved address (`CURLOPT_RESOLVE` through `http_api_curl`) would close it. Wildcard allow-list entries (`*.host`) widen exposure to subdomain takeover. |
| A3 | Low | `class-limits.php` | Rate and budget counters live in transients; an object-cache flush or eviction resets them, so the cost budget is advisory rather than a hard cap. |

PRO Elements: retained only as an optional compatibility target; nothing was installed, activated or bought.

## 7. Open items needing an owner decision

- **Status after the closeout:** L2 (the media map is refused above the number of valid roles before it is walked; checked by `tests/wp/seed/test-library-security.php`, 63/63 in the lab) and L3 (opt-in uninstall also deletes saved presets; checked by a new test in `tests/wp/wp.test.mjs`) are fixed. **L1, A1, A2 and A3 are open and accepted for 0.4.0**: none blocks a release in the reviewer's view and none is a remote, unauthenticated flaw. A1 (non-atomic single-use token) and A3 (counters in transients) matter most if the AI add-on is ever enabled on a high-traffic multi-user site; fix them before recommending the add-on there.
- Sign the engine tarball and choose a release location (`docs/ENGINE-DISTRIBUTION.md`).
- First CI run with the `@wordpress/env` overrides (section 2).
