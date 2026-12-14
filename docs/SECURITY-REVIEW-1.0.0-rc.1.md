# Security review, 1.0.0-rc.1 (core 1.0.0-rc.1, AI add-on 0.5.0-rc.1, engine 1.1.0-rc.1)

Scope: everything changed since `docs/SECURITY-REVIEW-0.4.0.md`, plus a fresh pass over the areas the Phase 6 brief lists. This is a review by the developer of the code with automated tests, **not an independent audit**; no penetration test by a third party has been done. Findings are limited to what was read and run (section 7).

## 1. Result in one table

| ID (0.4.0 review) | Was | Now |
|---|---|---|
| A1 non-atomic single-use authorisation | Low, open | **Fixed.** Tokens live in a database table; redemption is one `DELETE` and only the caller whose delete affected a row proceeds. A wrong user or payload still consumes the token. Tested with 60 tokens redeemed by parallel PHP processes against a real MySQL: each redeemed exactly once (`tests/wp/seed/test-ai-ledger.php`). |
| A2 DNS check-then-connect | Low, open | **Fixed for the transport the add-on ships.** `Wp_Transport` resolves the host once, requires every address to be public, and pins the connection to those addresses with `CURLOPT_RESOLVE`. It refuses without cURL, with a proxy configured, or if the pin cannot be confirmed. Tested with a changing resolver, private answers, a TLS name mismatch, an oversized body and a timeout against a local TLS server (`test-ai-transport.php`, `test-12`). Residual: a provider added through the `scroll_craft_ai_providers` filter does its own I/O and is outside these controls. |
| A3 counters in transients | Low, open | **Fixed.** Rate counters, monthly spend and audit rows are in two InnoDB tables; the budget is reserved with one conditional `UPDATE` before the request; any persistence failure refuses the request. A cache flush resets nothing. 50 parallel workers against a cap admit exactly the capped number. |
| L1 preset count global | Low, open | **Fixed.** 40 per user (`too_many`), 200 per site (`site_full`). Residual: the count-then-insert is not atomic, so two simultaneous saves by one user can exceed the limit by one or two. It is a quota against clutter, not a security boundary; the post-type capabilities still apply. |
| L2, L3 | fixed in 0.4.0 | still fixed (`test-library-security.php` 65/65 on the lab). |
| L4 SVG thumbnail boundary | Info | unchanged; the function only prints validated hex and numbers. |

No new high or medium finding. Two items remain for the owner (section 6).

## 2. What changed and how it was checked

- **AI ledger** (`class-db-ledger.php`, `class-ledger.php`, `class-limits.php`, `class-authorisation.php`). Money is integer micro-units, never floats. Only the SHA-256 of a token is stored. Table names go through `esc_sql()` and every value through `prepare()` (Plugin Check clean). Failure of any ledger call is a refusal, never a pass. Expired rows are purged opportunistically. Tokens, keys and prompts are never written to the audit table, the log, or any export (the add-on has no export).
- **Transport** (`class-wp-transport.php`, `class-http-provider.php`). One `wp_remote_request` and one `curl_setopt` in the whole add-on (a packaging test asserts it). HTTPS verification, redirect limit (two hops, 307/308, allow-listed hosts only, each hop pinned again), timeouts and size limits are unchanged.
- **Preset limits** in the core (`class-presets.php`).
- **Engine 1.1.0** (clip gate). Pure client-side scheduling; no new network destination, no new input parsing.
- **Start here screen** (`class-welcome.php`). Capability `edit_posts` for the screen and for creating the demo page; the action is an `admin_post` handler with a nonce and `check_admin_referer`; it creates one **draft** page from built-in preset data; no user input is stored. Output is escaped.
- **AI usage view**. Capability `scroll_craft_ai_manage`; all output escaped; shows counts and outcomes only.

## 3. Review areas from the brief

