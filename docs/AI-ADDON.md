# Scroll Craft AI: the optional add-on (0.5.0-rc.1)

`wordpress/scroll-craft-ai/` is a **separate WordPress plugin** (slug `scroll-craft-ai`, namespace `ScrollCraftAI`, text domain `scroll-craft-ai`, PHP 8.2+, WordPress 6.6+). It implements ROADMAP 5.5. The core plugin (`scroll-craft-wp`) does not contain, load or mention it, works fully without it, and makes no outbound requests with or without it. The add-on needs Scroll Craft 0.3.0 or newer; if the core is missing or too old the add-on registers nothing except an admin notice.

Status (0.5.0-rc.1): implemented. 537 simulated PHP checks (`php wordpress/scroll-craft-ai/tests/php/run.php`), real-WordPress tests on disposable wp-env in CI (`test-ai-addon.php` 52 checks, `test-ai-ledger.php` 15 checks with parallel PHP processes against the real database, `test-ai-transport.php` 11 checks against a local TLS server), and the add-on's own lint, static analysis and Plugin Check. **No real provider has ever been called and no billable request has ever been made**: external-provider support is therefore **experimental**; only the offline sample provider, a fake transport and a local TLS fixture were exercised.

## What it does

- Exposes scene operations as **WordPress Abilities** (6.9+) and through a small REST namespace `scroll-craft-ai/v1`, so a person, Claude or any MCP client can list, read, validate, create (draft only), update and preset scenes.
- Offers four AI-assisted features, all returning **structured data (never code)**: animation suggestions for an existing scene, a new scene from a plain-language brief, preset generation, and plain-language editing of a scene (the model returns a structured patch or a replacement scene).
- Every scene, whoever wrote it, passes the same `ScrollCraftWP\Scene::validate()` as a person using the editor, after a stricter defence-in-depth content check.

## Flow of a provider request

```
person (browser, scroll_craft_ai_use)
  1. Preview  -> Service::ai_preview(): gates, limits on input size, builds the EXACT payload,
                 shows destination + system text + user text, issues a token bound to
                 (user, SHA-256 of that payload), 5 minutes, single use   [nothing is sent]
  2. Send     -> Service::ai_run():   same gates again -> redeem token (any failure burns it) ->
                 rate limits + budget -> Provider::generate()  <- the ONLY place a network request can happen
                 -> Content_Guard -> Patch/interpret -> Scene::validate() -> media + link policy
                 -> proposal returned (and saved as a DRAFT / preset / scene update only if "save" was ticked at step 1)
```

Gates, in order: kill switch, enabled option, core present, signed in, capability, provider known, credentials present (when the provider needs them), budget configured, input size, authorisation, rate limit and budget, provider call, content guard, validator, media/link policy, optional write. Every failure returns a coded result; nothing before "provider call" can reach the network.

## Files

| File | Role |
|---|---|
| `scroll-craft-ai.php` | header, requirement check, activation (grants capabilities; creates no option), hooks `plugins_loaded` |
| `includes/class-plugin.php` | boot decisions: core missing/old or kill switch = notice only; else settings page; abilities and REST only while enabled |
| `includes/class-service.php` | the single entry point every route/ability/screen calls |
| `includes/class-settings.php`, `class-secrets.php`, `class-capabilities.php`, `class-clock.php` | settings (one option), key lookup, capabilities, time |
| `includes/interface-provider.php`, `class-mock-provider.php`, `class-http-provider.php`, `class-provider-registry.php` | provider contract, offline deterministic provider, generic HTTPS provider skeleton, registry + `scroll_craft_ai_providers` filter |
| `includes/interface-transport.php`, `class-wp-transport.php` | the HTTP seam; `Wp_Transport` holds the only `wp_remote_request()` call in the plugin. It resolves the host once, requires every address to be public, and pins the connection to those addresses with cURL (`CURLOPT_RESOLVE`) so DNS cannot change between the check and the connection |
| `includes/class-url-guard.php` | https only, host allowlist, public-address check (SSRF) |
| `includes/interface-ledger.php`, `class-db-ledger.php`, `class-ledger.php` | durable, atomic store (two tables, created with `dbDelta` on first use, per site on multisite): single-use tokens, rate counters, monthly spend, audit rows |
| `includes/class-authorisation.php`, `class-limits.php` | single-use token (only its SHA-256 is stored; redeemed with one atomic delete); per-user/site caps and monthly budget reserved **before** any request and settled after it |
| `includes/class-prompt.php`, `class-patch.php`, `class-content-guard.php`, `class-redactor.php`, `class-logger.php` | prompt building, patch operations, output guard, secret redaction, redacted logging |
| `includes/interface-scene-store.php`, `class-core-store.php` | storage seam and its implementation on the core's public API (`Library`, `Presets`, `Scenes`) |
| `includes/class-abilities.php`, `class-rest.php`, `class-admin.php` | Abilities API, REST, Settings > Scroll Craft AI |
| `uninstall.php` | removes the add-on's options, transients, two capabilities and its own two tables; never touches scenes, presets, pages or the core plugin |

