<?php
/**
 * Removes secrets from anything that might be shown or logged.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Applied to every error message, log line and exception text. It removes the configured key in its raw, URL-encoded,
 * JSON-escaped and base64 forms, and anything that looks like a bearer token or an API key.
 */
final class Redactor {

	public const MASK = '[REDACTED]';

	private const SECRET_KEYS = '/^(authorization|x-api-key|api[_-]?key|apikey|secret|password|passwd|bearer|access[_-]?token|auth[_-]?token)$/i';

	/**
	 * Redact a string or, recursively, the strings and sensitive keys of an array.
	 *
	 * @param mixed $value String, array, or scalar.
	 * @return mixed Same shape, redacted.
	 */
	public static function redact( $value ) {
		if ( is_array( $value ) ) {
			$out = array();
			foreach ( $value as $k => $v ) {
				if ( is_string( $k ) && 1 === preg_match( self::SECRET_KEYS, $k ) ) {
					$out[ $k ] = self::MASK;
					continue;
				}
				$out[ $k ] = self::redact( $v );
			}
			return $out;
		}
		if ( ! is_string( $value ) ) {
			return $value;
		}
		$key = Secrets::api_key();
		if ( strlen( $key ) >= 4 ) {
			$forms = array(
				$key,
				rawurlencode( $key ),
				urlencode( $key ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.urlencode_urlencode -- the legacy form is one of the encodings a key can appear in.
				(string) substr( (string) wp_json_encode( $key ), 1, -1 ),
				base64_encode( $key ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- only used to MASK a key that appears base64-encoded.
			);
			$value = str_replace( array_unique( $forms ), self::MASK, $value );
		}
		$value = preg_replace( '/\b(Bearer|Basic)\s+[A-Za-z0-9._~+\/=\-]{6,}/i', '$1 ' . self::MASK, $value ) ?? '';
		$value = preg_replace( '/\bsk-[A-Za-z0-9_\-]{8,}/', self::MASK, $value ) ?? '';
		$value = preg_replace( '/((?:api[_-]?key|x-api-key|authorization|secret|access[_-]?token)["\']?\s*[:=]\s*["\']?)[^\s"\',}&]{6,}/i', '$1' . self::MASK, $value ) ?? '';
		return $value;
	}
}
