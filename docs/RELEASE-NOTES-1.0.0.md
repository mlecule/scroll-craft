# Scroll Craft 1.0.0: release notes

**Status:** final candidate on the `development` branch, **awaiting owner approval**. Not merged to `main`, not published, not submitted anywhere, nothing deployed. See `docs/RELEASE-READINESS-1.0.0.md` for the evidence and the recommendation. Versioning rules: `docs/VERSIONING.md`.

| Component | Version | Change from the release candidates |
|---|---|---|
| Scroll Craft (WordPress Edition) | **1.0.0** | carries engine 1.1.0 (one engine fix, below); the PHP and the editor code are identical to 1.0.0-rc.2 |
| Scroll Craft Engine | **1.1.0** | one fix since 1.1.0-rc.2: a clip that cannot be decoded no longer hides the cover picture behind a black video |
| HTML Edition (Claude Code plugin) | **0.4.0** | carries engine 1.1.0 (same fix); changelog |
| Scroll Craft AI (optional add-on) | 0.5.0-rc.1 | unchanged, package byte-identical to rc.1. **Experimental** and independently versioned: connecting a real AI provider has never been run against a live provider |

## What 1.0.0 is

Everything in `docs/RELEASE-NOTES-1.0.0-rc.1.md` and `docs/RELEASE-NOTES-1.0.0-rc.2.md`: scroll-driven sections for WordPress (Elementor widget, block, shortcode, reusable scenes), scene format 4, import and export between sites and to standalone HTML, the shared engine, and the optional AI add-on.

## What changed since rc.2

- **Engine fix (found by the final cross-browser validation):** if the browser could not decode a scroll-controlled clip (a corrupt file, a codec the browser lacks, or a browser that refuses blob media), the engine's 2.5 s "never wait for an event" timer still revealed the dead video element, hiding the cover picture behind a black stage. The engine now listens for the video's error, releases the clip's blob URL, and leaves the cover picture showing. Healthy clips are unaffected (a control test proves it). Regression tests: `tests/engine-cleanup.test.mjs` (Chromium, Firefox, WebKit) and two mutations in `tools/mutation/mutations.mjs`. Because this changes shipped code, the project rule "the final drops the suffix and changes nothing else" was **knowingly not followed**: the fix went into 1.0.0 rather than into an rc.3, and every suite was re-run on the final bytes (readiness report). The owner can still ask for an rc.3 instead.
- **Licence fix (found by the packaging review):** the HTML Edition ZIP, and a `claude plugin install` of it, did not contain the upstream MIT copyright and permission notice, although `docs/LEGAL-REVIEW.md` said it did. `plugins/nateherk-design/LICENSE.txt` (identical to the repository `LICENSE`) is now in the plugin folder and the ZIP, with a test. The WordPress ZIP already carried the engine's MIT notice (`assets/engine/LICENSE-ENGINE-MIT.txt`).
- **Test fix, no product change:** `tests/engine-cleanup.test.mjs` failed intermittently on slow Windows runners ("window/document listeners left behind after destroy(): 0 !== 1"). The engine was correct. The test compared a listener *count*; the engine's clip gate registers one global scroll listener at load that removes itself after the page has been idle 3 s, so on a slow machine the count fell between the two snapshots. The test now compares listener *identity* (a stricter check) and a new test opens the gate deterministically between the snapshots and proves a genuine leak is still reported. See `docs/RELEASE-READINESS-1.0.0.md` section 2.
- **Version strings** changed from the release-candidate identifiers to the final ones.
- **New documents:** `docs/PROJECT-INTEGRATION-GUIDE.md` (reusing Scroll Craft in new projects), this file and the readiness report.
- **New showcase checks:** `showcase/tests/cross-browser.mjs` and `showcase/tests/reduced-motion-media.mjs` (Chromium, Firefox, WebKit).

## Known limitations

Unchanged from rc.2 and listed in the readiness report: no testing on real Safari, iOS, physical phones or tablets, or with screen readers; no live AI provider; PRO Elements and Elementor Pro not installed or tested (owner decision pending); packages are not code-signed; Apple-silicon macOS runners could not be obtained in CI (Intel macOS passed).

## Install, upgrade, roll back

`docs/USER-GUIDE.md` section 1 and `docs/UPGRADE-AND-ROLLBACK.md`. Verify the ZIP against `SHA256SUMS` first.