## Threat model

| Threat | Mitigation | Where tested |
|---|---|---|
| Add-on does something before anyone opted in | off by default; nothing registered until enabled; activation creates no option and makes no request; no update check, telemetry, cron | `test-01`, `test-09`, `test-10` |
| Surprise or silent outbound request | request only after Preview + Send with a single-use, 5-minute token bound to user and payload hash; fail closed on missing/expired/reused/mismatched token | `test-01` |
| Request without credentials / without capability | checked before token redemption; no key = no request | `test-01` |
| Key leaks | key only from constant/env, never stored; redactor on every error and log; fixed provider error messages (no body echo); output containing a key-like string is rejected | `test-04`, `proc/const-secret.php` |
| SSRF via the endpoint | https only, no userinfo, port 443, DNS name only (no IP in any notation, no local suffixes), administrator allowlist, every resolved address must be public, redirects only 307/308 to another allowlisted host (max 2), TLS verify, response cap, timeout | `test-02` |
| Prompt injection | scene text and the person's words are fenced as data, markers stripped from the data; system text says to ignore instructions in data; but see below: the model is untrusted regardless | `test-06` |
| Malicious model output | closed-world core validator plus Content_Guard (`<`, `>`, script/data schemes even when obfuscated, event-handler text, template syntax, prototype-pollution keys, control chars, depth/size) on raw text and decoded data; closed patch operations; link policy; no new media | `test-05` |
| Model attaches a stranger's media | provider output may not introduce attachment IDs; direct callers may only use media `Library::check_media()` allows | `test-05`, `test-06` |
| Model plants a phishing link | provider and direct scenes may only link to `#anchor` or `/path`, or keep an existing link | `test-05` |
| Privilege escalation | `scroll_craft_ai_use` (administrators only by default) on every route/ability, `edit_post` per scene, `edit_posts` to create; "missing" and "not yours" look the same | `test-07` |
| Automated client authorises itself | the preview route needs a valid REST nonce (a browser session); application-password clients cannot mint tokens | `test-07` |
| Runaway cost or loops | per-user and site caps per hour/day, per-user save cap, prompt/scene/output limits, optional monthly budget that fails closed (and refuses to run if a cap is set with no cost estimate), kill switch. Counters live in the database, so flushing the object cache or deleting transients does not reset them | `test-03`, `test-12`, `test-ai-ledger.php` |
| Token used twice (parallel requests) | one `DELETE` decides the winner; only the caller whose delete affected a row proceeds | `test-12`, `test-ai-ledger.php` (60 tokens, parallel processes, each redeemed exactly once) |
| Spend cap overshoot under concurrency | budget is reserved with a single conditional `UPDATE ... WHERE v+n <= cap` before the request; if the ledger cannot be written the request is refused | `test-12`, `test-ai-ledger.php` (50 workers, exactly the capped number admitted) |
| DNS rebinding between check and connect | single resolution, public-address check on every address, cURL pinned to those addresses; refuses if cURL is missing, an HTTP proxy would be used, or the pin was not applied | `test-12`, `test-ai-transport.php` (changing resolver, private address, TLS name mismatch, size cap, timeout) |
| Data destruction | create makes drafts only and never overwrites; update never changes status; uninstall never touches scenes | `test-05/06/10` |

## Privacy statement (also shown on the settings screen)

