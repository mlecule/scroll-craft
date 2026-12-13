# Packaging the WordPress plugin ZIP

`npm run wp:zip` (`tools/build-wp-zip.mjs`) writes `dist/scroll-craft-wp-<version>.zip`. It is pure Node (no `zip` CLI), so Windows, Linux and macOS use the same code.

## Is the ZIP byte-identical across platforms?

**Yes, verified 2026-12-13** for version 0.2.0 (same source tree, same sha256 `1e61a34d9781256d6e0cbd12f812e927be0cc29521c91585dcb55ecf7219ac98` for that tree):

| Builder | zlib in that Node |
|---|---|
| Windows 11, Node 24.22.1 | 1.3.2.1-motley |
| Linux (Docker `node:18-slim`), Node 18.20.8 | 1.3.0.1-motley |
| Linux, Node 20.20.2 | 1.3.1 |
| Linux, Node 22.24.0 | 1.4 |
| Linux, Node 24.24.0 | 1.4 |

(The checksum changes whenever a shipped file changes; the equality across builders is what matters.)

## Why it is reproducible

- Entries sorted by name; fixed timestamp (2026-01-01), fixed permissions, UTF-8 names, no extra fields.
- Text files (`.php .js .css .json .txt .md ...`) are converted to LF while reading, so a Windows checkout with `core.autocrlf=true` produces the same bytes as Linux. Tested by building from a CRLF copy of the tree (`tests/wp-zip.test.mjs`).
- Each entry is raw DEFLATE at level 9. zlib does not formally promise identical output across versions, which is why the table above exists and why CI checks it continuously: every `test` job in `ci.yml` (Ubuntu Node 18/20/22/24, Windows Node 22, macOS Node 22) records the ZIP's sha256 as an artifact and the `zip-identical` job fails if they are not all equal.

## Fallback if a compression library ever changes the bytes

`node tools/build-wp-zip.mjs --store` writes every entry uncompressed (method 0). The bytes then cannot depend on any compression library. The archive is larger (about 3x: 211 KB against 71 KB for 0.2.0) and contains exactly the same files and file contents; a test asserts that. Switch the release build to `--store` if `zip-identical` ever fails, and say so in the release notes.

## Other options

`--src <plugin dir>` and `--out <dir>` build from another tree or write elsewhere (used by tests). Everything under `tests/`, `vendor/`, `node_modules/`, dot-files, Composer/PHPCS/PHPStan config and `README.md` is excluded. The exact release ZIP must still be validated in a clean environment before any release (`wordpress.yml` does this with wp-env).
