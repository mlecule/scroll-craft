<?php
/**
 * Evaluates the plugin's own requirements check against an impossible PHP version, to prove it reports the problem.
 * Disposable wp-env only. Prints PROBE:<message>.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
$src = file_get_contents( WP_CONTENT_DIR . '/plugins/scroll-craft-wp/scroll-craft-wp.php' );
if ( ! preg_match( '/function scroll_craft_wp_requirements_error\(\) \{.*?\r?\n\}\r?\n/s', $src, $m ) ) {
	echo "PROBE:no-function\n";
	exit( 0 );
}
// The real function reads two constants; give it impossible requirements and a probe name.
define( 'SCROLL_CRAFT_WP_MIN_PHP_PROBE', '99.0' );
$code = str_replace( array( 'scroll_craft_wp_requirements_error', 'SCROLL_CRAFT_WP_MIN_PHP', 'SCROLL_CRAFT_WP_MIN_WP' ), array( 'sc_probe_requirements', 'SCROLL_CRAFT_WP_MIN_PHP_PROBE', 'SCROLL_CRAFT_WP_MIN_WP_PROBE' ), $m[0] );
define( 'SCROLL_CRAFT_WP_MIN_WP_PROBE', '99.1' );
eval( $code ); // phpcs:ignore Squiz.PHP.Eval.Discouraged -- test-only, extracts the plugin's own function.
echo 'PROBE:' . sc_probe_requirements() . "\n";
