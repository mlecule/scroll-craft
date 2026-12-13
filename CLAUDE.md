# Scroll Craft: development instructions

## Testing standard (centralized)

Follow the shared **WordPress Plugin Lab** standard, maintained in
`mlecule/Website-Development-Roadmap` at `standards/wordpress-plugin-lab.md`
(also read the linked `wordpress.md`, `quality-assurance.md` and `security.md`).
Fetch the latest version at the start of each session, e.g.
`gh api repos/mlecule/Website-Development-Roadmap/contents/standards/wordpress-plugin-lab.md --jq .content | base64 -d`.

Key rules (the standard is authoritative if this summary differs):

- Use the one shared LocalWP site **WordPress Plugin Lab** (`wp-plugin-lab.local`). Discover and validate it (URL, path, DB) and reuse it. Do **not** create a Scroll Craft-specific WordPress install, and never reset or replace the shared lab without approval.
- The plugin's Git repo is the source of truth; the lab holds a ZIP or documented link/copy only.
- Snapshot before destructive tests; use synthetic data only; keep fixtures idempotent and preserve other projects' fixtures; restore lab state after testing.
- Clean-install, minimum-version, upgrade/uninstall and destructive tests belong in disposable `wp-env`/Docker/CI, not the shared lab. Validate the exact release ZIP in a clean environment.
- Report tests passed/failed/skipped, versions, blockers and rollback steps. Releases, merges and deployments still require approval.

## Local lab record (this workstation, no secrets)

- Checked 2026-12-13: LocalWP has sites `Open Minds Psychiatric Services`, `delores-barocco`, `AuthorSuite Testing`. **No `wp-plugin-lab.local` site exists yet**; it still has to be provisioned in LocalWP per the standard, then its path, versions and baseline snapshot recorded here.
