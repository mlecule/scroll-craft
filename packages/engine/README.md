# @scroll-craft/engine

The canonical Scroll Craft engine: vanilla JavaScript plus CSS, no dependencies, no DOM generation. You author semantic HTML marked up with `data-sc-*` attributes and the engine drives it from one scroll value.

This package is **private** (`"private": true`). It is never published to npm or any other registry. It is built locally into a versioned, reproducible tarball and consumed by the two editions of Scroll Craft:

| Edition | How it gets the engine |
|---|---|
| HTML edition (Claude Code skill) | generated copy in `plugins/nateherk-design/skills/scroll-craft/engine/` |
| WordPress plugin | generated copy in `wordpress/scroll-craft-wp/assets/engine/` (CSS scoped to `.sc-root`) |

Both copies carry an `engine-manifest.json` with the engine version, API version, scene-schema range and the sha256 of every file.

## Commands (repository root)

```
npm run engine:build     write the generated copies and manifests
npm run engine:check     fail on drift or on a version mismatch
node tools/engine-dist.mjs   dist/engine/scroll-craft-engine-<version>.tgz + SHA256SUMS
```

## Files

- `src/scrollcraft.js`, `src/scrollcraft.css`: the only place the engine is edited.
- `scope-css.mjs`: derives the WordPress-scoped stylesheet.
- `engine.mjs`: build and drift check.

Versioning, compatibility guarantees and the update path: `docs/ENGINE-DISTRIBUTION.md`.

Licence: MIT, Copyright (c) 2026 Nate Herk (upstream scroll-craft). See the repository `LICENSE`.