| Area | Assessment | Evidence |
|---|---|---|
| Authorization | OK. Every REST route and admin action checks a capability and, per item, `edit_post`. "Missing" and "not yours" are indistinguishable. Application-password clients cannot mint AI authorisations (REST nonce required for preview). | `test-library-security.php` (65), `test-07`, mutation tests |
| CSRF | OK. Cookie-authenticated REST needs `X-WP-Nonce`; admin forms use nonces; no `nopriv` handlers. | as above, grep in review |
| XSS | OK. Scenes are plain text only, validated on write and again on render, escaped at output; links allow-listed; colours hex only. Model output is treated as untrusted and passes a content guard plus the same validator. | `wp-renderer`, `test-05`, mutation tests |
| Import / export | OK. Size and count limits before decoding, SVG and executable names refused, no file names written to disk, exports carry no IDs, paths or URLs. | `SCENE-EXCHANGE.md`, library security tests |
| Rich text | Not applicable: text is plain text by design (no HTML accepted). | validator |
| SVG thumbnails | OK; built from validated numbers only, printed through `wp_kses` in admin. | L4 |
| Media | OK. Attachment IDs only, resolved server-side with `read_post` and a MIME allow-list; models cannot attach media. | tests |
| Resource exhaustion | Bounded: scene size/depth/layer limits, preset quotas, request-count limits and a spend cap for AI, response size cap, timeouts. Ledger tables are pruned (audit 90 days). | tests |
| Upgrade / uninstall | OK. 30/30 in the exact-ZIP upgrade and rollback matrix; uninstall tested with and without the delete-data opt-in; add-on uninstall removes its tables, options and capability and nothing else. | `upgrade-matrix.mjs`, `closeout.mjs` |
| Multisite | See `COMPATIBILITY.md`: tables and settings are per site; no network settings; not exercised on a real network install unless the compatibility document says so. | |
| Export privacy | OK, see above. | |
| Dependencies | `npm audit`: 0 vulnerabilities in the root, HTML build template, `wordpress/` and `tools/perf-lhci` trees; `composer audit --locked`: none. Nothing third-party ships in the plugin ZIPs apart from the engine (own code). Dev-only licence flags are in `docs/legal/THIRD-PARTY-LICENSES.md`. | CI `audit` job |

## 4. Mutation testing

The runner (`tools/mutation/run.mjs`) removes one protection at a time in a copy of the tree and requires a test to fail. It now covers the core (74 mutations), the AI add-on (19) and the helper scripts; results of the full run for this candidate are in `docs/MUTATION-RESULTS-rc1.md` when that run has finished (see section 7). Survivors are listed there, not hidden.

## 5. Secrets and privacy

- No API key is ever stored by the add-on; it reads `SCROLL_CRAFT_AI_API_KEY` from a constant or the environment, and the settings page says only whether it was found.
- The redactor runs on every error and log line.
- The add-on is off by default, makes no request on activation, page load or in the background, and has no telemetry or update check. The core plugin makes no external request at all (asserted by a packaging test).

## 6. Residual risks and owner decisions

1. **No live provider test.** Nothing here has ever called a real AI provider. External provider support is labelled experimental. Decision: keep it experimental in 1.0.0, or test it with a throw-away key and a low provider-side spending limit before release.
2. **Preset quota is not transactional** (above). Accept, or serialise with a lock.
3. Wildcard allow-list entries (`*.example.com`) widen the exposure to a subdomain takeover at that provider. The settings text says so; prefer exact host names.
4. Spend figures are estimates unless the provider reports a cost. The provider's own spending limit is the real control.
5. Third-party providers registered through the filter are the registrant's responsibility.
6. Signing: the release manifest has SHA-256 sums but no signature. `docs/DISTRIBUTION.md` recommends signing the manifest before a public release.

## 7. Limits of this review

Not done: an independent audit, fuzzing beyond the unit tests, load testing, a review of the hosts and CDNs a site owner might put in front of this, and any live-provider testing. Items that depend on a run still in progress are named in the text.
