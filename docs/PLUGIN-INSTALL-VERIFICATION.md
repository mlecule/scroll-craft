# Plugin install verification

**Question:** when someone installs the HTML Edition with `/plugin marketplace add` and `/plugin install`, does Claude Code copy only `plugins/nateherk-design`, or the whole repository? The shared-engine design depends on the answer: if only that folder is copied, the engine must physically live inside it.

**Method (executed, Phase 2):** Claude Code 2.1.346 on Linux, with `CLAUDE_CONFIG_DIR` pointing at a throwaway directory so nothing touched a real configuration.

```
claude plugin marketplace add <this repo>
claude plugin install nateherk-design@nateherk
```

**Result:** the installed copy (`plugins/cache/nateherk/nateherk-design/0.3.1`) contained only `.claude-plugin/` and `skills/` (29 files). `ROADMAP.md`, `package.json`, `tests/`, `packages/`, `.github/` and `docs/` were absent. `claude plugin validate plugins/nateherk-design` passed. Running `kie.mjs --dry-run` and `doctor.mjs` from the installed copy worked, so the scripts' relative imports resolve inside the plugin.

**Conclusion:** the assumption holds. The engine has to exist inside `plugins/nateherk-design/skills/scroll-craft/engine/`, which is why `npm run engine:build` writes generated copies there instead of linking to `packages/engine`.

**Repeat it:** `npm run verify:install` (prints `SKIPPED` if the `claude` CLI is absent). The same check without the CLI runs in `npm test` (`tests/guard.test.mjs`, "installed plugin copy is self-contained"), which copies the plugin directory elsewhere and runs its scripts from there.

**Not verified:** Windows and macOS installs; that the `allowed-tools` rules in `SKILL.md` match as intended in a live model session (they can only fail safe, to a prompt); behaviour of future Claude Code versions.
