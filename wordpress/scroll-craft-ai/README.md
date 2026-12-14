# Scroll Craft AI (optional add-on)

A separate WordPress plugin (`scroll-craft-ai`, version 0.4.0) that adds optional AI assistance and MCP/Abilities access to
[Scroll Craft](../scroll-craft-wp). Scroll Craft works fully without it; without Scroll Craft 0.3.0+ this add-on only shows a notice.

- Off by default. No account needed. No automatic requests of any kind.
- Built-in offline `Mock_Provider`; optional bring-your-own HTTPS provider (`Http_Provider`, host allowlist, key only from the
  `SCROLL_CRAFT_AI_API_KEY` constant or environment variable).
- Every provider request needs a preview and a single-use authorisation token for that exact payload.
- Output is untrusted: content guard, then the core `Scene::validate()`, then link and media policy.
- Abilities API (WordPress 6.9+) and REST `scroll-craft-ai/v1`.

Full documentation: [`docs/AI-ADDON.md`](../../docs/AI-ADDON.md). Tests: `php tests/php/run.php` (dependency-free) and
`node --test tests/ai-addon.test.mjs tests/ai-zip.test.mjs` from the repository root. Build: `node tools/build-ai-zip.mjs`.
