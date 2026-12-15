# Mutation testing

`tools/mutation/run.mjs` is a dependency-free, declarative mutation runner (`npm run mutation`; list with `--list`, one mutant with `--only <id>`, `--md`/`--json` for reports). It copies the tree to a temporary directory, applies ONE textual mutation (declared in `tools/mutation/mutations.mjs`, CRLF-normalised), pre-checks syntax (`php -l` / `node --check`; a mutant that does not parse is "errored", never "killed"), then runs the tests that should catch it. A mutant is **killed** only if a test command actually ran and failed. The working tree is never modified. Needs PHP on PATH and a Chromium for the engine mutants (about 15 to 20 minutes in full, because an engine mutant that hangs is cut off by a timeout, which still counts as a failing test).

## Release candidate 1.0.0-rc.1 (96 mutations: core, AI add-on, scripts, engine)

Full table: `docs/MUTATION-RESULTS-rc1.md`. **Corrected in rc.2:** 94 killed, 0 survived, 2 equivalent, 0 errored (96 mutations; this line said 93 killed, which summed to 95). The arithmetic: the first run had 93 mutations (90 killed, 1 survived, 2 equivalent); three clip-gate mutants were added (96) and the survivor was fixed (94 killed). A full re-run on the rc.2 tree (`docs/MUTATION-RESULTS-rc2.md`, log below) gives the same 94 / 0 / 2 / 0. The run found one regression: engine 1.1.0's clip gate left `engine-destroy-inflight-fetch` without a test that exercised it (the fetch never started before `destroy()`). The test was fixed and three clip-gate mutants were added. Run time of the full set is about 25 minutes on the development machine, which is why CI runs the security subset on every push and the full set weekly.

## Result (74 mutations, 0.4.0)

Full run on the merged 0.4.0 tree: 69 killed, 3 survived, 2 equivalent, 0 errored. The three survivors were: `engine-destroy-raf` (no test noticed a destroyed instance staying in the scheduler), and two `prune-detached-*` mutants that targeted a fallback path the new engine no longer uses (retargeted at `ScrollCraft.prune()`). A new test in `tests/engine-cleanup.test.mjs` covers both; each of the three mutants was re-run alone afterwards and was killed. **Final: 72 killed, 0 survived, 2 equivalent, 0 errored.** The full set was not re-run after those last additions, and the table below lists the original 66 mutants plus the 8 added for Phase 5 (v3 keys in v2 documents, picture alt required, inline-mark escaping and opt-in, export strips picture IDs, preview-frame source check, preview-frame sandbox, pause choice remembered).

The killing tests are labelled "existing" (already in the repo) or "(added)" (written because a mutant survived or was only caught by a masked path).

## What the first rounds found about the existing tests

Seven scene-validator and exchange mutants survived the original PHP suite (scene-link-length, scene-utf8, exchange-max-bytes, exchange-max-depth, exchange-ext-svg, exchange-filename-chars, exchange-dot-file): the tests used the class constants themselves (tautological), or used inputs (`../../wp-config.php`, `.htaccess`) that fail an earlier check so the later one was never exercised. `tests/mutation-guards/*.php` now test literal limits and each file-name rule in isolation. The library REST authorization mutants and safe-download size/redirect mutants were also only caught by added tests, and the engine teardown (destroy listeners, rAF, observers, blob URL, in-flight fetch, idempotence) is covered by the new `tests/engine-cleanup.test.mjs`, not by the old engine suite (its mutants only died by hanging).

## Equivalent mutants (reasons)

- `render-escape-cue`: `$cue` is built from `number_format()` output (digits, '.', '-', space), so `esc_attr()` changes nothing; defence in depth.
- `guard-non-http`: a non-http(s) URL has the opaque origin "null" and `parseAllowOrigins()` can only add http(s) origins, so the allow-set check already rejects it.

## Limits

Textual mutants over selected security and cleanup code, not a general tool; the list must be revisited when the engine source changes (a string that no longer matches reports "errored").

