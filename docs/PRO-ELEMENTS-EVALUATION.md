# PRO Elements 4.4.2: security evaluation (2026-12-13, updated for Phase 4B)

**Outcome: not installed, not activated.** Scroll Craft (0.2.0 and 0.3.0) has no dependency on Elementor Pro or PRO Elements, so nothing in these milestones is blocked. PRO Elements compatibility remains **untested**.

Scope: the isolated WordPress Plugin Lab only. Nothing was installed anywhere. All downloads were read-only, kept outside the repository and the lab, and extracted into their own new directories.

## What was verified

| Check | Result |
|---|---|
| Source | `github.com/proelements/proelements` (default branch `master`, created 2020-07-15, 1,828 stars). Contributors: `proelements` (15 commits) and `webdados` (1). Maintainers are anonymous; no second independent confirmation that this repository is the "official" one was found. |
| Release asset | `v4.4.2`, published 2026-11-27 by `github-actions[bot]`, asset `pro-elements.zip`, 3,620,627 bytes. |
| Digest | GitHub's published digest `sha256:9e0b51e48c0aaf3179c54b1a84ff8cbd50404b77a6aedcba0b2db5cb86097531`. The downloaded file hashes to exactly that. This proves the file is what GitHub serves, nothing more: there is no separate signature or checksum file from the maintainers. |
| Package vs tag | The ZIP (1,840 entries) was compared with the GitHub archive of tag `v4.4.2`: `diff -r` found **zero differences**. Caveat: the tag itself contains the built plugin (minified assets, vendored code), so this shows package = tag, not tag = reviewable source. There is no build pipeline to audit. |
| License | `license.txt` says it is a GPLv3 derivative of Elementor Pro by Elementor Ltd., with "Modifications Copyright PRO Elements team". GitHub's license detector reports `NOASSERTION`. Whether the derivative is permitted is a legal question not answered here. |

## The reported Elementor Pro vulnerability

CVE-2026-32475: unauthenticated arbitrary file upload through the Forms upload field ("upload field array validation bypass"), CVSS reported as 9.8 by most sources, affecting Elementor Pro up to 4.2.1, fixed in Elementor Pro 4.2.2 on 2026-08-19, exploited in the wild from that same day. Sources: Wordfence, Patchstack, BleepingComputer, SecurityWeek, Rapid7 (found through search; the Wordfence advisory page itself returned an empty response to the fetch tool, so the technical mechanism below is **not** taken from the primary advisory).

What the fork shows:

- The fork has **no `v4.2.1` tag**. Its tags start at `v3.33.1` and include `v4.2.2`, `v4.2.3`, `v4.3.x`, `v4.4.x`.
- `modules/forms/fields/upload.php` in **v4.2.2 has no content-based validation**. It checks only the file extension, size and the (client-supplied) file name. v4.4.2 adds `is_uploaded_content_allowed()`: `wp_check_filetype_and_ext()`, a Phar/ZIP polyglot scan for image extensions, and a re-check in `process_field()` before the file is moved. The 4.2.2 changelog says only "Improved code security enforcement in Form widget".
- `fix_file_indices()` flattens only one level of nested array input, and `validation()` indexes `$files[$id]` directly. I could not establish by reading whether the specific array-based bypass is closed in 4.4.2, and I did not run an exploit (that would require installing it).

**Source inspection of the mechanism (second pass, 2026-12-13, Phase 4B).** The mechanism was read from Patchstack's write-up and then checked against the code (not the primary Wordfence text, which still could not be fetched, and no exploit was run):

