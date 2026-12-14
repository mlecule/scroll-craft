<?php
/**
 * Real-WordPress security tests for the library REST API, import/export and presets (Scroll Craft 0.3.0).
 *
 *   wp eval-file tests/wp/seed/test-library-security.php
 *
 * Runs in-process (rest_do_request) as synthetic users it creates itself (names prefixed "sc_sec_") and deletes at the end,
 * with all posts it makes tagged and removed. Safe for the shared WordPress Plugin Lab: it touches nothing else. Prints
 * one line "SECURITY:{json}" and exits 1 if any check failed. Checks are never skipped silently.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}

$results = array();
$check   = static function ( string $name, bool $pass, string $detail = '' ) use ( &$results ): void {
	$results[] = array( 'name' => $name, 'pass' => $pass, 'detail' => $detail );
};
$call    = static function ( string $method, string $route, $body = null ): WP_REST_Response {
	$req = new WP_REST_Request( $method, '/scroll-craft/v1' . $route );
	if ( null !== $body ) {
		$req->set_header( 'content-type', 'application/json' );
		$req->set_body( wp_json_encode( $body ) );
	}
	return rest_do_request( $req );
};
$count   = static function (): int {
	global $wpdb;
	return (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type IN ('scroll_craft_scene','scroll_craft_preset') AND post_status <> 'trash'" ); // phpcs:ignore
};

$users = array();
foreach ( array( 'subscriber', 'contributor', 'author', 'editor' ) as $role ) {
	$login          = 'sc_sec_' . $role;
	$old            = get_user_by( 'login', $login );
	if ( $old ) {
		wp_delete_user( $old->ID );
	}
	$users[ $role ] = wp_insert_user( array( 'user_login' => $login, 'user_pass' => wp_generate_password( 24 ), 'user_email' => $login . '@example.invalid', 'role' => $role ) );
}
$admin = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) )[0];

$scene = array(
	'version' => 2,
	'title'   => 'Secure me',
	'layers'  => array( array( 'type' => 'heading', 'text' => 'Hello' ) ),
);
$routes = array(
	array( 'GET', '/presets', null ),
	array( 'GET', '/scenes', null ),
	array( 'POST', '/scenes/validate', array( 'scene' => $scene ) ),
	array( 'POST', '/scenes/save', array( 'scene' => $scene, 'title' => 't' ) ),
	array( 'POST', '/scenes/export', array( 'scene' => $scene ) ),
	array( 'POST', '/scenes/export-html', array( 'scene' => $scene ) ),
	array( 'POST', '/scenes/import', array( 'json' => '{}' ) ),
	array( 'POST', '/presets', array( 'name' => 'x', 'scene' => $scene ) ),
	array( 'POST', '/elementor/scene', array( 'settings' => array() ) ),
	array( 'POST', '/elementor/settings', array( 'preset_id' => 'hero-banner' ) ),
);

// 1. Nobody without edit_posts gets in: anonymous and subscriber are refused on every route, and nothing is written.
foreach ( array( 0 => 'anonymous', $users['subscriber'] => 'subscriber' ) as $uid => $label ) {
	wp_set_current_user( $uid );
	$before = $count();
	$bad    = array();
	foreach ( $routes as $r ) {
		$s = $call( $r[0], $r[1], $r[2] )->get_status();
		if ( 401 !== $s && 403 !== $s ) {
			$bad[] = $r[0] . ' ' . $r[1] . '=' . $s;
		}
	}
	$check( "$label is refused on every library route", ! $bad, implode( ', ', $bad ) );
	$check( "$label request wrote nothing", $count() === $before );
}

// 2. A scene owned by someone else is not readable or exportable through the API without edit rights.
wp_set_current_user( $admin );
$private = Scroll_Craft_Test_Helper::scene_post( $scene );
wp_set_current_user( $users['contributor'] );
$r = $call( 'POST', '/scenes/get', array( 'scene_id' => $private ) );
$check( "a contributor cannot read someone else's scene by id", 404 === $r->get_status() && empty( $r->get_data()['scene'] ), (string) $r->get_status() );
$r = $call( 'POST', '/scenes/export', array( 'scene_id' => $private ) );
$check( "a contributor cannot export someone else's scene by id", 200 !== $r->get_status() );
$r = $call( 'GET', '/scenes' );
$ids = wp_list_pluck( $r->get_data()['scenes'] ?? array(), 'id' );
$check( "a contributor's scene list does not include scenes they cannot edit", ! in_array( $private, $ids, true ) );

// 3. User presets: another user cannot rename, delete or overwrite a preset they cannot edit; the owner can.
wp_set_current_user( $users['author'] );
$p = $call( 'POST', '/presets', array( 'name' => 'Author preset', 'scene' => $scene ) );
$tid_made = (string) ( $p->get_data()['preset']['id'] ?? '' );
$pid      = Scroll_Craft_Test_Helper::post_id( $tid_made );
$check( 'an author can save a preset', 201 === $p->get_status() || 200 === $p->get_status(), (string) $p->get_status() );
wp_set_current_user( $users['contributor'] );
$presets = $call( 'GET', '/presets' )->get_data();
$mine    = array_values( array_filter( $presets['user'] ?? array(), static fn( $x ) => 'Author preset' === ( $x['name'] ?? '' ) ) );
$tid     = $tid_made;
$r       = $call( 'POST', '/presets/' . $tid, array( 'name' => 'Hijacked' ) );
$check( "a contributor cannot rename an author's preset", 200 !== $r->get_status() && 'Author preset' === get_the_title( $pid ), (string) $r->get_status() );
$r = $call( 'DELETE', '/presets/' . $tid );
$check( "a contributor cannot delete an author's preset", 200 !== $r->get_status() && false !== get_post_status( $pid ) && 'trash' !== get_post_status( $pid ), (string) $r->get_status() . ' ' . var_export( get_post_status( $pid ), true ) );
wp_set_current_user( $users['author'] );
$r = $call( 'POST', '/presets/' . $tid, array( 'name' => 'Renamed by owner' ) );
$check( 'the owner can rename their own preset', 200 === $r->get_status() && 'Renamed by owner' === get_the_title( $pid ), (string) $r->get_status() );
$r = $call( 'DELETE', '/presets/' . $tid );
$check( 'the owner can delete their own preset', 200 === $r->get_status() && ( ! get_post( $pid ) || 'trash' === get_post_status( $pid ) ), (string) $r->get_status() );
$r = $call( 'DELETE', '/presets/hero-banner' );
$check( 'a built-in preset cannot be deleted', 200 !== $r->get_status() );
$r = $call( 'POST', '/presets/hero-banner', array( 'name' => 'x' ) );
$check( 'a built-in preset cannot be renamed', 200 !== $r->get_status() );

// 3b. Resource limits (finding L1 of the 0.4.0 review): one account cannot fill the shared library and lock others out.
$existing = (int) wp_count_posts( 'scroll_craft_preset' )->publish;
wp_set_current_user( $users['contributor'] );
$codes = array();
for ( $i = 0; $i < \ScrollCraftWP\Presets::MAX_PER_USER + 3; $i++ ) {
	$rr      = $call( 'POST', '/presets', array( 'name' => 'sc_sec limit ' . $i, 'scene' => $scene ) );
	$codes[] = 201 === $rr->get_status() ? 'ok' : ( $rr->get_data()['code'] ?? $rr->get_status() );
}
$okn = count( array_filter( $codes, static fn( $c ) => 'ok' === $c ) );
$check( 'a contributor is limited to ' . \ScrollCraftWP\Presets::MAX_PER_USER . ' presets of their own', $okn === min( \ScrollCraftWP\Presets::MAX_PER_USER, \ScrollCraftWP\Presets::MAX_SITE - $existing ), json_encode( array( $okn, array_count_values( array_map( 'strval', $codes ) ) ) ) );
wp_set_current_user( $users['editor'] );
$rr = $call( 'POST', '/presets', array( 'name' => 'sc_sec editor still can', 'scene' => $scene ) );
$check( 'an editor can still save a preset after the contributor hit their limit', 201 === $rr->get_status(), (string) $rr->get_status() );
foreach ( get_posts( array( 'post_type' => 'scroll_craft_preset', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 's' => 'sc_sec ' ) ) as $pid ) {
	wp_delete_post( (int) $pid, true );
}

// 4. Hostile or broken imports: every one is refused with a clear error and creates nothing (a failed import keeps scenes as they were).
wp_set_current_user( $users['editor'] );
$good = $call( 'POST', '/scenes/export', array( 'scene' => $scene, 'name' => 'Roundtrip' ) )->get_data();
$env  = json_decode( $good['json'], true );
$mut  = static function ( callable $f ) use ( $env ): string {
	$e = $env;
	$f( $e );
	return wp_json_encode( $e );
};
$cases = array(
	'empty body'                    => '',
	'not JSON'                      => 'this is not json',
	'a JSON list'                   => '[1,2,3]',
	'wrong format name'             => $mut( static function ( &$e ) { $e['format'] = 'something-else'; } ),
	'future exchange version'       => $mut( static function ( &$e ) { $e['exchange_version'] = 99; } ),
	'script in layer text'          => $mut( static function ( &$e ) { $e['scene']['layers'][0]['text'] = '<script>alert(1)</script>'; } ),
	'unknown key in scene'          => $mut( static function ( &$e ) { $e['scene']['evil'] = 'x'; } ),
	'javascript: link'              => $mut( static function ( &$e ) { $e['scene']['layers'][] = array( 'type' => 'button', 'text' => 'Go', 'href' => 'javascript:alert(1)' ); } ),
	'attachment id in scene'        => $mut( static function ( &$e ) { $e['scene']['background'] = array( 'type' => 'image', 'image' => 5 ); } ),
	'external media url in media'   => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.png', 'mime' => 'image/png', 'url' => 'http://evil.example/a.png' ) ); } ),
	'html mime on a png name'       => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.png', 'mime' => 'text/html' ) ); } ),
	'svg mime on a png name'        => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.png', 'mime' => 'image/svg+xml' ) ); } ),
	'double extension'              => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'shell.php.png', 'mime' => 'image/png' ) ); } ),
	'kind and role disagree'        => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.video', 'kind' => 'image', 'filename' => 'a.mp4', 'mime' => 'video/mp4' ) ); } ),
	'svg mime'                      => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.svg', 'mime' => 'image/svg+xml' ) ); } ),
	'path in filename'              => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => '../../wp-config.php', 'mime' => 'image/png' ) ); } ),
	'php filename'                  => $mut( static function ( &$e ) { $e['media'] = array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'shell.php', 'mime' => 'image/png' ) ); } ),
	'over the size limit'           => str_repeat( ' ', 200000 ) . wp_json_encode( $env ),
	'deeply nested'                 => str_repeat( '[', 5000 ) . str_repeat( ']', 5000 ),
);
foreach ( $cases as $label => $json ) {
	$before = $count();
	$r      = $call( 'POST', '/scenes/import', array( 'json' => $json ) );
	$d      = $r->get_data();
	$check( "import refused: $label", 400 === $r->get_status() && false === ( $d['ok'] ?? null ) && ! empty( $d['errors'][0]['message'] ), (string) $r->get_status() );
	$check( "import refused without writing anything: $label", $count() === $before );
}
$r = $call( 'POST', '/scenes/import', array( 'json' => 123 ) );
$check( 'a non-string json value is refused', 400 === $r->get_status() );

// 5. A good import always creates exactly one new DRAFT, never publishes, never overwrites an existing scene.
$before_scene = get_post( $private )->post_content;
$before       = $count();
$r            = $call( 'POST', '/scenes/import', array( 'json' => $good['json'] ) );
$new          = (int) ( $r->get_data()['id'] ?? 0 );
$check( 'a valid import creates one new scene', 201 === $r->get_status() && $count() === $before + 1 && $new > 0 && $new !== $private, (string) $r->get_status() );
$check( 'an imported scene is a draft', 'draft' === get_post_status( $new ) );
$check( 'an import never touches existing scenes', get_post( $private )->post_content === $before_scene );
$too_many = array();
for ( $i = 0; $i < 500; $i++ ) {
	$too_many[ 'junk.' . $i ] = $i;
}
$before   = $count();
$r        = $call( 'POST', '/scenes/import', array( 'json' => $good['json'], 'media_map' => $too_many ) );
$check( 'an oversized media_map is refused before it is walked, and writes nothing', 400 === $r->get_status() && $count() === $before, (string) $r->get_status() );
$bad_map = $call( 'POST', '/scenes/import', array( 'json' => $good['json'], 'media_map' => array( 'background.image' => 999999 ) ) );
$check( 'a media_map pointing to a non-existent attachment does not make the import unsafe', in_array( $bad_map->get_status(), array( 201, 400 ), true ) );

// 6. Exports contain no private data: no attachment IDs, URLs, e-mail addresses, file paths, user names or site address.
$with_media = $scene;
$with_media['background'] = array( 'type' => 'image', 'image' => 1 );
$ex  = $call( 'POST', '/scenes/export', array( 'scene' => $with_media, 'name' => 'Leak check' ) );
$js  = (string) ( $ex->get_data()['json'] ?? '' );
$check( 'export of a scene with a background still succeeds', 200 === $ex->get_status(), (string) $ex->get_status() );
$leaks = array();
foreach ( array( home_url(), site_url(), ABSPATH, 'wp-content', '@example.invalid', 'sc_sec_', '"image":1', '"id":1' ) as $needle ) {
	if ( '' !== $needle && false !== strpos( $js, $needle ) ) {
		$leaks[] = $needle;
	}
}
$check( 'an exported file leaks no site address, path, user name or attachment id', ! $leaks, implode( ' | ', $leaks ) );
$html = $call( 'POST', '/scenes/export-html', array( 'scene' => $scene, 'name' => 'x' ) );
$hh   = (string) ( $html->get_data()['html'] ?? '' );
$check( 'standalone HTML export contains no site address or path', 200 === $html->get_status() && false === strpos( $hh, home_url() ) && false === strpos( $hh, ABSPATH ) );
$check( 'standalone HTML export has no inline event handlers or javascript: urls', 1 !== preg_match( '/\son\w+\s*=|javascript:/i', preg_replace( '#<script\b[^>]*>.*?</script>#is', '', $hh ) ) );

// 7. Validation endpoint never executes or stores anything and reports errors in a stable shape.
$before = $count();
$r      = $call( 'POST', '/scenes/validate', array( 'scene' => array( 'version' => 2, 'layers' => 'nope' ) ) );
$check( 'validate reports errors with a path, code and message and stores nothing', 200 === $r->get_status() && false === $r->get_data()['ok'] && isset( $r->get_data()['errors'][0]['path'], $r->get_data()['errors'][0]['code'], $r->get_data()['errors'][0]['message'] ) && $count() === $before );

// Clean up everything this test created.
wp_set_current_user( $admin );
global $wpdb;
$ids = $wpdb->get_col( "SELECT ID FROM {$wpdb->posts} WHERE post_type IN ('scroll_craft_scene','scroll_craft_preset') AND post_author IN (" . implode( ',', array_map( 'intval', $users ) ) . ')' ); // phpcs:ignore
foreach ( $ids as $i ) {
	wp_delete_post( (int) $i, true );
}
wp_delete_post( $private, true );
require_once ABSPATH . 'wp-admin/includes/user.php';
foreach ( $users as $u ) {
	wp_delete_user( $u );
}

$failed = array_values( array_filter( $results, static fn( $r ) => ! $r['pass'] ) );
echo 'SECURITY:' . wp_json_encode( array( 'passed' => count( $results ) - count( $failed ), 'failed' => count( $failed ), 'failures' => $failed, 'count' => count( $results ) ) ) . "\n";
exit( $failed ? 1 : 0 );

/**
 * Small helper kept in this file so the test needs nothing else.
 */
final class Scroll_Craft_Test_Helper { // phpcs:ignore
	/**
	 * The WordPress post ID behind a user preset id such as user-12.
	 *
	 * @param string $preset_id Preset id.
	 */
	public static function post_id( string $preset_id ): int {
		return 1 === preg_match( '/^user-([1-9][0-9]*)$/D', $preset_id, $m ) ? (int) $m[1] : 0;
	}

	/**
	 * Creates a private scene post owned by the current user.
	 *
	 * @param array<string,mixed> $scene Scene.
	 */
	public static function scene_post( array $scene ): int {
		$markup = '<!-- wp:scroll-craft/section ' . wp_json_encode( array( 'scene' => $scene ) ) . ' /-->';
		return (int) wp_insert_post( array( 'post_type' => 'scroll_craft_scene', 'post_status' => 'private', 'post_title' => 'sc_sec private', 'post_content' => $markup ) );
	}
}