## Full table

| id | area | mutation | result | caught by / note |
|---|---|---|---|---|
| scene-unknown-keys | scene validator | unknown and unsupported keys are no longer rejected | killed | php tests/php/run.php |
| scene-markup-allowed | scene validator | HTML tags in text are no longer rejected | killed | php tests/php/run.php |
| scene-control-chars | scene validator | control characters in text are no longer rejected | killed | php tests/php/run.php |
| scene-text-length | scene validator | maximum text length is no longer enforced | killed | php tests/php/run.php |
| scene-link-quotes | scene validator | quotes, angle brackets and backslashes are allowed in links | killed | php tests/php/run.php |
| scene-link-javascript | scene validator | javascript: links are accepted | killed | php tests/php/run.php |
| scene-link-protocol-relative | scene validator | protocol-relative //host links are accepted | killed | php tests/php/run.php |
| scene-link-length | scene validator | link length limit removed | killed | node --test tests/mutation-guards.test.mjs (added) |
| scene-colour-format | scene validator | colour values are not format-checked | killed | php tests/php/run.php |
| scene-size-limit | scene validator | scene size limit raised 1000x | killed | php tests/php/run.php |
| scene-layer-limit | scene validator | layer count limit raised 100x | killed | php tests/php/run.php |
| scene-utf8 | scene validator | invalid UTF-8 text is accepted | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-max-bytes | scene exchange | import file size limit raised 1000x | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-max-depth | scene exchange | JSON nesting limit raised 100x | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-ext-svg | scene exchange | svg file names are accepted | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-mime-svg | scene exchange | image/svg+xml is an accepted media type | killed | php tests/php/run.php |
| exchange-ext-check | scene exchange | file extension is not checked against the allowed list | killed | php tests/php/run.php |
| exchange-bad-segment | scene exchange | php inside a file name (shell.php.png) is accepted | killed | php tests/php/run.php |
| exchange-filename-chars | scene exchange | path separators and special characters allowed in file names | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-dot-file | scene exchange | hidden file names (.htaccess) are accepted | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-mime-check | scene exchange | declared MIME type is not checked against the allowed list | killed | php tests/php/run.php |
| lib-rest-can-edit | library authorization | every library route is open to anyone | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-update-owner | library authorization | a user can overwrite any preset | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-delete-owner | library authorization | a user can delete any preset | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-delete-type | library authorization | preset delete route can delete any post type | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-list-filter | library authorization | scene list shows scenes the user cannot edit | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-route-permission | library authorization | POST routes lose their permission callback | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-media-read-post | library authorization | media can be attached without read access to it | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-media-mime | library authorization | any attachment type is accepted as scene media | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-scene-edit-cap | library authorization | a scene can be read without edit rights | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-import-cap | library authorization | import runs for users without edit_posts | killed | node --test tests/mutation-guards.test.mjs (added) |
| render-escape-heading | renderer escaping | heading text is not escaped | killed | php tests/php/run.php |
| render-escape-body | renderer escaping | paragraph text is not escaped | killed | php tests/php/run.php |
| render-escape-attr | renderer escaping | attribute values are not escaped | killed | php tests/php/run.php |
| render-escape-url | renderer escaping | button link is not escaped or scheme-filtered | killed | php tests/php/run.php |
| render-escape-cue | renderer escaping | cue attribute is not escaped | equivalent | $cue is built from number_format() output (digits, '.', '-', a space), so esc_attr() never changes it: defence in depth, no observable difference |
| safe-url-https | claude scripts | plain http download URLs accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-credentials | claude scripts | URLs with credentials accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-port | claude scripts | non-standard ports accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-ip | claude scripts | IP-literal hosts accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-local | claude scripts | localhost and single-label hosts accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-allowlist | claude scripts | download host allowlist ignored | killed | node --test tests/safe-url.test.mjs |
| safe-url-suffix | claude scripts | evilkie.ai matches kie.ai (suffix confusion) | killed | node --test tests/safe-url.test.mjs |
| safe-url-local-target | claude scripts | verification browser may open remote pages without --allow-remote | killed | node --test tests/safe-url.test.mjs |
| safe-download-redirect-recheck | claude scripts | redirect hops are not re-validated | killed | node --test tests/safe-download.test.mjs |
| safe-download-redirect-limit | claude scripts | unlimited redirects | killed | node --test tests/safe-download.test.mjs |
| safe-download-size-declared | claude scripts | declared content-length cap ignored | killed | node --test tests/mutation-guards.test.mjs (added) |
| safe-download-size-stream | claude scripts | streamed size cap ignored | killed | node --test tests/safe-download.test.mjs |
| safe-download-extension | claude scripts | downloads may be written with any extension | killed | node --test tests/safe-download.test.mjs |
| safe-download-manual-redirect | claude scripts | redirects followed by fetch itself (unchecked hops) | killed | node --test tests/mutation-guards.test.mjs (added) |
| guard-origin-check | claude scripts | off-origin requests are not blocked | killed | node --test tests/guard.test.mjs |
| guard-allowed-origin | claude scripts | policy allows every http(s) origin | killed | node --test tests/guard.test.mjs |
| guard-redirect-check | claude scripts | redirects to unapproved origins are followed | killed | node --test tests/guard.test.mjs |
| guard-service-workers | claude scripts | service workers can bypass interception | killed | node --test tests/mutation-guards.test.mjs (added) |
| guard-non-http | claude scripts | file:, ftp: and other schemes are allowed | equivalent | a non-http(s) URL has the opaque origin "null", and parseAllowOrigins() can only ever add http(s) origins, so allowed.has(origin) is false anyway: the line is redundant defence in depth |
| engine-destroy-listeners | engine cleanup | destroy() leaves event listeners attached | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-raf | engine cleanup | destroy() leaves the frame loop running | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-io | engine cleanup | destroy() leaves the IntersectionObserver connected | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-blob | engine cleanup | destroy() leaks blob URLs | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-instances | engine cleanup | destroyed instances stay in ScrollCraft.instances | killed | node --test tests/engine-browser.test.mjs (timeout) |
| engine-destroy-idempotent | engine cleanup | destroy() is no longer idempotent | killed (after test added) | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-sc-ready | engine cleanup | destroy() leaves the scoped root marked ready | killed | node --test tests/engine-browser.test.mjs (timeout) |
| engine-destroy-inflight-fetch | engine cleanup | a clip fetch that resolves after destroy() still attaches a blob URL | killed | node --test tests/engine-cleanup.test.mjs (added) |
| prune-detached-connected | engine cleanup | pruneDetached() destroys nothing (editor re-renders leak instances) | killed | node --test tests/engine-cleanup.test.mjs (added) |
| prune-detached-too-much | engine cleanup | pruneDetached() destroys live instances too | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-reduced-motion | engine reduced motion | prefers-reduced-motion is ignored | killed | node --test tests/engine-browser.test.mjs (timeout) |

## Release candidate 1.0.0-rc.2 (full re-run, 96 mutations)

`node tools/mutation/run.mjs --md docs/MUTATION-RESULTS-rc2.md` on the rc.2 tree (2026-12-14, Windows, Chromium): **96 mutations, 94 killed, 0 survived, 2 equivalent, 0 errored**, the run takes tens of minutes (lighter work, a screenshot check and a browser measurement, ran alongside the later part, which the per-mutation timeouts tolerated). The same two equivalent mutants as rc.1 (`render-escape-cue`, `guard-non-http`; reasons in the table). A first attempt was aborted by its own baseline check because three heavy jobs were running at once and a layout test passed the 60 s limit; the full run above was started again after those jobs had finished. No mutation targets the new scene format 4 validation yet; the fixtures (`packages/scene-schema/fixtures/invalid/v4-*.json`) and the PHP/JS parity test cover it, and adding v4 mutants is a candidate for the next cycle.