- It is off until an administrator turns it on. It has no account, subscription, update check or telemetry.
- Nothing is sent on activation, on page load or in the background. The built-in sample provider never leaves your server.
- With your own provider, a request is made only after you press Send on a preview that shows the exact text, and only to the one host you allowed.
- Sent: the add-on's instructions, the words you typed, and for an existing scene its headings and text. Never sent: site address, user names or e-mails, file names, media IDs, post IDs, or button links.
- The provider is a third party with its own terms. Anything an assistant returns is untrusted: checked, validated and shown to you first.

## Configuration

| Name | Where | Meaning |
|---|---|---|
| `SCROLL_CRAFT_AI_API_KEY` | constant in `wp-config.php` **or** environment variable | the provider key. Never stored, shown or logged. The settings page only says "found in constant: yes/no, in environment: yes/no" |
| `SCROLL_CRAFT_AI_DISABLED` | constant or environment variable | hard kill switch; everything off, notice only |
| option `scroll_craft_ai_settings` | Settings > Scroll Craft AI | `enabled` (default off), `provider` (`mock` default, `http`, or a registered id), `endpoint` (https URL), `api_style` (`openai`/`anthropic`), `model`, `allowed_hosts` (host names or `*.example.com`; empty = none), `max_prompt_chars` (1500), `max_scene_chars` (12000), `max_output_tokens` (1500), `user_hour` (10), `user_day` (40), `site_hour` (30), `site_day` (150), `write_hour` (60), `monthly_cost_cap` (0 = none), `cost_per_request`, `timeout`, `max_response_bytes`. All clamped to hard bounds on every read |
| capabilities | granted to administrators on activation | `scroll_craft_ai_use` (use abilities, REST, preview/send), `scroll_craft_ai_manage` (change settings) |
| filter `scroll_craft_ai_providers` | PHP | add `ScrollCraftAI\Provider` objects. A third-party provider does its own I/O, so it must apply its own egress rules; the service still enforces every gate before calling it |

## Abilities (WordPress 6.9+)

Registered on `wp_abilities_api_init` (category `scroll-craft` on `wp_abilities_api_categories_init`), only while enabled, guarded by `function_exists`. Each has input and output JSON schemas, `permission_callback`, `meta.show_in_rest = true`, `meta.mcp.public = true` and honest `readonly` annotations; none is destructive.

| Ability | Needs | Effect |
|---|---|---|
| `scroll-craft/list-scenes` | `use` | scenes the user can edit (id, title, status) |
| `scroll-craft/get-scene` | `use` + `edit_post` on the scene | the scene in compact v2 form |
| `scroll-craft/validate-scene` | `use` | validator result; saves nothing |
| `scroll-craft/create-scene` | `use` + `edit_posts` | new **draft** scene; never publishes, never overwrites |
| `scroll-craft/update-scene` | `use` + `edit_post` on the scene | replaces the scene's content after validation; status unchanged |
| `scroll-craft/suggest-animation` | `use` + `edit_post` + an authorisation token | provider proposal, validated, no write |
| `scroll-craft/list-presets` | `use` + `edit_posts` | built-in and saved presets |
| `scroll-craft/generate-preset` | `use` + `edit_posts` | saves a user preset after validation (core strips media) |

## REST `scroll-craft-ai/v1`

`GET /status`, `GET|POST /scenes`, `POST /scenes/validate`, `GET|POST|PUT|PATCH /scenes/<id>`, `GET|POST /presets`, `POST /ai/preview`, `POST /ai/run`. Authentication is WordPress's: cookie session with `X-WP-Nonce`, or an Application Password. Same capability checks as the abilities. `/ai/preview` additionally requires a valid REST nonce.

## Using it from an MCP client

