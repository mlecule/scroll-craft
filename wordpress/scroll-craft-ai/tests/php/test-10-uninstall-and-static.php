<?php
/**
 * Uninstall removes only the add-on's own data; static scans of the source for forbidden behaviour.
 */

use ScrollCraftAI\Settings;

// ---- uninstall -------------------------------------------------------------------------------------------------------
class Fake_Wpdb {
	public string $options = 'wp_options';
	public string $prefix  = 'wp_';
	public array $queries  = array();
	public function esc_like( $s ) {
		return addcslashes( $s, '_%\\' );
	}
	public function prepare( $q, ...$a ) {
		return vsprintf( str_replace( '%s', "'%s'", $q ), $a );
	}
	public function query( $q ) {
		$this->queries[] = $q;
		return 1;
	}
}
$GLOBALS['wpdb']  = new Fake_Wpdb();
$GLOBALS['sc_roles'] = array(
	'administrator' => new Fake_Role(),
	'editor'        => new Fake_Role(),
);
foreach ( $GLOBALS['sc_roles'] as $role ) {
	$role->add_cap( 'scroll_craft_ai_use' );
	$role->add_cap( 'scroll_craft_ai_manage' );
	$role->add_cap( 'edit_posts' );
}
update_option( Settings::OPTION, array( 'enabled' => true ) );
update_option( 'scroll_craft_wp_version', '0.3.0' );
update_option( 'blogname', 'My site' );
$store = new Memory_Store();
$store->add( 'A scene that must survive', sc_scene() );
define( 'WP_UNINSTALL_PLUGIN', 'scroll-craft-ai/scroll-craft-ai.php' );
require dirname( __DIR__, 2 ) . '/uninstall.php';
ok( false === get_option( Settings::OPTION ), 'uninstall deletes the add-on option' );
ok( '0.3.0' === get_option( 'scroll_craft_wp_version' ) && 'My site' === get_option( 'blogname' ), 'uninstall leaves the core plugin\'s and every other option alone' );
ok( 3 === count( $GLOBALS['wpdb']->queries ) && str_contains( str_replace( '\\', '', $GLOBALS['wpdb']->queries[0] ), '_transient_scroll_craft_ai_' ) && str_contains( str_replace( '\\', '', $GLOBALS['wpdb']->queries[0] ), '_transient_timeout_scroll_craft_ai_' ) && str_starts_with( $GLOBALS['wpdb']->queries[0], 'DELETE FROM wp_options' ), 'uninstall deletes only this add-on\'s transients, from the options table', $GLOBALS['wpdb']->queries[0] ?? '' );
ok( ! isset( $GLOBALS['sc_roles']['administrator']->caps['scroll_craft_ai_use'] ) && ! isset( $GLOBALS['sc_roles']['editor']->caps['scroll_craft_ai_manage'] ) && isset( $GLOBALS['sc_roles']['editor']->caps['edit_posts'] ), 'uninstall removes the two capabilities and nothing else' );
ok( 1 === count( $store->scenes ), 'uninstall never touches scenes' );
$src = (string) file_get_contents( dirname( __DIR__, 2 ) . '/uninstall.php' );
$drops = $GLOBALS['wpdb']->queries;
ok( 2 === count( array_filter( $drops, static fn( $q ) => 1 === preg_match( '/^DROP TABLE IF EXISTS `wp_scroll_craft_ai_(ledger|audit)`$/', $q ) ) ), 'uninstall drops exactly the add-on\'s two own tables', json_encode( $drops ) );
ok( ! preg_match( '/wp_delete_post|wp_trash_post|scroll_craft_scene|scroll_craft_preset|get_posts|TRUNCATE/i', $src ), 'uninstall.php contains no code that deletes posts' );

// ---- static scans ---------------------------------------------------------------------------------------------------------
$root  = dirname( __DIR__, 2 );
$files = array_merge( glob( $root . '/includes/*.php' ), array( $root . '/scroll-craft-ai.php', $root . '/uninstall.php' ) );
ok( count( $files ) > 20, 'source files found for scanning' );
$net    = '/\b(wp_remote_\w+|wp_safe_remote_\w+|curl_\w+|fsockopen|pfsockopen|stream_socket_client|file_get_contents|fopen|download_url|WP_Http|wp_http_\w+|http_request|get_headers|gethostbyname\b)\s*\(/';
$bad    = '/\b(eval|exec|shell_exec|system|passthru|popen|proc_open|unserialize|create_function|assert|extract|call_user_func_array|file_put_contents|include|include_once)\b\s*\(/';
$update = '/(update_check|plugins_api|pre_set_site_transient_update_plugins|site_transient_update_plugins|wp_schedule_event|wp_schedule_single_event|wp_cron)/';
$leaks  = array();
foreach ( $files as $f ) {
	$code = (string) file_get_contents( $f );
	$code = preg_replace( '#/\*.*?\*/#s', '', $code ) ?? '';
	$code = preg_replace( '#^\s*//.*$#m', '', $code ) ?? '';
	$name = basename( $f );
	if ( 1 === preg_match( $net, $code, $m ) && 'class-wp-transport.php' !== $name && 'class-url-guard.php' !== $name ) {
		$leaks[] = $name . ' uses ' . $m[1];
	}
	if ( 'class-url-guard.php' === $name && 1 === preg_match( '/\b(wp_remote_\w+|curl_\w+|fsockopen|file_get_contents)\s*\(/', $code ) ) {
		$leaks[] = $name . ' makes a request';
	}
	if ( 1 === preg_match( $bad, $code, $m ) ) {
		$leaks[] = $name . ' uses ' . $m[1];
	}
	if ( 1 === preg_match( $update, $code, $m ) ) {
		$leaks[] = $name . ' mentions ' . $m[1];
	}
	if ( 1 !== preg_match( '/^<\?php/', $code ) || ( 'uninstall.php' !== $name && 1 !== preg_match( '/defined\( \'ABSPATH\' \) \|\| exit;|if \( ! defined\( \'ABSPATH\' \) \) \{\s*exit;|WP_UNINSTALL_PLUGIN/', $code ) ) ) {
		$leaks[] = $name . ' lacks the ABSPATH guard';
	}
}
ok( array() === $leaks, 'no network call outside Wp_Transport, no dynamic code, no update check or cron, ABSPATH guard everywhere', implode( '; ', $leaks ) );
$transport = preg_replace( '#/\*.*?\*/#s', '', (string) file_get_contents( $root . '/includes/class-wp-transport.php' ) ) ?? '';
ok( 1 === preg_match_all( '/wp_remote_request\s*\(/', $transport ), 'Wp_Transport contains exactly one network call' );
$all = '';
foreach ( $files as $f ) {
	$all .= (string) file_get_contents( $f );
}
ok( ! preg_match( '#https?://(?!www\.gnu\.org|github\.com/mlecule|\.\.\.)[a-z0-9.\-]+\.[a-z]{2,}#i', preg_replace( '#/\*.*?\*/#s', '', $all ) ?? '' ), 'the source contains no hard-coded service URLs' );
ok( ! preg_match( '/update_option\(\s*[^;]*(api_key|secret|token)/i', $all ), 'no option is ever written with a key, secret or token' );
ok( ! preg_match( '/<script|wp_enqueue_script|wp_localize_script|wp_add_inline_script/i', $all ), 'the add-on ships and enqueues no browser JavaScript' );
