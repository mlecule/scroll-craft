# Engine distribution

Roadmap item 5.7: one engine, delivered to every edition, with a versioned and verifiable artifact and a documented update path. Everything here is **local**. Nothing is published to npm or any other registry; `packages/engine/package.json` is `"private": true` so that cannot happen by accident.

## One source, generated copies

```
packages/engine/src/scrollcraft.js   the ONLY place the engine is edited
packages/engine/src/scrollcraft.css
packages/engine/package.json         the engine version (@scroll-craft/engine)
        |
        |  npm run engine:build   (packages/engine/engine.mjs; deterministic)
        v
HTML edition   plugins/nateherk-design/skills/scroll-craft/engine/   scrollcraft.js, scrollcraft.css, GENERATED.txt, engine-manifest.json
WordPress      wordpress/scroll-craft-wp/assets/engine/              scrollcraft.js, scrollcraft.scoped.css, GENERATED.txt, LICENSE-ENGINE-MIT.txt, engine-manifest.json
Package        dist/engine/scroll-craft-engine-<version>.tgz + SHA256SUMS   (node tools/engine-dist.mjs; git-ignored)
```

The generated copies are committed because a Claude Code plugin install copies only `plugins/nateherk-design` and a WordPress plugin must be a self-contained ZIP. `npm run engine:check` (CI, every job) fails when a copy differs from what the build would write, when `engine-manifest.json` is missing or stale, or when the versions below disagree.

### What `engine:check` verifies

1. `packages/engine/package.json` `version` is semver and the package is `"private": true`.
2. The literal `version: 'x.y.z'` on `global.ScrollCraft` in `src/scrollcraft.js` equals the package version, and an `apiVersion: N` literal exists. Bump both together; one without the other is an error with a message saying which side is stale.
3. Each generated file equals the source-derived content (CR ignored, so a Windows autocrlf checkout is not drift).
4. Each `engine-manifest.json` equals the manifest the build would produce.

### The manifest

`engine-manifest.json` sits next to each generated copy and inside the tarball:

```json
{
  "manifestSchema": 1,
  "name": "@scroll-craft/engine",
  "version": "1.0.0",
  "apiVersion": 1,
  "edition": "html | wordpress | package",
  "sceneSchema": { "min": 1, "max": 2 },
  "files": [ { "path": "scrollcraft.js", "bytes": 12345, "sha256": "..." } ]
}
```

It is deterministic: no timestamps, no commit id, no host names, entries sorted. `bytes` and `sha256` are of the LF form of each file (the WordPress ZIP builder also normalises text files to LF, so the manifest still matches the files inside an installed plugin). `sceneSchema` is the range of scene document versions the plugin validator understands; `tests/engine-dist.test.mjs` compares it with `Scene::SUPPORTED_VERSIONS` in the PHP validator so the two cannot drift apart.

## Versioning policy

The engine follows semantic versioning on its **public contract**, which is:

- the `data-sc-*` attributes and their semantics,
- the CSS class names the engine reads or writes (`sc-*`, including `sc-ready`, `sc-has-clip`),
- the global `ScrollCraft` API (`mount`, `mountAll`, `instances`, `diagnose`, instance `destroy`, `version`, `apiVersion`),
- the scoped-mode containment guarantee (nothing outside the `.sc-root` is restyled or written to `<html>`).

| Change | Bump |
|---|---|
| Any change to the meaning of an existing `data-sc-*` attribute or value, removal or rename of an attribute, class name or API member, a default that changes how existing markup renders | **major** (and `apiVersion` + 1) |
| New attribute, new class, new API member, new opt-in behaviour; existing markup renders as before | **minor** |
| Bug fix, performance, memory cleanup, no change to anything above | **patch** |

`apiVersion` is a single integer that changes only with a major release. The intended use is that a caller which depends on a newer API checks `ScrollCraft.apiVersion` before mounting. **Status: the engine declares `apiVersion`; no plugin code checks it yet.** Today a plugin always ships the matching engine, so a mismatch cannot occur on a single site; the check becomes necessary only if an edition ever loads an engine it did not ship.

Pre-existing behaviour that is wrong is a bug: fixing it is a patch even if some content relied on the bug, **unless** the fix would change the rendering of correctly authored markup. When in doubt it is a major.

## Compatibility guarantees