- Reported cause: in the Forms upload field, `validation()` executed `return` instead of `continue` when the first entry of the submitted array was empty on a **non-required** upload field. That skipped validation of every later entry, while `process_field()` only skipped the empty entry and moved the later one (for example a `.php` file) into the uploads folder.
- **PRO Elements v4.4.2** (the same ZIP as above, SHA-256 `9e0b51e4…6097531`, matches GitHub's digest): `validation()` now uses `continue`; the extension check runs at validation (`is_file_type_valid`) and **again** in `process_field()` (`is_uploaded_content_allowed`: `wp_check_filetype_and_ext()`, Phar/ZIP polyglot scan). So the reported bypass is closed **by static reading** in 4.4.2, and a second, independent check now guards the move.
- Still unknown: the Wordfence primary text, the exact 4.2.1 to 4.2.2 diff (the fork has no 4.2.1 tag), and the end-to-end AJAX flow, because nothing was run. The Forms module cannot be switched off (no `is_active` override; the `wp_ajax_nopriv_elementor_pro_forms_send_form` hooks are always registered), so the exposure is any site that creates a Form with an upload field.

**Status: the specific flaw looks fixed in 4.4.2, but PRO Elements still must not be installed or activated without the owner's decision.** The reasons that remain are unchanged and independent of the CVE: anonymous maintainers with no second confirmation of provenance, an updater that installs from a GitHub archive with no checksum or signature check, retained Elementor-server references, and an unresolved legal status of the derivative. Scroll Craft 0.3.0, like 0.2.0, has no dependency on Elementor Pro or PRO Elements, nothing is blocked, and compatibility with them stays **untested**. Elementor Pro was not purchased.

## Update mechanism and outbound communication (static review)

- `updater/updater.php` is a generic GitHub updater. It reads the version from `raw.githubusercontent.com/proelements/proelements/master/pro-elements.php` and metadata from `api.github.com/repos/proelements/proelements` (every 6 hours, only in admin or cron), and installs from `https://github.com/proelements/proelements/archive/v{version}.zip` (the tag's source archive, not the release asset). **There is no checksum or signature verification.** Whoever controls that GitHub account or branch controls what every installed site runs next. That is the central supply-chain risk.
- Retained Elementor Pro licence code (`license/api.php`, `license/admin.php`) still references Elementor's own servers (`my.elementor.com/api/...`, including the template-library endpoint). Whether these calls are made, and what they send, was not observed at run time.
- Feature code contacts third parties only when a feature is used (Stripe, PayPal, Mailchimp, reCAPTCHA, Slack/Discord/webhook actions, Typekit, Facebook SDK).
- Grep for obvious backdoor patterns outside `vendor/`: no `system/exec/shell_exec/passthru/proc_open`, no `gzinflate`/`str_rot13`, no `create_function`, no user-creation or `wp_set_password` calls. `eval(` matched only `doubleval(`; `base64_decode` appears once, in the screenshots module. This is a signal, not an audit. There is no reference copy of Elementor Pro to diff against.

## Not done, and why

- Verified snapshot and "disable automatic updates for PRO Elements": only needed immediately before installation, so not performed for PRO Elements. (A verified snapshot of the lab was taken for the 0.2.0 work: see `WORDPRESS-PLUGIN-LAB.md`.)
- Runtime network capture: requires installing it.
- Independent confirmation of the maintainers or of the CVE mechanism: not possible from here.

## What would change the answer

All of these, in order: (1) the owner decides the anonymous-maintainer and update-channel risk is acceptable for an isolated, non-public lab; (2) the CVE's mechanism is read from the primary advisory and shown closed in 4.4.2 (or the lab never creates a Form with an upload field and the Forms module is disabled, which limits but does not remove the exposure); (3) the updater is neutralised (`auto_update_plugin` false, plus blocking `api.github.com` / `raw.githubusercontent.com` update checks while it is installed). Then: snapshot, install the verified asset, record network behaviour, test, restore the snapshot. Never on a client or production site.

Tracked as SC-07 in the central backlog.

## Re-check for the 1.0.0 release validation (2026-12-15)

**Outcome unchanged: not installed, not activated, compatibility untested.** Nothing was installed or downloaded for this re-check; only the public GitHub release list and commit list were read.

- Latest release is still **v4.4.2 (2026-11-27)**; the previous ones are v4.4.0 (2026-11-11) and v4.3.2 (2026-10-22). The newest commit is the v4.4.2 tag. So the package evaluated above is still the current one, and its recorded SHA-256 (`9e0b51e4…6097531`) still applies.
- No new information about the maintainers, a signed release, a checksum file or the legal status of the derivative was found, so none of the concerns below is resolved.

**Concerns that need an owner decision before PRO Elements is installed anywhere in the lab** (these are the same as above, restated as decisions):

1. **Provenance.** Anonymous maintainers; no second independent confirmation that this repository is the official continuation.
2. **Update channel.** The updater installs from a GitHub archive with no checksum or signature verification. Whoever controls that account controls every site that runs it.
3. **Licensing.** A GPLv3 derivative of Elementor Pro by Elementor Ltd. with "Modifications Copyright PRO Elements team"; GitHub's detector reports `NOASSERTION`; the legal status is a question for the owner (or counsel), not for a test.
4. **Retained calls to Elementor's servers** in the licence code (not observed at run time).
5. **Security history.** The reported upload flaw in Elementor Pro's Forms module (CVE-2026-32475) looks closed in 4.4.2 by reading the code only; the primary advisory could not be read and nothing was run.

**What Scroll Craft's release needs from this:** nothing. Scroll Craft has no dependency on Elementor Pro or PRO Elements; the Elementor widget is built on Elementor Free's public widget API (tested on 3.28.4 and 4.4.3), and the plugin makes no Pro-only calls. PRO Elements compatibility is therefore labelled **untested** in `docs/COMPATIBILITY.md` and in the release report, not "supported".

**Options for the owner** (recommended first): (a) leave it untested and say so (no action); (b) approve a time-boxed test in a **disposable wp-env** (not the shared lab), with automatic updates off and `api.github.com` / `raw.githubusercontent.com` blocked for the duration, then delete the environment; (c) approve installation in the shared lab with the same safeguards after a snapshot. Elementor Pro itself is a paid product and was not purchased.
