<?php
/**
 * A tiny logger that cannot leak: everything is redacted first, and nothing is logged unless debugging is on.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Log lines carry event codes and counts only: never prompts, scene text, keys or response bodies.
 */
final class Logger {

	/**
	 * Optional sink (tests). Receives the redacted line.
	 *
	 * @var callable|null
	 */
	public static $sink = null;

	/**
	 * Record an event.
	 *
	 * @param string              $event   Short event code.
	 * @param array<string,mixed> $context Scalar details (redacted).
	 */
	public static function log( string $event, array $context = array() ): void {
		$line = '[scroll-craft-ai] ' . $event . ' ' . (string) wp_json_encode( Redactor::redact( $context ) );
		$line = (string) Redactor::redact( $line );
		if ( is_callable( self::$sink ) ) {
			( self::$sink )( $line );
			return;
		}
		if ( defined( 'WP_DEBUG_LOG' ) && WP_DEBUG_LOG ) {
			error_log( $line ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- debug log only, redacted above.
		}
	}
}
