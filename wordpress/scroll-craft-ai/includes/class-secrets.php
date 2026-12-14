<?php
/**
 * Provider credentials: read from a PHP constant or an environment variable ONLY.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * The key is never stored in an option, the database, an export, a log, a REST response or browser JavaScript.
 * Only Http_Provider reads the value, at the moment it builds one authorised request.
 */
final class Secrets {

	public const NAME = 'SCROLL_CRAFT_AI_API_KEY';

	/**
	 * The key, or an empty string. Callers must never print, log or store it.
	 */
	public static function api_key(): string {
		if ( defined( self::NAME ) ) {
			$v = constant( self::NAME );
			if ( is_string( $v ) && '' !== trim( $v ) ) {
				return trim( $v );
			}
		}
		$env = getenv( self::NAME );
		return ( is_string( $env ) && '' !== trim( $env ) ) ? trim( $env ) : '';
	}

	/**
	 * Where a key was found (booleans only, never the value).
	 *
	 * @return array{constant:bool,env:bool,found:bool}
	 */
	public static function status(): array {
		$const = false;
		if ( defined( self::NAME ) ) {
			$v     = constant( self::NAME );
			$const = is_string( $v ) && '' !== trim( $v );
		}
		$env = getenv( self::NAME );
		$env = is_string( $env ) && '' !== trim( $env );
		return array(
			'constant' => $const,
			'env'      => $env,
			'found'    => $const || $env,
		);
	}
}
