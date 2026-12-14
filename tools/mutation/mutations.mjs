// Declarative mutation list for tools/mutation/run.mjs.
// Each entry: id, area, file (repo-relative; an array applies the same change to every listed file),
// search (EXACT text, must occur once unless all:true), replace, what (one line for the report),
// existing: test commands that already existed and should FAIL on the mutant,
// added:    tests written because a mutation survived (docs/MUTATION-TESTING.md says which and why),
// equivalent: set ONLY with a written reason after a survivor was investigated and shown not to change behaviour.
const PHP = { SCROLLCRAFT_REQUIRE_PHP: "1" };
const BROWSER = { SCROLLCRAFT_REQUIRE_BROWSER: "1" };

export const COMMANDS = {
  "php-suite": { name: "php tests/php/run.php", bin: "php", args: ["wordpress/scroll-craft-wp/tests/php/run.php"], env: PHP, timeout: 120000 },
  "guards": { name: "node --test tests/mutation-guards.test.mjs", bin: "node", args: ["--test", "tests/mutation-guards.test.mjs"], env: { ...PHP, ...BROWSER }, timeout: 180000 },
  "cleanup": { name: "node --test tests/engine-cleanup.test.mjs", bin: "node", args: ["--test", "--test-timeout=30000", "tests/engine-cleanup.test.mjs"], env: BROWSER, timeout: 180000 },
  "safe-url": { name: "node --test tests/safe-url.test.mjs", bin: "node", args: ["--test", "tests/safe-url.test.mjs"] },
  "safe-download": { name: "node --test tests/safe-download.test.mjs", bin: "node", args: ["--test", "tests/safe-download.test.mjs"] },
  "guard": { name: "node --test tests/guard.test.mjs", bin: "node", args: ["--test", "tests/guard.test.mjs"], env: BROWSER },
  "engine-browser": { name: "node --test tests/engine-browser.test.mjs", bin: "node", args: ["--test", "--test-timeout=60000", "tests/engine-browser.test.mjs"], env: BROWSER, timeout: 150000 },
  "preview-frame": { name: "node --test tests/wp-preview-frame.test.mjs", bin: "node", args: ["--test", "--test-timeout=60000", "tests/wp-preview-frame.test.mjs"], env: { ...PHP, ...BROWSER }, timeout: 180000 },
  "layouts": { name: "node --test tests/wp-layouts.test.mjs", bin: "node", args: ["--test", "--test-timeout=60000", "tests/wp-layouts.test.mjs"], env: { ...PHP, ...BROWSER }, timeout: 300000 },
  "ai-php": { name: "php scroll-craft-ai/tests/php/run.php", bin: "php", args: ["wordpress/scroll-craft-ai/tests/php/run.php"], env: PHP, timeout: 180000 },
  "wp-renderer": { name: "node --test tests/wp-renderer.test.mjs", bin: "node", args: ["--test", "tests/wp-renderer.test.mjs"], env: { ...PHP, ...BROWSER } },
};

const INC = "wordpress/scroll-craft-wp/includes/";
const SCENE = INC + "class-scene.php", EXCH = INC + "class-scene-exchange.php", REND = INC + "class-renderer.php";
const LIBREST = INC + "class-library-rest.php", LIB = INC + "class-library.php";
const LIBDIR = "plugins/nateherk-design/skills/scroll-craft/scripts/lib/";
const ENGINES = ["plugins/nateherk-design/skills/scroll-craft/engine/scrollcraft.js", "wordpress/scroll-craft-wp/assets/engine/scrollcraft.js"];

const AI = "wordpress/scroll-craft-ai/includes/";
const M = (id, area, file, search, replace, what, extra = {}) => ({ id, area, file, search, replace, what, existing: ["php-suite"], added: area === "scene validator" || area === "scene exchange" ? ["guards"] : [], ...extra });

