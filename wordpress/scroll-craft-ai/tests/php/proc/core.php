<?php
/**
 * Own-process test: the core plugin is ABSENT (argv[1] = absent) or TOO OLD (argv[1] = old).
 * The add-on must do nothing but show an admin notice.
 */

$mode       = $argv[1] ?? 'absent';
$sc_no_core = 'absent' === $mode;
if ( 'old' === $mode ) {
	$sc_core_version = '0.2.0';
}
require dirname( __DIR__ ) . '/bootstrap.php';

// The settings say "on" and the person is an administrator: it still must not wake up.
sc_settings();
putenv( 'SCROLL_CRAFT_AI_API_KEY=sk-test-canary-0123456789' );
sc_login( 1, sc_admin_caps() );
$GLOBALS['sc_hooks'] = array();
require dirname( __DIR__, 3 ) . '/scroll-craft-ai.php';
$GLOBALS['sc_i18n_calls'] = 0;
do_action( 'plugins_loaded' );
ok( 0 === $GLOBALS['sc_i18n_calls'], $mode . ': nothing is translated during plugins_loaded (translations load at init; earlier use triggers a WordPress notice)', (string) $GLOBALS['sc_i18n_calls'] );

$want = 'absent' === $mode ? 'core_missing' : 'core_too_old';
ok( $want === ScrollCraftAI\Core_Check::status()['code'], $mode . ': detected as ' . $want );
$hooks = array_keys( $GLOBALS['sc_hooks'] );
sort( $hooks );
ok( array( 'admin_notices', 'plugins_loaded' ) === $hooks, $mode . ': only an admin notice is registered', json_encode( $hooks ) );
ok( ! isset( $GLOBALS['sc_hooks']['admin_menu'] ) && ! isset( $GLOBALS['sc_hooks']['rest_api_init'] ) && ! isset( $GLOBALS['sc_hooks']['wp_abilities_api_init'] ), $mode . ': no menu, no REST, no abilities' );
ob_start();
do_action( 'admin_notices' );
$notice = (string) ob_get_clean();
ok( str_contains( $notice, 'notice-error' ) && str_contains( $notice, 'Scroll Craft' ) && str_contains( $notice, 'does nothing' ), $mode . ': the notice explains the problem', $notice );
sc_login( 2, array( 'edit_posts' => true ) );
ob_start();
do_action( 'admin_notices' );
ok( '' === (string) ob_get_clean(), $mode . ': the notice is shown only to people who manage plugins' );

sc_login( 1, sc_admin_caps() );
$svc = new ScrollCraftAI\Service( new Memory_Store(), new ScrollCraftAI\Provider_Registry() );
foreach ( array(
	'list'    => $svc->list_scenes(),
	'create'  => $svc->create_scene( 't', sc_scene() ),
	'preview' => $svc->ai_preview( 'create_scene', array( 'brief' => 'x' ) ),
	'run'     => $svc->ai_run( 'create_scene', array( 'brief' => 'x' ), str_repeat( 'a', 48 ) ),
) as $name => $r ) {
	ok( false === $r['ok'] && $want === $r['code'], $mode . ': service ' . $name . ' fails closed with ' . $want, json_encode( $r ) );
}
ok( 0 === sc_net_calls(), $mode . ': zero outbound calls' );
ok( array() === $GLOBALS['sc_routes'] && array() === $GLOBALS['sc_abilities'], $mode . ': nothing registered' );

sc_finish( 'proc core ' . $mode );
exit( $GLOBALS['sc_fail'] ? 1 : 0 );
