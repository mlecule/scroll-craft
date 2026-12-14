<?php
/**
 * Shared test bootstrap: stubs, the CORE plugin's real pure classes (scene validator, exchange, presets), the add-on, helpers.
 * Set $sc_no_core = true before requiring to simulate "core plugin not installed" (used by the subprocess tests).
 */

declare( strict_types=1 );

require __DIR__ . '/stubs.php';

$sc_core_dir = dirname( __DIR__, 3 ) . '/scroll-craft-wp/includes/';
if ( empty( $sc_no_core ) ) {
	define( 'SCROLL_CRAFT_WP_VERSION', $sc_core_version ?? '0.3.0' );
	require_once $sc_core_dir . 'class-scene.php';
	require_once $sc_core_dir . 'class-scene-exchange.php';
	require_once $sc_core_dir . 'class-presets.php';
	require_once $sc_core_dir . 'class-library.php';
	require_once $sc_core_dir . 'class-scenes.php';
}
require_once dirname( __DIR__, 2 ) . '/includes/load.php';
require_once __DIR__ . '/fakes.php';
ScrollCraftAI\Ledger::use( new Memory_Ledger() );

$GLOBALS['sc_pass'] = 0;
$GLOBALS['sc_fail'] = array();

function ok( bool $cond, string $name, string $detail = '' ): void {
	if ( $cond ) {
		++$GLOBALS['sc_pass'];
		return;
	}
	$GLOBALS['sc_fail'][] = $name . ( '' !== $detail ? ' :: ' . $detail : '' );
}

/** Reset every piece of global state between cases. */
function sc_reset(): void {
	$GLOBALS['sc_options']    = array();
	$GLOBALS['sc_transients'] = array();
	$GLOBALS['sc_hooks']      = array();
	$GLOBALS['sc_filters']    = array();
	$GLOBALS['sc_net']        = array();
	$GLOBALS['sc_routes']     = array();
	$GLOBALS['sc_abilities']  = array();
	$GLOBALS['sc_categories'] = array();
	$GLOBALS['sc_menu']       = array();
	$GLOBALS['sc_roles']      = array();
	$GLOBALS['sc_user']       = array(
		'id'   => 0,
		'caps' => array(),
	);
	ScrollCraftAI\Clock::$offset = 0;
	ScrollCraftAI\Ledger::use( new Memory_Ledger() );
	ScrollCraftAI\Logger::$sink  = null;
	putenv( 'SCROLL_CRAFT_AI_API_KEY' );
	putenv( 'SCROLL_CRAFT_AI_DISABLED' );
	Scripted_Provider::$answer = array();
}

/** Sign in as a user with the given capabilities. */
function sc_login( int $id, array $caps ): void {
	$GLOBALS['sc_user'] = array(
		'id'   => $id,
		'caps' => $caps,
	);
}

/** Capabilities of an administrator who may edit the given scene IDs. */
function sc_admin_caps( array $scene_ids = array() ): array {
	$caps = array(
		'scroll_craft_ai_use'    => true,
		'scroll_craft_ai_manage' => true,
		'edit_posts'             => true,
		'activate_plugins'       => true,
	);
	foreach ( $scene_ids as $id ) {
		$caps[ 'edit_post:' . $id ] = true;
	}
	return $caps;
}

/** Store settings (enabled by default). */
function sc_settings( array $over = array() ): void {
	$high = array(
		'enabled'    => true,
		'user_hour'  => 200,
		'user_day'   => 1000,
		'site_hour'  => 1000,
		'site_day'   => 5000,
		'write_hour' => 1000,
	);
	update_option( ScrollCraftAI\Settings::OPTION, array_merge( $high, $over ) );
}

/** A service wired to an in-memory store and a fake transport. */
function sc_service( ?Memory_Store $store = null, ?Fake_Transport $transport = null, ?callable $resolver = null ): ScrollCraftAI\Service {
	$store = $store ?? new Memory_Store();
	return new ScrollCraftAI\Service( $store, new ScrollCraftAI\Provider_Registry( $transport ?? new Fake_Transport(), $resolver ?? static fn( $h ) => array( '93.184.216.34' ) ) );
}

/** A small valid scene (compact input form). */
function sc_scene( array $over = array() ): array {
	return array_merge(
		array(
			'version' => 2,
			'span'    => 3,
			'align'   => 'left',
			'layers'  => array(
				array(
					'type'   => 'heading',
					'text'   => 'Hello world',
					'effect' => 'rise',
				),
				array(
					'type' => 'text',
					'text' => 'Some body text.',
				),
			),
		),
		$over
	);
}

/** Number of recorded network calls. */
function sc_net_calls(): int {
	return count( $GLOBALS['sc_net'] );
}

/** Run the whole preview + send flow; returns the send result. */
function sc_flow( ScrollCraftAI\Service $svc, string $op, array $params ): array {
	$pv = $svc->ai_preview( $op, $params );
	if ( empty( $pv['ok'] ) ) {
		return $pv;
	}
	return $svc->ai_run( $op, $params, $pv['authorisation_token'] );
}

/** Search any value (arrays, objects) for a needle in its JSON form. */
function sc_contains( $value, string $needle ): bool {
	return str_contains( (string) json_encode( $value, JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR ), $needle )
		|| str_contains( print_r( $value, true ), $needle ); // phpcs:ignore
}

function sc_finish( string $label ): void {
	fwrite( STDOUT, sprintf( "%s: %d passed, %d failed\n", $label, $GLOBALS['sc_pass'], count( $GLOBALS['sc_fail'] ) ) );
	foreach ( $GLOBALS['sc_fail'] as $f ) {
		fwrite( STDOUT, "FAIL: $f\n" );
	}
}
