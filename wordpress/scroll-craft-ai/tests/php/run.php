<?php
/**
 * Dependency-free PHP test runner for the Scroll Craft AI add-on (SIMULATED: WordPress functions are stubbed).
 * The real-WordPress checks live in tests/wp/seed/test-ai-addon.php at the repository root (run with `wp eval-file`).
 *
 * Usage: php wordpress/scroll-craft-ai/tests/php/run.php
 */

declare( strict_types=1 );

require __DIR__ . '/bootstrap.php';

foreach ( glob( __DIR__ . '/test-*.php' ) as $file ) {
	sc_reset();
	require $file;
}
sc_reset();
sc_finish( 'php ' . PHP_VERSION . ' scroll-craft-ai' );
exit( $GLOBALS['sc_fail'] ? 1 : 0 );