export const MUTATIONS = [
  // ---- Scene validator strictness
  M("scene-unknown-keys", "scene validator", SCENE, "if ( in_array( $k, $allowed, true ) ) {\n\t\t\t\tcontinue;\n\t\t\t}", "if ( true ) {\n\t\t\t\tcontinue;\n\t\t\t}", "unknown and unsupported keys are no longer rejected"),
  M("scene-markup-allowed", "scene validator", SCENE, "'/<\\s*\\/?\\s*[a-zA-Z!?]/'", "'/<\\s*\\/?\\s*ZZNEVER/'", "HTML tags in text are no longer rejected"),
  M("scene-control-chars", "scene validator", SCENE, "$bad = $multiline ? '/[\\x00-\\x09\\x0B-\\x1F\\x7F]/' : '/[\\x00-\\x1F\\x7F]/';", "$bad = '/ZZNEVER/';", "control characters in text are no longer rejected"),
  M("scene-text-length", "scene validator", SCENE, "if ( $len < $min || $len > $max ) {", "if ( $len < $min ) {", "maximum text length is no longer enforced"),
  M("scene-link-quotes", "scene validator", SCENE, "$no_bad = ! preg_match( '/[\"\\'<>\\\\\\\\`]/', $v );", "$no_bad = true;", "quotes, angle brackets and backslashes are allowed in links"),
  M("scene-link-javascript", "scene validator", SCENE, "|| preg_match( '/^tel:\\+?[0-9\\-]{3,25}$/D', $v );", "|| preg_match( '/^tel:\\+?[0-9\\-]{3,25}$/D', $v ) || preg_match( '/^javascript:/i', $v );", "javascript: links are accepted"),
  M("scene-link-protocol-relative", "scene validator", SCENE, "'#^/(?!/)[\\x21-\\x7E]*$#D'", "'#^/[\\x21-\\x7E]*$#D'", "protocol-relative //host links are accepted"),
  M("scene-link-length", "scene validator", SCENE, "if ( strlen( $v ) > self::URL_MAX ) {", "if ( false ) {", "link length limit removed"),
  M("scene-colour-format", "scene validator", SCENE, "if ( ! preg_match( '/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/D', $v ) ) {", "if ( false ) {", "colour values are not format-checked"),
  M("scene-size-limit", "scene validator", SCENE, "public const MAX_JSON_CHARS = 20000;", "public const MAX_JSON_CHARS = 20000000;", "scene size limit raised 1000x"),
  M("scene-layer-limit", "scene validator", SCENE, "public const MAX_LAYERS     = 12;", "public const MAX_LAYERS     = 1200;", "layer count limit raised 100x"),
  M("scene-utf8", "scene validator", SCENE, "if ( ! mb_check_encoding( $v, 'UTF-8' ) ) {", "if ( false ) {", "invalid UTF-8 text is accepted"),
  // ---- Scene_Exchange importer
  M("exchange-max-bytes", "scene exchange", EXCH, "public const MAX_BYTES        = 100000;", "public const MAX_BYTES        = 100000000;", "import file size limit raised 1000x"),
  M("exchange-max-depth", "scene exchange", EXCH, "public const MAX_DEPTH        = 12;", "public const MAX_DEPTH        = 1200;", "JSON nesting limit raised 100x"),
  M("exchange-ext-svg", "scene exchange", EXCH, "'image' => array( 'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif' ),", "'image' => array( 'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'svg' ),", "svg file names are accepted"),
  M("exchange-mime-svg", "scene exchange", EXCH, "'image' => array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif' ),", "'image' => array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/svg+xml' ),", "image/svg+xml is an accepted media type"),
  M("exchange-ext-check", "scene exchange", EXCH, "if ( ! in_array( $last, self::EXT[ $kind ], true ) ) {", "if ( false ) {", "file extension is not checked against the allowed list"),
  M("exchange-bad-segment", "scene exchange", EXCH, "'/^(php\\d?|phtml|", "'/^(zznever|phtml|", "php inside a file name (shell.php.png) is accepted"),
  M("exchange-filename-chars", "scene exchange", EXCH, "preg_match( '#[\\\\\\\\/\\x00-\\x1F\\x7F<>\"\\':*?|]#', $fn )", "preg_match( '#ZZNEVER#', $fn )", "path separators and special characters allowed in file names"),
  M("exchange-dot-file", "scene exchange", EXCH, "|| '.' === $fn[0] ) {", ") {", "hidden file names (.htaccess) are accepted"),
  M("exchange-mime-check", "scene exchange", EXCH, "if ( ! is_string( $mime ) || ! in_array( $mime, self::MIME[ $kind ], true ) ) {", "if ( ! is_string( $mime ) ) {", "declared MIME type is not checked against the allowed list"),
  // ---- Library REST permissions, nonce route and ownership
  M("lib-rest-can-edit", "library authorization", LIBREST, "if ( current_user_can( 'edit_posts' ) ) {\n\t\t\treturn true;", "if ( true ) {\n\t\t\treturn true;", "every library route is open to anyone", { existing: ["php-suite"], added: ["guards"] }),
  M("lib-rest-update-owner", "library authorization", LIBREST, "if ( ! $pid || ! current_user_can( 'edit_post', $pid ) ) {", "if ( ! $pid ) {", "a user can overwrite any preset", { existing: ["php-suite"], added: ["guards"] }),
  M("lib-rest-delete-owner", "library authorization", LIBREST, "if ( ! $pid || ! current_user_can( 'delete_post', $pid ) || Presets::POST_TYPE !== get_post_type( $pid ) ) {", "if ( ! $pid || Presets::POST_TYPE !== get_post_type( $pid ) ) {", "a user can delete any preset", { existing: ["php-suite"], added: ["guards"] }),
  M("lib-rest-delete-type", "library authorization", LIBREST, "|| Presets::POST_TYPE !== get_post_type( $pid ) ) {", ") {", "preset delete route can delete any post type", { existing: ["php-suite"], added: ["guards"] }),
  M("lib-rest-list-filter", "library authorization", LIBREST, "if ( current_user_can( 'edit_post', $post->ID ) ) {\n\t\t\t\t$out[] = array(", "if ( true ) {\n\t\t\t\t$out[] = array(", "scene list shows scenes the user cannot edit", { existing: ["php-suite"], added: ["guards"] }),
  M("lib-rest-route-permission", "library authorization", LIBREST, "'permission_callback' => array( self::class, 'can_edit' ),\n\t\t);", "'permission_callback' => '__return_true',\n\t\t);", "POST routes lose their permission callback", { existing: ["php-suite"], added: ["guards"] }),
  M("library-media-read-post", "library authorization", LIB, "|| ! current_user_can( 'read_post', $id ) ) {", ") {", "media can be attached without read access to it", { existing: ["php-suite"], added: ["guards"] }),
  M("library-media-mime", "library authorization", LIB, "return in_array( get_post_mime_type( $id ), 'video' === $kind ? self::VIDEO_TYPES : self::IMAGE_TYPES, true );", "return true;", "any attachment type is accepted as scene media", { existing: ["php-suite"], added: ["guards"] }),
  M("library-scene-edit-cap", "library authorization", LIB, "|| ! current_user_can( 'edit_post', $post_id ) ) {\n\t\t\treturn self::fail( 'not_found'", ") {\n\t\t\treturn self::fail( 'not_found'", "a scene can be read without edit rights", { existing: ["php-suite"], added: ["guards"] }),
  M("library-import-cap", "library authorization", LIB, "if ( ! current_user_can( 'edit_posts' ) ) {\n\t\t\treturn self::fail( 'forbidden'", "if ( false ) {\n\t\t\treturn self::fail( 'forbidden'", "import runs for users without edit_posts", { existing: ["php-suite"], added: ["guards"] }),
  // ---- HTML escaping in the renderer
  M("render-escape-heading", "renderer escaping", REND, "$html = 'kinetic' === $l['effect'] ? esc_html( $l['text'] ) : self::inline( $l['text'] );", "$html = $l['text'];", "heading text is not escaped"),
  M("render-escape-body", "renderer escaping", REND, "$lines = array_map( array( self::class, 'inline' ), explode(", "$lines = array_map( 'strval', explode(", "paragraph text is not escaped"),
  M("render-escape-attr", "renderer escaping", REND, "esc_attr( $value ) . '\"'", "$value . '\"'", "attribute values are not escaped"),
  M("render-escape-url", "renderer escaping", REND, "href=\"' . esc_url( $l['url'] )", "href=\"' . $l['url']", "button link is not escaped or scheme-filtered"),
  M("render-escape-cue", "renderer escaping", REND, "$attrs = ' data-sc-cue=\"' . esc_attr( $cue ) . '\"' . self::motion_attrs( $l );\n\t\t\tif ( 'reveal'", "$attrs = ' data-sc-cue=\"' . $cue . '\"' . self::motion_attrs( $l );\n\t\t\tif ( 'reveal'", "cue attribute is not escaped", { equivalent: "$cue is built from number_format() output (digits, '.', '-', a space), so esc_attr() never changes it: defence in depth, no observable difference" }),
  // ---- Claude plugin scripts: safe-url, safe-download, request-guard
  M("safe-url-https", "claude scripts", LIBDIR + "safe-url.mjs", "if (u.protocol !== \"https:\") throw", "if (false) throw", "plain http download URLs accepted", { existing: ["safe-url", "safe-download"] }),
  M("safe-url-credentials", "claude scripts", LIBDIR + "safe-url.mjs", "if (u.username || u.password) throw", "if (false) throw", "URLs with credentials accepted", { existing: ["safe-url", "safe-download"] }),
  M("safe-url-port", "claude scripts", LIBDIR + "safe-url.mjs", "if (u.port && u.port !== \"443\") throw", "if (false) throw", "non-standard ports accepted", { existing: ["safe-url", "safe-download"] }),
  M("safe-url-ip", "claude scripts", LIBDIR + "safe-url.mjs", "if (isIpLiteral(u.hostname)) throw", "if (false) throw", "IP-literal hosts accepted", { existing: ["safe-url", "safe-download"] }),
  M("safe-url-local", "claude scripts", LIBDIR + "safe-url.mjs", "if (isLocalName(u.hostname)) throw", "if (false) throw", "localhost and single-label hosts accepted", { existing: ["safe-url", "safe-download"] }),
  M("safe-url-allowlist", "claude scripts", LIBDIR + "safe-url.mjs", "if (allowedHosts && !hostMatches(u.hostname, allowedHosts)) {", "if (false) {", "download host allowlist ignored", { existing: ["safe-url", "safe-download"] }),
  M("safe-url-suffix", "claude scripts", LIBDIR + "safe-url.mjs", "h.endsWith(\".\" + s)", "h.endsWith(s)", "evilkie.ai matches kie.ai (suffix confusion)", { existing: ["safe-url", "safe-download"] }),
  M("safe-url-local-target", "claude scripts", LIBDIR + "safe-url.mjs", "if (!local && !allowRemote) {", "if (false) {", "verification browser may open remote pages without --allow-remote", { existing: ["safe-url", "guard"] }),
  M("safe-download-redirect-recheck", "claude scripts", LIBDIR + "safe-download.mjs", "url = validateRemoteUrl(next, { allowedHosts }).toString();", "url = new URL(next).toString();", "redirect hops are not re-validated", { existing: ["safe-download"] }),
  M("safe-download-redirect-limit", "claude scripts", LIBDIR + "safe-download.mjs", "if (hop >= MAX_REDIRECTS) throw", "if (false) throw", "unlimited redirects", { existing: ["safe-download"] }),
  M("safe-download-size-declared", "claude scripts", LIBDIR + "safe-download.mjs", "if (declared > maxBytes) throw", "if (false) throw", "declared content-length cap ignored", { existing: ["safe-download"], added: ["guards"] }),
  M("safe-download-size-stream", "claude scripts", LIBDIR + "safe-download.mjs", "if (seen > maxBytes) return cb(", "if (false) return cb(", "streamed size cap ignored", { existing: ["safe-download"] }),
  M("safe-download-extension", "claude scripts", LIBDIR + "safe-download.mjs", "if (!MEDIA_EXTENSIONS.has(ext)) {", "if (false) {", "downloads may be written with any extension", { existing: ["safe-download"] }),
  M("safe-download-manual-redirect", "claude scripts", LIBDIR + "safe-download.mjs", "redirect: \"manual\"", "redirect: \"follow\"", "redirects followed by fetch itself (unchecked hops)", { existing: ["safe-download"], added: ["guards"] }),
  M("guard-origin-check", "claude scripts", LIBDIR + "request-guard.mjs", "if (!policy.isAllowed(req.url())) return refuse(req.url(), \"origin\");", "", "off-origin requests are not blocked", { existing: ["guard"] }),
  M("guard-allowed-origin", "claude scripts", LIBDIR + "request-guard.mjs", "return allowed.has(u.origin);", "return true;", "policy allows every http(s) origin", { existing: ["guard"] }),
  M("guard-redirect-check", "claude scripts", LIBDIR + "request-guard.mjs", "if (!next || !policy.isAllowed(next)) return refuse(", "if (!next) return refuse(", "redirects to unapproved origins are followed", { existing: ["guard"] }),
  M("guard-service-workers", "claude scripts", LIBDIR + "request-guard.mjs", "serviceWorkers: \"block\"", "serviceWorkers: \"allow\"", "service workers can bypass interception", { existing: ["guard"], added: ["guards"] }),
  M("guard-non-http", "claude scripts", LIBDIR + "request-guard.mjs", "if (u.protocol !== \"http:\" && u.protocol !== \"https:\") return false;", "", "file:, ftp: and other schemes are allowed", { existing: ["guard"], equivalent: "a non-http(s) URL has the opaque origin \"null\", and parseAllowOrigins() can only ever add http(s) origins, so allowed.has(origin) is false anyway: the line is redundant defence in depth" }),
  // ---- Engine: cleanup and reduced motion (both generated copies, the ones the browser tests load)
  M("engine-destroy-listeners", "engine cleanup", ENGINES, "Hub.off(scListeners[i][0], scListeners[i][1]);", ";", "destroy() leaves event listeners attached", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("engine-destroy-raf", "engine cleanup", ENGINES, "Sched.remove(job);\n      job.awake = false;", "job.awake = false;", "destroy() leaves the frame loop running", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("engine-destroy-io", "engine cleanup", ENGINES, "if (io) { io.disconnect(); io = null; }", "", "destroy() leaves the IntersectionObserver connected", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("engine-destroy-blob", "engine cleanup", ENGINES, "URL.revokeObjectURL(V.objectURL);", "", "destroy() leaks blob URLs", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("engine-destroy-instances", "engine cleanup", ENGINES, "if (at !== -1) global.ScrollCraft.instances.splice(at, 1);", "", "destroyed instances stay in ScrollCraft.instances", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("engine-destroy-idempotent", "engine cleanup", ENGINES, "if (scDead) return;\n      scDead = true;", "scDead = true;", "destroy() is no longer idempotent", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("engine-destroy-sc-ready", "engine cleanup", ENGINES, "scopeEl.classList.remove('sc-ready');", "", "destroy() leaves the scoped root marked ready", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("engine-destroy-inflight-fetch", "engine cleanup", ENGINES, "if (scDead) return;   // the Blob is unreferenced from here and is collected", "", "a clip fetch that resolves after destroy() still attaches a blob URL", { existing: ["engine-browser"], added: ["cleanup"] }),
  M("clip-gate-always-open", "engine clip gate", ENGINES, "var clipGate = { open: false, waiting: [], timer: 0 };", "var clipGate = { open: true, waiting: [], timer: 0 };", "the hero video is fetched at load again, competing with the poster", { existing: [], added: ["cleanup"] }),
  M("clip-gate-scroll-ignored", "engine clip gate", ENGINES, "window.addEventListener('scroll', openClipGate, { capture: true, passive: true });", "", "a visitor who scrolls still waits for the idle timer", { existing: [], added: ["cleanup"] }),
  M("clip-gate-idle-never", "engine clip gate", ENGINES, "var CLIP_GATE_IDLE_MS = 3000;", "var CLIP_GATE_IDLE_MS = 3600000;", "a visitor who never scrolls never gets the clip", { existing: [], added: ["cleanup"] }),
  M("prune-detached-connected", "engine cleanup", ENGINES, "!api.root.isConnected && api.root !== document.documentElement", "false", "prune() destroys nothing (editor re-renders leak instances)", { existing: [], added: ["cleanup"] }),
  M("prune-detached-too-much", "engine cleanup", ENGINES, "!api.root.isConnected && api.root !== document.documentElement", "true", "prune() destroys live instances too", { existing: [], added: ["cleanup"] }),
  M("engine-reduced-motion", "engine reduced motion", ENGINES, "var reduce = reduceMQ.matches;", "var reduce = false;", "prefers-reduced-motion is ignored", { existing: ["engine-browser"], added: ["cleanup"] }),
  // ---- Phase 5 protections
  M("v3-keys-in-v2", "scene validator", SCENE, "if ( ! $this->v3 ) {\n\t\t\tforeach ( self::V3_ROOT as $k ) {", "if ( false ) {\n\t\t\tforeach ( self::V3_ROOT as $k ) {", "version 3 keys are accepted in version 2 documents"),
  M("v3-alt-required", "scene validator", SCENE, "if ( ! $waiting ) {\n\t\t\t\t\t$this->err( $path . '.alt', 'required',", "if ( true ) {\n\t\t\t\t\t$this->err( $path . '.alt', 'required',\n", "picture without a description is accepted"),
  M("inline-escape-first", "renderer escaping", REND, "$html = esc_html( $text );\n\t\tif ( ! self::$inline", "$html = $text;\n\t\tif ( ! self::$inline", "inline marks: text is no longer escaped before the tags are added"),
  M("inline-opt-in", "renderer escaping", REND, "if ( ! self::$inline || false === strpos( $html, '*' ) ) {", "if ( false === strpos( $html, '*' ) ) {", "inline marks apply even when the scene did not opt in"),
  M("export-strips-picture-ids", "scene exchange", SCENE, "unset( $input['layers'][ $i ]['image'] );", "", "an export or preset keeps picture attachment IDs"),
  M("preview-frame-source", "preview frame", "wordpress/scroll-craft-wp/assets/preview-inner.js", "if ( e.source !== parent ) { return; }", "", "the preview frame obeys messages from any window", { existing: [], added: ["preview-frame"] }),
  M("preview-frame-sandbox", "preview frame", "wordpress/scroll-craft-wp/assets/preview.js", "frame.setAttribute( 'sandbox', 'allow-scripts' );", "frame.setAttribute( 'sandbox', 'allow-scripts allow-same-origin' );", "the preview frame gets same-origin access to the editor", { existing: [], added: ["preview-frame"] }),
  M("motion-pause-stops", "accessibility", "wordpress/scroll-craft-wp/assets/frontend.js", "window.sessionStorage.setItem( MOTION_KEY", "window.sessionStorage.setItem( MOTION_KEYX", "the Pause animations choice is no longer remembered", { existing: [], added: ["layouts"] }),
  // ---- Phase 6: AI add-on durable ledger, authorisation, spending limits, pinned transport
  M("ai-auth-payload-bound", "ai authorisation", AI + "class-authorisation.php", "|| ! hash_equals( (string) $data['hash'], $payload_hash ) ) {", ") {", "a token authorises a different payload", { existing: ["ai-php"], added: [] }),
  M("ai-auth-user-bound", "ai authorisation", AI + "class-authorisation.php", "if ( (int) $data['user'] !== $user_id ||", "if (", "a token authorises another user", { existing: ["ai-php"], added: [] }),
  M("ai-auth-expiry", "ai authorisation", AI + "class-authorisation.php", "|| Clock::now() > (int) $data['exp'] ) {", ") {", "an expired token is accepted", { existing: ["ai-php"], added: [] }),
  M("ai-auth-fail-closed-issue", "ai authorisation", AI + "class-authorisation.php", "if ( ! $ledger->put_once( self::key( $token ), $value, $now + self::TTL + 30 ) ) {\n\t\t\treturn '';\n\t\t}", "$ledger->put_once( self::key( $token ), $value, $now + self::TTL + 30 );", "a token is handed out even though it could not be stored", { existing: ["ai-php"], added: [] }),
  M("ai-auth-ready-check", "ai authorisation", AI + "class-authorisation.php", "if ( ! $ledger->ready() ) {\n\t\t\treturn $fail( 'ledger_unavailable'", "if ( false ) {\n\t\t\treturn $fail( 'ledger_unavailable'", "redeeming does not fail closed when the ledger is unavailable", { existing: ["ai-php"], added: [] }),
  M("ai-limits-null-is-ok", "ai limits", AI + "class-limits.php", "$r   = $ledger->add_below( $key, 1, $t[3], Clock::now() + $t[2] + 60 );\n\t\t\tif ( true !== $r ) {", "$r   = $ledger->add_below( $key, 1, $t[3], Clock::now() + $t[2] + 60 );\n\t\t\tif ( false === $r ) {", "a ledger error counts as 'limit passed' (fails open)", { existing: ["ai-php"], added: [] }),
  M("ai-limits-budget-null-ok", "ai limits", AI + "class-limits.php", "$r = $ledger->add_below( $skey, $micro, $cap, Clock::now() + 60 * DAY_IN_SECONDS );\n\t\t\tif ( true !== $r ) {", "$r = $ledger->add_below( $skey, $micro, $cap, Clock::now() + 60 * DAY_IN_SECONDS );\n\t\t\tif ( false === $r ) {", "a budget ledger error counts as 'budget passed' (fails open)", { existing: ["ai-php"], added: [] }),
  M("ai-limits-rollback", "ai limits", AI + "class-limits.php", "$undo();\n\t\t\t\treturn null === $r\n\t\t\t\t\t? $deny( 'ledger_unavailable', __( 'The add-on\\'s budget", "return null === $r\n\t\t\t\t\t? $deny( 'ledger_unavailable', __( 'The add-on\\'s budget", "a refused budget leaves the rate counters incremented", { existing: ["ai-php"], added: [] }),
  M("ai-limits-audit-required", "ai limits", AI + "class-limits.php", "if ( $audit <= 0 ) {", "if ( false ) {", "a request may be sent without an audit record", { existing: ["ai-php"], added: [] }),
  M("ai-limits-unsent-refund", "ai limits", AI + "class-limits.php", "if ( ! $sent ) {\n\t\t\tif ( $micro > 0 ) {\n\t\t\t\t$ledger->add( $skey, -$micro, 0 );\n\t\t\t}", "if ( ! $sent ) {\n\t\t\tif ( false ) {\n\t\t\t\t$ledger->add( $skey, -$micro, 0 );\n\t\t\t}", "a request that never left the server still costs budget", { existing: ["ai-php"], added: [] }),
  M("ai-limits-actual-settle", "ai limits", AI + "class-limits.php", "$ledger->add( $skey, $actual_micro - $micro, 0 );", "", "provider-reported usage is not applied to the month's total", { existing: ["ai-php"], added: [] }),
  M("ai-service-reserve-before-send", "ai service", AI + "class-service.php", "if ( ! $lim['ok'] || ! isset( $lim['reservation'] ) ) {", "if ( false ) {", "a refused reservation does not stop the request", { existing: ["ai-php"], added: [] }),
  M("ai-service-token-required", "ai service", AI + "class-service.php", "if ( '' === $token ) {\n\t\t\treturn self::fail( 'ledger_unavailable'", "if ( false ) {\n\t\t\treturn self::fail( 'ledger_unavailable'", "a preview without a stored token still reports success", { existing: ["ai-php"], added: [] }),
  M("ai-transport-ip-check", "ai transport", AI + "class-wp-transport.php", "if ( ! (bool) ( $this->ip_ok )( $ip ) ) {", "if ( false ) {", "resolved addresses are not checked before connecting", { existing: ["ai-php"], added: [] }),
  M("ai-transport-pin-applied", "ai transport", AI + "class-wp-transport.php", "if ( ! $applied ) {", "if ( false ) {", "an unpinned request is accepted", { existing: ["ai-php"], added: [] }),
  M("ai-transport-no-redirect", "ai transport", AI + "class-wp-transport.php", "'redirection'         => 0,", "'redirection'         => 5,", "the transport follows redirects by itself", { existing: ["ai-php"], added: [] }),
  M("ai-transport-sslverify", "ai transport", AI + "class-wp-transport.php", "'sslverify'           => true,", "'sslverify'           => false,", "TLS certificates are not verified", { existing: ["ai-php"], added: [] }),
  M("ai-urlguard-private", "ai url guard", AI + "class-url-guard.php", "if ( ! self::public_ip( $ip ) ) {\n\t\t\t\treturn $fail( 'private_ip'", "if ( false ) {\n\t\t\t\treturn $fail( 'private_ip'", "private addresses are accepted by the URL guard", { existing: ["ai-php"], added: [] }),
  M("ai-urlguard-allowlist", "ai url guard", AI + "class-url-guard.php", "if ( ! self::host_allowed( $host, $allowed ) ) {", "if ( false ) {", "the host allow-list is not enforced", { existing: ["ai-php"], added: [] }),
];
