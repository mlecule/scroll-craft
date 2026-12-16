# Versioning

Scroll Craft ships four independently versioned packages, all using [semantic versioning](https://semver.org/) with pre-release identifiers.

| Package | Version in this tree | Why this number |
|---|---|---|
| Scroll Craft (core WordPress plugin) | `1.0.0-rc.3` | Release candidate 3: the first-time experience (Start here, template gallery, Scene Studio, Learn). The engine and the scene format are unchanged from the 1.0.0 candidate. The 1.0.0 candidate was never published; it was a local build only, so rc.3 supersedes it. (The 1.0.0 candidate fix, a clip that cannot be decoded, is included.) Previously: "The first stable release (owner approval to publish still required)." rc.2 plus one engine fix (a clip that cannot be decoded keeps the cover picture); see `docs/RELEASE-NOTES-1.0.0.md` |
| Scroll Craft Engine | `1.1.0` | Engine 1.0.0 already existed inside plugin 0.4.0; 1.1.0 adds the deferred clip loading, so the next stable engine is 1.1.0. rc.2 adds one CSS rule (centred copy at 860 px and below) and nothing else |
| Scroll Craft AI (add-on) | `0.5.0-rc.1` (unchanged since rc.1: no code change, so its package is byte-identical; deliberately kept as a release candidate and labelled experimental) | Stays pre-1.0 because its external-provider function could not be verified against a live provider (no billable requests were made); it is labelled experimental |
| HTML Edition / Claude Code plugin | `0.4.0` | Carries engine 1.1.0 (the SC-S1 CSS fix). Fork of upstream 0.3.1; not part of the WordPress 1.0.0 claim |

## Rules

- `-rc.N` marks a release candidate: feature-complete, believed releasable, awaiting owner approval. A candidate that needs a code fix becomes `-rc.N+1`; the final release drops the suffix and changes **no other file** except the changelog date and checksums. **One recorded exception:** 1.0.0 contains one engine fix made after rc.2 (found during the final validation), shipped as 1.0.0 instead of rc.3 and re-validated in full; see `docs/RELEASE-NOTES-1.0.0.md`.
- Scene format versions (`SCENE_VERSION`, now 3) are separate from package versions. A newer plugin always reads older scenes; an older plugin opens newer scenes only when they do not use new features (tested in `packages/scene-schema/fixtures`).
- The engine reports its own version and an `apiVersion` (currently 1); a plugin refuses to load an engine with a different `apiVersion`.
- WordPress compares versions with PHP's `version_compare`, which orders `1.0.0-rc.1` **before** `1.0.0` and after `0.4.0`, so an rc installs over 0.4.0 as an upgrade and the final release upgrades the rc. A test (`tests/versions.test.mjs`, plus the upgrade matrix in `tests/wp/`) pins this.
- WordPress.org requires the readme "Stable tag" to be a released version; if the owner submits there, submit the final `1.0.0`, not the rc.

## Where the version lives (checked by tests)

Core: plugin header, `SCROLL_CRAFT_WP_VERSION`, `readme.txt` Stable tag, `blocks/section/block.json`, `blocks/section/index.asset.php`. Engine: `packages/engine/package.json`, `scrollcraft.js` `version`, generated manifests. AI add-on: header, `SCROLL_CRAFT_AI_VERSION`, readme. HTML plugin: `plugin.json`, `.claude-plugin/marketplace.json`. The root `package.json` (`0.3.1-fork.1`) is development tooling only and is not shipped.
