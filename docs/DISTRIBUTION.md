# Distribution architecture: options, comparison and what is prepared

**Nothing here is decided or activated.** The owner chooses the channel, the price and the licensing model. The repository contains no update server, no licence-key check, no telemetry and no payment code, and none was added. This document compares the options and describes the packaging and verification work that is common to all of them.

## 1. The four release artefacts

| Artefact | File | Contents | Needs |
|---|---|---|---|
| Scroll Craft (core WordPress plugin) | `scroll-craft-wp-<ver>.zip` | block, shortcode, Elementor widget, presets, import/export, engine | WordPress 6.6+, PHP 8.2+ |
| Scroll Craft AI (optional add-on) | `scroll-craft-ai-<ver>.zip` | AI generation behind consent, spend limits, audit. Independent plugin | core plugin; own database tables |
| Scroll Craft Engine | `engine/scroll-craft-engine-<ver>.tgz` | `scrollcraft.js`, CSS, manifest, licence | any site |
| HTML Edition / Claude Code plugin | `scroll-craft-html-<ver>.zip` | skills, scripts, templates for building standalone scroll sites | Node 20+, Claude Code |

Each has its own version (see `docs/VERSIONING.md`), so the optional add-on, the engine and the HTML Edition can ship on their own schedule.

## 2. Channel comparison

| | WordPress.org directory | Self-hosted ZIP on the owner's site | Direct commercial sale | Free core + paid extensions | Private GitHub repository |
|---|---|---|---|---|---|
| Discovery | best (search inside every wp-admin) | owner's marketing only | owner's marketing only | directory for free part | none |
| Updates to users | automatic, signed by WordPress.org | needs an update mechanism (not built) | needs one (not built) | free part automatic; paid part needs one | manual download |
| Review and rules | human review, guidelines: GPL, no tracking without consent, no obfuscation, no paid-feature locking inside the free plugin (trialware not allowed), slug and trademark rules, security review | none | none | extensions follow own terms; free part follows guidelines | none |
| Licence fit | GPL-2.0-or-later required (matches the core plugin) | any | any, but plugins inherit WordPress's GPL expectations, so "paid" usually means paying for support, updates or a service rather than for the code | the AI add-on is already a separate plugin, so this model maps onto the current code | any |
| Revenue | none directly | direct | direct | direct for extensions | direct |
| Support load | high (public forum expectation) | owner's | owner's | mixed | owner's |
| Engineering still needed | slug and trademark decisions, `.pot`, contributor username, Plugin Check clean (core passes today; see `docs/COMPATIBILITY.md`), screenshots | an update channel or manual-upgrade policy | an update channel, licence-key design, a payment processor (all owner decisions) | as left | none |
| Main risk | review delays; rename of slug | users do not update, so security fixes do not reach them | same, plus payment/tax/legal | confusion about what is free | not discoverable; private repo access for customers is awkward |

**Engineering view (not a decision):** the architecture already separates a self-contained, non-networked core from an optional add-on, which fits "free core plus optional extension", with the core submitted to WordPress.org if the owner wants reach, and the AI add-on distributed separately (the directory has accepted AI-service plugins, but one that calls external providers with a user's key needs particularly clear disclosure; see the readme's Privacy section). Pure self-hosting is cheapest to start but has the weakest update story. Private GitHub is suitable for the current pre-release audience only.

## 3. Prepared for every channel

- **Reproducible packages.** `tools/build-wp-zip.mjs`, `build-ai-zip.mjs`, `build-html-zip.mjs` and `engine-dist.mjs` produce byte-identical output from the same tree on Windows, Linux and macOS (CI job `packages` in `.github/workflows/quality.yml` builds on three operating systems and compares hashes). Details: `docs/PACKAGING.md`.
- **Release manifest and checksums.** `node tools/release-manifest.mjs build` writes `dist/release/release-manifest.json` (per package: file, size, SHA-256, version, requirements) and `SHA256SUMS`. `verify` re-hashes everything and fails on a missing, altered, wrongly sized or unlisted file, or a manifest that no longer matches `SHA256SUMS`. The manifest is deterministic: no timestamps and no host names.
- **Tamper detection is tested** in CI (the `packages` job edits a byte and expects `verify` to fail).
- **SBOM and licence inventory:** `docs/legal/`.

## 4. Signing recommendations (not performed)

No key exists in the repository and none should be created by CI. Recommended, for the owner to set up:

1. Sign `SHA256SUMS` (a small text file) with a key the owner controls: `minisign` or `gpg --detach-sign` are enough; Sigstore/cosign keyless signing is an option if the release is built in GitHub Actions from a tagged commit.
2. Publish the public key (or the signing identity) on the project's own site and in the repository, separate from the download location, so that someone who can replace a ZIP cannot also replace the key.
3. Keep the signing key off CI runners unless using keyless signing; releases are cut by a person.
4. Document verification for users in one line: `sha256sum -c SHA256SUMS` (and the signature check if used). `docs/UPGRADE-AND-ROLLBACK.md` has the user-facing steps.

## 5. Protection against corrupted or unauthorised updates

Today (manual installs): WordPress's own ZIP upload extracts exactly what is in the archive, so integrity depends on the user getting the ZIP from the owner's channel and checking the checksum. There is no auto-update code in either plugin, so no update path can be hijacked, and no network request is made by the core plugin.

If the owner later adds an update channel, minimum requirements (design only): HTTPS only; the plugin downloads a small signed manifest first and refuses a package whose SHA-256 differs from the signed value; the signature is verified against a public key embedded in the *installed* plugin (never fetched); refuse downgrades unless the user asks; never run code from the manifest; a server outage must never affect the front end. The AI add-on's `Wp_Transport` (pinned DNS, public-address check, size and time limits, no redirects) is the existing example of the discipline expected for any outbound request.

## 6. Decisions left to the owner

Channel(s); price and licensing model (and whether GPL's rights to redistribute are acceptable for paid code); support policy and its price (a proposal is in `docs/SUPPORT-POLICY.md`); whether to submit the core plugin to WordPress.org (needs slug and trademark decisions, see `docs/LEGAL-REVIEW.md`); who holds the signing key; whether an update server will ever exist.
