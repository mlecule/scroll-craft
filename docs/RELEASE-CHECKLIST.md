# Release checklist

Releasing, merging and publishing are owner decisions. This list is what has to be true first; the owner ticks the last section.

## A. Automated, run by the maintainer (record the result in `docs/RELEASE-READINESS-<version>.md`)

- [ ] `npm test` with `SCROLLCRAFT_REQUIRE_PHP=1 SCROLLCRAFT_REQUIRE_BROWSER=1`: 0 failures; list every skip and why.
- [ ] `php wordpress/scroll-craft-wp/tests/php/run.php` and `php wordpress/scroll-craft-ai/tests/php/run.php`: 0 failures.
- [ ] `cd wordpress && vendor/bin/phpcs && vendor/bin/phpstan analyse` (core) and the add-on's own rulesets (`phpcs-ai.xml.dist`, `phpstan-ai.neon`).
- [ ] `node tools/mutation/run.mjs`: no survivor, or each survivor explained in `docs/MUTATION-TESTING.md`.
- [ ] `node packages/engine/engine.mjs check`; `node tools/sbom.mjs --check`; `npm audit` and `composer audit --locked`: no advisories.
- [ ] GitHub Actions on the release commit: CI, WordPress edition and Quality gates all green. Re-run a job that was cancelled for runner capacity; never mark a failure as success.
- [ ] wp-env: `node tests/wp/upgrade-matrix.mjs` (needs `node tools/build-historic-zips.mjs`) and `node tests/wp/closeout.mjs`.
- [ ] Shared lab, after a snapshot: `editor-lifecycle.mjs`, `editor-visual.mjs`, `block-editor.mjs`, `widget-matrix.mjs`, `test-library-security.php`; then restore the lab's resting state.
- [ ] Performance: `node tests/perf/bench.mjs` before and after on the same machine; `node tools/perf-check.mjs --invariants-only` has zero violations.
- [ ] Packages: `node tools/build-wp-zip.mjs`, `build-ai-zip.mjs`, `build-html-zip.mjs`, `engine-dist.mjs`; then `node tools/release-manifest.mjs build` and `verify`. Packages are byte-identical on Linux, Windows and macOS (CI job).

## B. Documentation

- [ ] Version, changelog (`readme.txt` of both plugins), release notes, `ROADMAP.md`, `docs/CHANGES-FROM-UPSTREAM.md`.
- [ ] Every "tested" claim in the docs names a command that ran; unverified claims are labelled.
- [ ] Screenshots regenerated from the lab (`node tests/wp/screenshots.mjs`) if the UI changed.

## C. Owner decisions (nothing below is done by the maintainer)

- [ ] Product name, slug and branding (`docs/LEGAL-REVIEW.md`); trademark check of "Elementor" wording.
- [ ] Distribution channel, pricing and licence terms (`docs/DISTRIBUTION.md`).
- [ ] Legal review of the flagged licences (`docs/legal/THIRD-PARTY-LICENSES.md`).
- [ ] Whether external AI providers stay experimental in 1.0.0, or are tested live with a throw-away key first.
- [ ] Signing key and who holds it; where release files and the manifest are hosted.
- [ ] Support policy (`docs/SUPPORT-POLICY.md`).
- [ ] Authorisation to merge to `main`, create a tag and publish. Not given at the time of this candidate.
