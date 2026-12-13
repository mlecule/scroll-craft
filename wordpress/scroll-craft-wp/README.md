# Scroll Craft for WordPress (working name)

**Status: not started.** This folder currently holds only the generated engine assets that the WordPress Edition will ship. There is no plugin file, no PHP, no block and no Elementor widget yet; those are Phase 3 and 4 of `ROADMAP.md`.

- `assets/engine/scrollcraft.js`: the shared animation engine, identical to the HTML Edition's.
- `assets/engine/scrollcraft.scoped.css`: the same stylesheet with every rule contained under `.sc-root`, so it cannot restyle a theme.

Both files are **generated** from `packages/engine/src` by `npm run engine:build`. Do not edit them here.

Targets: WordPress 6.6+, PHP 8.2+, Elementor Free and PRO Elements (no Elementor Pro required), no AI required.

Using the assets by hand on any page today:

```html
<link rel="stylesheet" href="scrollcraft.scoped.css">
<div class="sc-root"> ...acts with data-sc-* attributes... </div>
<script src="scrollcraft.js"></script>
<script>ScrollCraft.mountAll();</script>
```

If an ancestor has `overflow: hidden`, `auto` or `scroll`, pinned acts cannot stick. The engine reports this in the console (`ScrollCraft.diagnose(root)`).