| Pair | Guarantee |
|---|---|
| Engine `1.x` with any scene schema in its `sceneSchema` range | The scene is rendered to ordinary `data-sc-*` markup by PHP; the engine never reads scene JSON, so it only has to understand the markup. Any `1.x` engine renders any markup an earlier `1.x` rendered. |
| Plugin `0.x` / `1.x` with engine `apiVersion` N | A plugin is built against one `apiVersion` and must keep working with the newest minor/patch of it. It is not promised to work with an older `apiVersion`. (Policy; see the status note above about enforcement.) |
| Scene schema `n` with newer plugins | Plugins read all schema versions back to `sceneSchema.min` and write the newest. Raising `min` is a breaking change to stored content and needs a migration. |
| HTML edition and WordPress edition | Same engine version means the same JS file byte for byte (`scrollcraft.js`), asserted by `tests/engine.test.mjs` and the manifests. The CSS differs by design: the WordPress copy is scoped to `.sc-root` and generated from the classic CSS. |
| Editions and engine version | Each edition's `engine-manifest.json` states the version it carries. Both editions can ship different engine versions for a while, but a release of either records which. |

Not promised: pixel-identical rendering across browsers, that a theme's global CSS cannot interfere (the engine's `diagnose()` reports what it can detect), or any behaviour of the engine's internal functions or inline comments.

## How each edition consumes the engine

- **HTML edition.** The skill copies `engine/scrollcraft.js` and `scrollcraft.css` into a generated page. The page reads exactly the files named in the engine directory's manifest. Updating means installing a newer version of the Claude Code plugin; pages already generated keep the engine they were built with (each page contains the version in the `ScrollCraft.version` of its copy).
- **WordPress edition.** The plugin enqueues `assets/engine/scrollcraft.js` and `scrollcraft.scoped.css`. `assets/engine/engine-manifest.json` ships in the ZIP. An update of the plugin replaces the whole engine directory atomically with the plugin files; there is no second update channel and no remote loading (the engine contains no network code beyond fetching a page's own clips, enforced by `tests/repo.test.mjs`).

## Update path: how a fix reaches every site

1. Fix in `packages/engine/src`, add or extend a test, bump `version` in **both** `packages/engine/package.json` and the literal in `src/scrollcraft.js` (patch for a fix).
2. `npm run engine:build` regenerates both copies and both manifests; `npm run engine:check` and `npm test` must pass.
3. `node tools/engine-dist.mjs` writes `dist/engine/scroll-craft-engine-<version>.tgz` and `SHA256SUMS`. CI builds the same tarball on six platform/Node combinations and fails if the bytes differ.
4. Release each edition that carries the engine: the WordPress plugin (new plugin version, ZIP built by `npm run wp:zip`, validated in the wp-env matrix) and the Claude Code plugin (new plugin version). A release note names the engine version and whether it is a fix, a feature or a breaking change.
5. Sites update through their normal plugin update. WordPress sites that cannot update immediately keep working: the old plugin carries its own matching engine, so there is never a plugin/engine mismatch on a single site.

What this does **not** do: push an engine fix to sites without a plugin update. That is deliberate. A remotely loaded engine would be a supply-chain and privacy risk and would break the "self-contained plugin" rule. If it is ever wanted it needs its own review (a release channel, integrity checks, an opt-in).

## Verifying a package

```
node tools/engine-dist.mjs                       # build dist/engine/scroll-craft-engine-<version>.tgz and SHA256SUMS
node tools/engine-dist.mjs --verify <file.tgz>   # every file against the manifest inside it, header sanity
sha256sum -c dist/engine/SHA256SUMS              # (in dist/engine) the tarball against the recorded checksum
tar -tzvf dist/engine/scroll-craft-engine-<version>.tgz
```

To check an installed edition, recompute each file's sha256 (over the LF form, `tr -d '\r'`) and compare with that directory's `engine-manifest.json`; `npm run engine:check` does this for the repository copies.

### Reproducibility

`tools/engine-dist.mjs` writes the tarball itself with no dependency: ustar entries sorted by name, fixed mtime (2026-01-01), uid/gid 0, mode 0644, and a hand-written gzip header (zlib's own header carries a platform-dependent OS byte). The DEFLATE stream is zlib level 9, the one thing that depends on the zlib build, which is the same caveat and the same continuous check as the plugin ZIP (see `docs/PACKAGING.md`; the `zip-identical` CI job also compares the engine tarball across platforms).

`npm pack` was tried (npm 11.19.1, Windows): repeated runs and changed file mtimes gave identical bytes, because it pins mtimes. It is not used because its output also depends on the npm version and platform and needs npm at all.

The tarball and `SHA256SUMS` are local artifacts. They are not signed and not uploaded. Signing and a release location need an owner decision.
