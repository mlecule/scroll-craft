# Changes from upstream

Fork of [nateherkai/scroll-craft](https://github.com/nateherkai/scroll-craft).
Baseline: upstream commit `75d81f7` ("Security and Windows fixes, engine teardown (0.3.1)").
Original licence (MIT, © 2026 Nate Herk) and attribution are unchanged; `LICENSE` is
byte-identical to upstream and a test enforces it.

The plugin version in `plugin.json` and `marketplace.json` is intentionally still
`0.3.1`, so existing installs and update checks are not disturbed. The root
`package.json` (development tooling only, not shipped) is `0.3.1-fork.1`.

## Phase 1: security and foundation

Nothing under `engine/` changed. The design workflow in SKILL.md is unchanged apart
from the items marked below.

### Permissions: `SKILL.md` frontmatter
- **Was:** `allowed-tools: Bash, Read, Write, Edit, Glob, Grep, AskUserQuestion`. Bare `Bash` pre-approves every shell command while the skill is active.
- **Now:** Read, Write, Edit, Glob, Grep, AskUserQuestion, plus `Bash(...)` rules scoped to the skill's own scripts through `${CLAUDE_SKILL_DIR}`: doctor, workspace, serve, shoot, worldflight-assert, encode. `kie.mjs` is deliberately absent, so any generation (which spends money) asks every time.
- **Effect:** other commands (`npm`, `ffmpeg`, `curl`, `git`, ...) now prompt as they would outside the skill. Note that `allowed-tools` only grants and never restricts, so users can still tighten further in their own permission settings.
- Rule syntax follows the Claude Code skills documentation. If a rule fails to match in some version, the failure mode is an extra prompt, not extra access.

### Development server: `scripts/serve.mjs`
Rewritten around a testable `resolveRequest()`; CLI flags unchanged.
- Only extensions in an allowlist are served (web files, media, fonts); everything else is `403`. Previously unknown types were served as `application/octet-stream`.
- Refused in every mode including `--lan`: any path segment starting with `.` (except `.well-known`), `node_modules`, names that look like secrets or manifests (`secret*`, `credential*`, `password*`, `id_rsa`, `*.pem`, `*.key`, `package.json`, lockfiles, ...), and symlinks that resolve outside the root (the resolved name is re-checked, so a link cannot launder a dotfile).
- GET and HEAD only; `X-Content-Type-Options: nosniff`.
- Without `--lan`, the `Host` header must be a loopback name (defeats DNS rebinding from web pages in your browser).
- Behaviour change to be aware of: a build that relies on a served file type outside the allowlist will get `403`. Extend `TYPES` in `serve.mjs` if you hit one.

### URL validation: `scripts/lib/safe-url.mjs`, `scripts/lib/safe-download.mjs` (new)
- Generated-asset downloads: https only, host must match an allowlist (`kie.ai`, `redpandaai.co`, `aiquickdraw.com`; extend with `SCROLLCRAFT_DOWNLOAD_HOSTS`), no IP literals, no local or single-label names, no embedded credentials, no custom ports; redirects followed manually and **every hop re-validated** (max 3); size cap (600 MB, `SCROLLCRAFT_MAX_DOWNLOAD_MB`); 10 minute timeout; only media extensions are written; written via a temp file and renamed.
- Reference-image URLs passed to `kie.mjs` must be valid public https URLs; anything URL-shaped but unsafe is rejected rather than treated as a local path.
- `shoot.mjs` and `worldflight-assert.mjs` open pages in a real browser that runs the page's JavaScript. They now refuse any `--url` that is not localhost unless `--allow-remote` is passed.
- All API calls from `kie.mjs` now have a 60 second timeout.

### Content safety and optional generation: `scripts/kie.mjs`, `SKILL.md`
- **Was:** `nsfw_checker: false` hard-coded. **Now:** `true` by default. Opt out explicitly with `--no-nsfw-check` or `SCROLLCRAFT_NSFW_CHECK=0`; a warning is printed.
- `SCROLLCRAFT_DISABLE_GENERATION=1` makes `still` and `shot` exit with status 2.
- `--dry-run` prints the exact request without reading a key, uploading files or touching the network.
- The API key is read lazily. Before, the script failed at import time without a key, even for usage text.
- SKILL.md Step 3 now says generation is optional, requires the user's approval to spend, should start with `--dry-run`, and must keep the safety check on.

### Reproducible installs
- New root `package.json` and `package-lock.json` (development tooling only): `playwright-core` pinned to exactly `1.66.0`.
- New `templates/build/package.json` and lockfile for build folders. Docs and error messages now say `cp <skill>/templates/build/package*.json . && npm ci --ignore-scripts` instead of an unpinned `npm i playwright-core`.
- `.gitignore`: lockfiles are no longer ignored; `.env.*` and `*.pem` are ignored (`.env.example` stays tracked).
- The shipped skill still has **no runtime dependencies**.
- Side effect worth knowing: the pinned `playwright-core` 1.66.0 requires **Node 20+**, so the verification harness no longer runs on Node 18. Other scripts still support Node 18, and the browser tests skip there.

### Tests and CI
- `tests/` uses Node's built-in test runner (no test dependencies): server policy, URL policy, downloads (with a fake fetch), CLI behaviour, workspace resolution, a real-browser smoke test of the verification harness, and repository policy checks (licence hash, permissions, pinned dependencies, SHA-pinned actions, secret scan, engine free of network and dynamic-code calls).
- `.github/workflows/ci.yml`: read-only token, actions pinned to commit SHAs, Ubuntu (Node 18, 20, 22) and Windows (Node 22), `npm ci --ignore-scripts`, `npm test`.
- `.github/dependabot.yml` keeps actions and npm pins current.

### Documentation
- `ROADMAP.md`: phased plan for the HTML and WordPress editions.
- This file. README gained a fork notice.

## Staying in sync with upstream

```bash
git remote add upstream https://github.com/nateherkai/scroll-craft.git
git fetch upstream
git merge upstream/main     # on a feature branch, then run: npm test
```
Expected conflict hotspots: `serve.mjs`, `kie.mjs`, `SKILL.md` frontmatter, `.gitignore`, the `npm i playwright-core` lines.