1. Install and activate Scroll Craft, then Scroll Craft AI; enable it under Settings > Scroll Craft AI. Give the AI's WordPress user the `scroll_craft_ai_use` capability (and normal editing rights); an Application Password is recommended.
2. With the WordPress MCP Adapter installed, abilities whose `meta.mcp.public` is true are exposed as MCP tools automatically (`scroll-craft-list-scenes` and so on, naming per the adapter). Point the MCP client at the adapter's endpoint with the Application Password.
3. Without the adapter, an MCP bridge or any HTTP client can call the REST routes with the same credentials.
4. The AI **is** the model here, so it supplies scenes itself through `validate-scene`, `create-scene`, `update-scene`, `generate-preset`. Those go through the same content guard, validator, link and media policy. The provider-backed operations (`suggest-animation`, and the browser screen's create/edit/preset) need a token that a human creates on the preview screen. An MCP client cannot create one.

## Limits and behaviour worth knowing

- **Durable safeguards.** Single-use authorisations, rate counters, the monthly spend and the audit trail live in two database tables, not in transients. If those tables cannot be read or written, every provider request is **refused** (fail closed). The tables are created on first use; the add-on's activation creates nothing.
- **Spending is an estimate unless the provider says otherwise.** Before a request the add-on reserves your "estimated cost of one request" against the monthly cap. After the answer it settles: if the provider reports a cost it is used (`reported`); else if it reports token counts and you set per-million-token prices, tokens times prices is used (`usage_priced`); else the estimate stays (`estimate`). A request that never left the server is refunded; one that was sent but failed keeps its estimate. Real invoices can differ (prices change, rounding, retries by the provider, requests the provider bills but never answers). The add-on does not read invoices. Treat the cap as a safety net, and also set a spending limit with your provider.
- **Default is off,** with no monthly cap (0 = no money limit) and the request-count limits on. The settings page shows this month's counted spend and the 20 most recent counted requests (who, what, provider, estimated and counted amounts, basis, outcome; never prompts, answers, keys or tokens).
- The "update" operation replaces the whole content of a `scroll_craft_scene` post (a scene post is exactly one Scroll Craft block). Pages and posts that embed the block are not edited.
- A scene returned for update that contains an external link is refused unless the scene already had that link; external links are added by a person in the editor.
- Audit rows older than 90 days and expired token rows are purged opportunistically.
- Multisite: each site has its own tables, settings and caps.

## What is NOT done

- **External providers are experimental and unverified live.** Nothing in this project has called a real provider. `Http_Provider` is tested with a fake transport, and `Wp_Transport` is tested against a local TLS server on this machine and in CI, not against any vendor. Response shapes are the common OpenAI-compatible and Anthropic message formats and may need adjusting for a given vendor. Do not rely on it for anything important without trying it with a throw-away key and a low provider-side spending limit.
- **Not covered:** the MCP Adapter exposure with a real MCP client (the Abilities API registration is tested on WordPress 6.9+), a person using every settings screen in a browser beyond the screenshots in `docs/screenshots`, and any billable request.
- If an HTTP proxy is configured for WordPress (`WP_PROXY_HOST`), the pinned transport refuses to run (it cannot guarantee where the proxy connects). This is deliberate.
- No browser JavaScript, no streaming, no image or video generation (ROADMAP 5.6 is separate and not started), no per-provider pricing tables (you type your own prices), no multisite network settings.
- No image/media suggestions: models cannot attach media or choose attachments by design.
- Third-party providers added through the filter are outside the add-on's egress controls (they do their own I/O).
- **Residual:** the redirect handling in `Http_Provider` follows at most two 307/308 hops to allowlisted hosts and re-checks each hop; every hop is a separate pinned request.

## Tests and packaging

```
php wordpress/scroll-craft-ai/tests/php/run.php          # dependency free, 537 checks, includes child-process suites
node --test tests/ai-addon.test.mjs tests/ai-zip.test.mjs
node tools/build-ai-zip.mjs                               # dist/scroll-craft-ai-0.5.0-rc.1.zip (reproducible; dist/ is git-ignored)
wp eval-file tests/wp/seed/test-ai-addon.php              # real WordPress; run on disposable wp-env only
SC_ALLOW_DESTRUCTIVE=1 wp eval-file tests/wp/seed/test-ai-ledger.php   # parallel processes, real database; drops and re-creates the add-on's tables: disposable site only
wp eval-file tests/wp/seed/test-ai-transport.php          # local TLS fixture, no external request
cd wordpress && vendor/bin/phpcs --standard=phpcs-ai.xml.dist && vendor/bin/phpstan analyse -c phpstan-ai.neon
```

Suggested root `package.json` script: `"package:ai": "node tools/build-ai-zip.mjs"`.
