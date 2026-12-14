<?php
/**
 * "Start here" screen: the self-check data and the demo-page preset list (SIMULATED: no WordPress).
 */

use ScrollCraftWP\Presets;
use ScrollCraftWP\Scene;
use ScrollCraftWP\Welcome;

require_once dirname( __DIR__, 2 ) . '/includes/class-scene-exchange.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-presets.php';

if ( ! defined( 'SCROLL_CRAFT_WP_DIR' ) ) {
	define( 'SCROLL_CRAFT_WP_DIR', dirname( __DIR__, 2 ) . '/' );
}
if ( ! function_exists( 'get_option' ) ) {
	function get_option( $k, $d = false ) { // phpcs:ignore
		return $d;
	}
}
if ( ! function_exists( 'sc_start_class_exists_guard' ) ) {
	function sc_start_class_exists_guard() {} // phpcs:ignore
}
require_once dirname( __DIR__, 2 ) . '/includes/class-welcome.php';

$GLOBALS['wp_version'] = '6.8';
$rows = Welcome::checks( array( 'autoptimize/autoptimize.php', 'hello-dolly/hello.php' ) );
ok( count( $rows ) >= 6, 'the self-check returns its rows' );
$bad = array_filter( $rows, static fn( $r ) => ! in_array( $r['status'], array( 'ok', 'info', 'warn' ), true ) || '' === trim( $r['label'] ) || strlen( $r['detail'] ) < 20 );
ok( array() === $bad, 'every row has a label, a plain-language explanation and a known status' );
$opt = array_values( array_filter( $rows, static fn( $r ) => 'Caching or optimisation plugin' === $r['label'] ) );
ok( 1 === count( $opt ) && 'info' === $opt[0]['status'] && str_contains( $opt[0]['detail'], 'Autoptimize' ) && ! str_contains( $opt[0]['detail'], 'Hello' ), 'an optimiser plugin is named when active, and nothing else is' );
$none = array_values( array_filter( Welcome::checks( array() ), static fn( $r ) => 'Caching or optimisation plugin' === $r['label'] ) );
ok( 'ok' === ( $none[0]['status'] ?? '' ), 'no optimiser: the row is OK' );
$all = json_encode( $rows );
ok( ! preg_match( '/https?:\/\//', $all ), 'the self-check contains no links to outside services' );

foreach ( Welcome::DEMO_PRESETS as $id ) {
	$p = Presets::builtin_by_id( $id );
	ok( null !== $p, 'demo preset exists: ' . $id );
	if ( null === $p ) {
		continue;
	}
	$r = Scene::validate( $p['scene'] );
	ok( $r['ok'], 'demo preset is a valid scene: ' . $id, json_encode( $r['errors'] ) );
	ok( empty( $p['needs'] ), 'demo preset needs no media of your own: ' . $id );
}
ok( count( Welcome::DEMO_PRESETS ) === count( array_unique( Welcome::DEMO_PRESETS ) ), 'demo presets are distinct' );
