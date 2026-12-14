# Scroll Craft AI: the optional add-on (0.4.0)

`wordpress/scroll-craft-ai/` is a **separate WordPress plugin** (slug `scroll-craft-ai`, namespace `ScrollCraftAI`, text domain `scroll-craft-ai`, PHP 8.2+, WordPress 6.6+). It implements ROADMAP 5.5. The core plugin (`scroll-craft-wp`) does not contain, load or mention it, works fully without it, and makes no outbound requests with or without it. The add-on needs Scroll Craft 0.3.0 or newer; if the core is missing or too old the add-on registers nothing except an admin notice.

Status: implemented; unit tested against stubs (492 PHP checks, plus ZIP checks) and run on real WordPress in disposable wp-env: `tests/wp/seed/test-ai-addon.php` 51 checks on WordPress 6.6.2 (1 skipped: no Abilities API before 6.9) and 52/52 on WordPress 7.2 including the Abilities API. The MCP Adapter exposure, the wp-admin settings page in a browser and a live provider call have **not** been exercised (see "What is NOT done").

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
| `includes/interface-transport.php`, `class-wp-transport.php` | the HTTP seam; `Wp_Transport` holds the only `wp_remote_request()` call in the plugin |
| `includes/class-url-guard.php` | https only, host allowlist, public-address check (SSRF) |
| `includes/class-authorisation.php`, `class-limits.php` | single-use token; per-user/site caps and monthly budget |
| `includes/class-prompt.php`, `class-patch.php`, `class-content-guard.php`, `class-redactor.php`, `class-logger.php` | prompt building, patch operations, output guard, secret redaction, redacted logging |
| `includes/interface-scene-store.php`, `class-core-store.php` | storage seam and its implementation on the core's public API (`Library`, `Presets`, `Scenes`) |
| `includes/class-abilities.php`, `class-rest.php`, `class-admin.php` | Abilities API, REST, Settings > Scroll Craft AI |
| `uninstall.php` | removes only the add-on's option, transients and two capabilities |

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
| Runaway cost or loops | per-user and site caps per hour/day, per-user save cap, prompt/scene/output limits, optional monthly budget that fails closed (and refuses to run if a cap is set with no cost estimate), kill switch | `test-03` |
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

- Counters are fixed-window transients, advanced before the request; heavy concurrency can overshoot by a request or two, never undershoot.
- The monthly budget counts `cost_per_request x requests` in a unit you choose; it does not read real invoices.
- The "update" operation replaces the whole content of a `scroll_craft_scene` post (a scene post is exactly one Scroll Craft block). Pages and posts that embed the block are not edited.
- A scene returned for update that contains an external link is refused unless the scene already had that link; external links are added by a person in the editor.

## What is NOT done

- **Partly run on real WordPress.** Real-site coverage is the in-process suite above (REST routes, capability checks, Abilities registration on 7.2, activation and settings, rate limits against the real transient store, no external request). Not covered: the MCP Adapter exposure, a human using the settings page in a browser, uninstall, and any real provider. No live or billable request was ever made.
- **No real provider has ever been called**; `Http_Provider` is tested with a fake transport only. Response shapes are the common OpenAI-compatible and Anthropic message formats and may need adjusting for a given vendor.
- DNS is resolved by the guard and again by the HTTP library, so a DNS-rebinding race is narrowed (WordPress `reject_unsafe_urls`, TLS verification) but not eliminated. Use a provider host you trust.
- No browser JavaScript, no streaming, no image or video generation (ROADMAP 5.6 is separate and not started), no per-provider pricing tables, no usage dashboard, no multisite network settings.
- No image/media suggestions: models cannot attach media or choose attachments by design.
- The authorisation token store and rate counters are transients; with a persistent object cache and extreme concurrency a token could in theory be redeemed twice before the delete is seen. The rate limits and budget still apply.
- Third-party providers added through the filter are outside the add-on's egress controls.

## Tests and packaging

```
php wordpress/scroll-craft-ai/tests/php/run.php          # dependency free, 492 checks, includes 4 child-process suites
node --test tests/ai-addon.test.mjs tests/ai-zip.test.mjs
node tools/build-ai-zip.mjs                               # dist/scroll-craft-ai-0.4.0.zip (reproducible; dist/ is git-ignored)
wp eval-file tests/wp/seed/test-ai-addon.php              # real WordPress; run on disposable wp-env 6.6.2 and 7.2; use a disposable site
cd wordpress && vendor/bin/phpcs --standard=phpcs-ai.xml.dist && vendor/bin/phpstan analyse -c phpstan-ai.neon
```

Suggested root `package.json` script: `"package:ai": "node tools/build-ai-zip.mjs"`.
