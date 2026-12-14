<?php
/**
 * Own-process test: the SCROLL_CRAFT_AI_DISABLED constant (the kill switch).
 */

define( 'SCROLL_CRAFT_AI_DISABLED', true );
require dirname( __DIR__ ) . '/bootstrap.php';

sc_settings( array( 'provider' => 'mock' ) );
sc_login( 1, sc_admin_caps() );
ok( true === ScrollCraftAI\Settings::kill_switch() && false === ScrollCraftAI\Settings::enabled(), 'the constant switches everything off even though the option says on' );
$GLOBALS['sc_hooks'] = array();
ScrollCraftAI\Plugin::boot();
$hooks = array_keys( $GLOBALS['sc_hooks'] );
ok( array( 'admin_notices' ) === $hooks, 'only a notice is registered', json_encode( $hooks ) );
ob_start();
do_action( 'admin_notices' );
$notice = (string) ob_get_clean();
ok( str_contains( $notice, 'SCROLL_CRAFT_AI_DISABLED' ), 'the notice names the constant' );
$svc = new ScrollCraftAI\Service( new Memory_Store(), new ScrollCraftAI\Provider_Registry() );
foreach ( array( $svc->list_scenes(), $svc->create_scene( 't', sc_scene() ), $svc->ai_preview( 'create_scene', array( 'brief' => 'x' ) ), $svc->ai_run( 'create_scene', array( 'brief' => 'x' ), str_repeat( 'a', 48 ) ), $svc->validate_scene( sc_scene() ) ) as $r ) {
	ok( false === $r['ok'] && 'ai_disabled' === $r['code'], 'service refuses under the kill switch', json_encode( $r ) );
}
foreach ( array( 'rate', 'perm' ) as $x ) {
	ok( false === ScrollCraftAI\Abilities::permitted( 'use', array() ), 'ability permission denied under the kill switch' );
}
ok( 0 === sc_net_calls(), 'zero outbound calls' );
sc_finish( 'proc killswitch' );
exit( $GLOBALS['sc_fail'] ? 1 : 0 );
