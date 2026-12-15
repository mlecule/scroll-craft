| id | area | mutation | result | caught by / note |
|---|---|---|---|---|
| scene-unknown-keys | scene validator | unknown and unsupported keys are no longer rejected | killed | php tests/php/run.php |
| scene-markup-allowed | scene validator | HTML tags in text are no longer rejected | killed | php tests/php/run.php |
| scene-control-chars | scene validator | control characters in text are no longer rejected | killed | php tests/php/run.php |
| scene-text-length | scene validator | maximum text length is no longer enforced | killed | php tests/php/run.php |
| scene-link-quotes | scene validator | quotes, angle brackets and backslashes are allowed in links | killed | php tests/php/run.php |
| scene-link-javascript | scene validator | javascript: links are accepted | killed | php tests/php/run.php |
| scene-link-protocol-relative | scene validator | protocol-relative //host links are accepted | killed | php tests/php/run.php |
| scene-link-length | scene validator | link length limit removed | killed | node --test tests/mutation-guards.test.mjs (added) |
| scene-colour-format | scene validator | colour values are not format-checked | killed | php tests/php/run.php |
| scene-size-limit | scene validator | scene size limit raised 1000x | killed | php tests/php/run.php |
| scene-layer-limit | scene validator | layer count limit raised 100x | killed | php tests/php/run.php |
| scene-utf8 | scene validator | invalid UTF-8 text is accepted | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-max-bytes | scene exchange | import file size limit raised 1000x | killed | php tests/php/run.php |
| exchange-max-depth | scene exchange | JSON nesting limit raised 100x | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-ext-svg | scene exchange | svg file names are accepted | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-mime-svg | scene exchange | image/svg+xml is an accepted media type | killed | php tests/php/run.php |
| exchange-ext-check | scene exchange | file extension is not checked against the allowed list | killed | php tests/php/run.php |
| exchange-bad-segment | scene exchange | php inside a file name (shell.php.png) is accepted | killed | php tests/php/run.php |
| exchange-filename-chars | scene exchange | path separators and special characters allowed in file names | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-dot-file | scene exchange | hidden file names (.htaccess) are accepted | killed | node --test tests/mutation-guards.test.mjs (added) |
| exchange-mime-check | scene exchange | declared MIME type is not checked against the allowed list | killed | php tests/php/run.php |
| lib-rest-can-edit | library authorization | every library route is open to anyone | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-update-owner | library authorization | a user can overwrite any preset | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-delete-owner | library authorization | a user can delete any preset | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-delete-type | library authorization | preset delete route can delete any post type | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-list-filter | library authorization | scene list shows scenes the user cannot edit | killed | node --test tests/mutation-guards.test.mjs (added) |
| lib-rest-route-permission | library authorization | POST routes lose their permission callback | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-media-read-post | library authorization | media can be attached without read access to it | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-media-mime | library authorization | any attachment type is accepted as scene media | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-scene-edit-cap | library authorization | a scene can be read without edit rights | killed | node --test tests/mutation-guards.test.mjs (added) |
| library-import-cap | library authorization | import runs for users without edit_posts | killed | node --test tests/mutation-guards.test.mjs (added) |
| render-escape-heading | renderer escaping | heading text is not escaped | killed | php tests/php/run.php |
| render-escape-body | renderer escaping | paragraph text is not escaped | killed | php tests/php/run.php |
| render-escape-attr | renderer escaping | attribute values are not escaped | killed | php tests/php/run.php |
| render-escape-url | renderer escaping | button link is not escaped or scheme-filtered | killed | php tests/php/run.php |
| render-escape-cue | renderer escaping | cue attribute is not escaped | equivalent | $cue is built from number_format() output (digits, '.', '-', a space), so esc_attr() never changes it: defence in depth, no observable difference |
| safe-url-https | claude scripts | plain http download URLs accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-credentials | claude scripts | URLs with credentials accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-port | claude scripts | non-standard ports accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-ip | claude scripts | IP-literal hosts accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-local | claude scripts | localhost and single-label hosts accepted | killed | node --test tests/safe-url.test.mjs |
| safe-url-allowlist | claude scripts | download host allowlist ignored | killed | node --test tests/safe-url.test.mjs |
| safe-url-suffix | claude scripts | evilkie.ai matches kie.ai (suffix confusion) | killed | node --test tests/safe-url.test.mjs |
| safe-url-local-target | claude scripts | verification browser may open remote pages without --allow-remote | killed | node --test tests/safe-url.test.mjs |
| safe-download-redirect-recheck | claude scripts | redirect hops are not re-validated | killed | node --test tests/safe-download.test.mjs |
| safe-download-redirect-limit | claude scripts | unlimited redirects | killed | node --test tests/safe-download.test.mjs |
| safe-download-size-declared | claude scripts | declared content-length cap ignored | killed | node --test tests/mutation-guards.test.mjs (added) |
| safe-download-size-stream | claude scripts | streamed size cap ignored | killed | node --test tests/safe-download.test.mjs |
| safe-download-extension | claude scripts | downloads may be written with any extension | killed | node --test tests/safe-download.test.mjs |
| safe-download-manual-redirect | claude scripts | redirects followed by fetch itself (unchecked hops) | killed | node --test tests/mutation-guards.test.mjs (added) |
| guard-origin-check | claude scripts | off-origin requests are not blocked | killed | node --test tests/guard.test.mjs |
| guard-allowed-origin | claude scripts | policy allows every http(s) origin | killed | node --test tests/guard.test.mjs |
| guard-redirect-check | claude scripts | redirects to unapproved origins are followed | killed | node --test tests/guard.test.mjs |
| guard-service-workers | claude scripts | service workers can bypass interception | killed | node --test tests/mutation-guards.test.mjs (added) |
| guard-non-http | claude scripts | file:, ftp: and other schemes are allowed | equivalent | a non-http(s) URL has the opaque origin "null", and parseAllowOrigins() can only ever add http(s) origins, so allowed.has(origin) is false anyway: the line is redundant defence in depth |
| engine-destroy-listeners | engine cleanup | destroy() leaves event listeners attached | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-raf | engine cleanup | destroy() leaves the frame loop running | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-io | engine cleanup | destroy() leaves the IntersectionObserver connected | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-blob | engine cleanup | destroy() leaks blob URLs | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-instances | engine cleanup | destroyed instances stay in ScrollCraft.instances | killed | node --test tests/engine-browser.test.mjs (timeout) |
| engine-destroy-idempotent | engine cleanup | destroy() is no longer idempotent | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-destroy-sc-ready | engine cleanup | destroy() leaves the scoped root marked ready | killed | node --test tests/engine-browser.test.mjs (timeout) |
| engine-destroy-inflight-fetch | engine cleanup | a clip fetch that resolves after destroy() still attaches a blob URL | killed | node --test tests/engine-cleanup.test.mjs (added; see note) |
| prune-detached-connected | engine cleanup | prune() destroys nothing (editor re-renders leak instances) | killed | node --test tests/engine-cleanup.test.mjs (added) |
| prune-detached-too-much | engine cleanup | prune() destroys live instances too | killed | node --test tests/engine-cleanup.test.mjs (added) |
| engine-reduced-motion | engine reduced motion | prefers-reduced-motion is ignored | killed | node --test tests/engine-browser.test.mjs (timeout) |
| v3-keys-in-v2 | scene validator | version 3 keys are accepted in version 2 documents | killed | php tests/php/run.php |
| v3-alt-required | scene validator | picture without a description is accepted | killed | php tests/php/run.php |
| inline-escape-first | renderer escaping | inline marks: text is no longer escaped before the tags are added | killed | php tests/php/run.php |
| inline-opt-in | renderer escaping | inline marks apply even when the scene did not opt in | killed | php tests/php/run.php |
| export-strips-picture-ids | scene exchange | an export or preset keeps picture attachment IDs | killed | php tests/php/run.php |
| preview-frame-source | preview frame | the preview frame obeys messages from any window | killed | node --test tests/wp-preview-frame.test.mjs (added) |
| preview-frame-sandbox | preview frame | the preview frame gets same-origin access to the editor | killed | node --test tests/wp-preview-frame.test.mjs (added) |
| motion-pause-stops | accessibility | the Pause animations choice is no longer remembered | killed | node --test tests/wp-layouts.test.mjs (added) |
| ai-auth-payload-bound | ai authorisation | a token authorises a different payload | killed | php scroll-craft-ai/tests/php/run.php |
| ai-auth-user-bound | ai authorisation | a token authorises another user | killed | php scroll-craft-ai/tests/php/run.php |
| ai-auth-expiry | ai authorisation | an expired token is accepted | killed | php scroll-craft-ai/tests/php/run.php |
| ai-auth-fail-closed-issue | ai authorisation | a token is handed out even though it could not be stored | killed | php scroll-craft-ai/tests/php/run.php |
| ai-auth-ready-check | ai authorisation | redeeming does not fail closed when the ledger is unavailable | killed | php scroll-craft-ai/tests/php/run.php |
| ai-limits-null-is-ok | ai limits | a ledger error counts as 'limit passed' (fails open) | killed | php scroll-craft-ai/tests/php/run.php |
| ai-limits-budget-null-ok | ai limits | a budget ledger error counts as 'budget passed' (fails open) | killed | php scroll-craft-ai/tests/php/run.php |
| ai-limits-rollback | ai limits | a refused budget leaves the rate counters incremented | killed | php scroll-craft-ai/tests/php/run.php |
| ai-limits-audit-required | ai limits | a request may be sent without an audit record | killed | php scroll-craft-ai/tests/php/run.php |
| ai-limits-unsent-refund | ai limits | a request that never left the server still costs budget | killed | php scroll-craft-ai/tests/php/run.php |
| ai-limits-actual-settle | ai limits | provider-reported usage is not applied to the month's total | killed | php scroll-craft-ai/tests/php/run.php |
| ai-service-reserve-before-send | ai service | a refused reservation does not stop the request | killed | php scroll-craft-ai/tests/php/run.php |
| ai-service-token-required | ai service | a preview without a stored token still reports success | killed | php scroll-craft-ai/tests/php/run.php |
| ai-transport-ip-check | ai transport | resolved addresses are not checked before connecting | killed | php scroll-craft-ai/tests/php/run.php |
| ai-transport-pin-applied | ai transport | an unpinned request is accepted | killed | php scroll-craft-ai/tests/php/run.php |
| ai-transport-no-redirect | ai transport | the transport follows redirects by itself | killed | php scroll-craft-ai/tests/php/run.php |
| ai-transport-sslverify | ai transport | TLS certificates are not verified | killed | php scroll-craft-ai/tests/php/run.php |
| ai-urlguard-private | ai url guard | private addresses are accepted by the URL guard | killed | php scroll-craft-ai/tests/php/run.php |
| ai-urlguard-allowlist | ai url guard | the host allow-list is not enforced | killed | php scroll-craft-ai/tests/php/run.php |

| clip-gate-always-open | engine clip gate | the hero video is fetched at load again | killed | node --test tests/engine-cleanup.test.mjs (added) |
| clip-gate-scroll-ignored | engine clip gate | a scroll no longer releases the clip | killed | node --test tests/engine-cleanup.test.mjs (added) |
| clip-gate-idle-never | engine clip gate | an idle page never releases the clip | killed | node --test tests/engine-cleanup.test.mjs (added) |

Full run on the release candidate: 93 mutations, 90 killed, **1 survived**, 2 equivalent, 0 errored. The survivor (`engine-destroy-inflight-fetch`) was a real regression of the test suite caused by engine 1.1.0: the clip gate means no fetch is in flight when the old test called `destroy()` immediately after `mount()`, so the test no longer tested anything. The test now opens the gate first (a scroll event) so the fetch is really in flight; the mutant is killed again. Three new mutations for the clip gate were added (rows above) and run on their own after the fix: 4 of 4 killed. The full run was not repeated after the fix: **total now 96 mutations; 94 killed, 0 survived, 2 equivalent** (corrected in rc.2: the first draft said 93 killed, which does not add up to 96; see `docs/MUTATION-RESULTS-rc2.md` for the full re-run) (the three new rows plus the fixed one were run separately).
