<?php
/**
 * Dependency-free PHP test runner for the plugin's pure logic.
 *
 * Runs WITHOUT WordPress, using the minimal stubs in stubs.php. That makes
 * these SIMULATED tests of the validator and renderer; the real-WordPress
 * integration tests live in tests/wp (Playwright against wp-env).
 *
 * Usage: php tests/php/run.php
 */

declare( strict_types=1 );

require __DIR__ . '/stubs.php';
require dirname( __DIR__, 2 ) . '/includes/class-scene.php';

$GLOBALS['sc_pass'] = 0;
$GLOBALS['sc_fail'] = array();

function ok( bool $cond, string $name, string $detail = '' ): void {
	if ( $cond ) {
		++$GLOBALS['sc_pass'];
		return;
	}
	$GLOBALS['sc_fail'][] = $name . ( '' !== $detail ? ' :: ' . $detail : '' );
}

foreach ( glob( __DIR__ . '/test-*.php' ) as $file ) {
	require $file;
}

$root = dirname( __DIR__, 4 ) . '/packages/scene-schema/fixtures';
if ( ! is_dir( $root ) ) {
	// When run from the packaged plugin there are no fixtures; skip loudly.
	fwrite( STDOUT, "NOTE: shared fixtures not found at $root (skipped)\n" );
} else {
	require __DIR__ . '/fixtures-parity.php';
}

fwrite( STDOUT, sprintf( "php %s: %d passed, %d failed\n", PHP_VERSION, $GLOBALS['sc_pass'], count( $GLOBALS['sc_fail'] ) ) );
foreach ( $GLOBALS['sc_fail'] as $f ) {
	fwrite( STDOUT, "FAIL: $f\n" );
}
exit( $GLOBALS['sc_fail'] ? 1 : 0 );
