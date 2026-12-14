<?php
/**
 * Defence-in-depth check for anything a model (or an MCP client) hands us.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Model output is untrusted data. The core validator is closed-world (unknown keys, markup and bad links are rejected);
 * this guard runs BEFORE it and refuses, on any key or string anywhere in the structure: "<", script-ish schemes,
 * event-handler-like text, prototype-pollution keys, control characters, absurd depth or size. It is deliberately
 * stricter than the validator: a false alarm costs a retry, a miss could cost a site.
 */
final class Content_Guard {

	public const MAX_DEPTH = 10;
	public const MAX_NODES = 3000;
	public const MAX_CHARS = 60000;

	private const BAD_KEYS = array( '__proto__', 'constructor', 'prototype', '__construct', '__destruct', '__wakeup' );

	/**
	 * Check a decoded structure. Returns null when acceptable, otherwise a short reason.
	 *
	 * @param mixed $data Decoded JSON.
	 */
	public static function check( $data ): ?string {
		$nodes = 0;
		$chars = 0;
		return self::walk( $data, 0, $nodes, $chars );
	}

	/**
	 * Check raw model text before it is decoded.
	 *
	 * @param string $raw Raw text.
	 */
	public static function check_raw( string $raw ): ?string {
		if ( strlen( $raw ) > self::MAX_CHARS * 2 ) {
			return 'The answer is too large.';
		}
		if ( str_contains( $raw, '<' ) ) {
			return 'The answer contains markup or code ("<").';
		}
		return null;
	}

	/**
	 * Recursive walk.
	 *
	 * @param mixed $v     Value.
	 * @param int   $depth Depth.
	 * @param int   $nodes Node counter.
	 * @param int   $chars Character counter.
	 */
	private static function walk( $v, int $depth, int &$nodes, int &$chars ): ?string {
		if ( $depth > self::MAX_DEPTH ) {
			return 'The answer is nested too deeply.';
		}
		if ( ++$nodes > self::MAX_NODES ) {
			return 'The answer has too many items.';
		}
		if ( is_array( $v ) ) {
			foreach ( $v as $k => $child ) {
				if ( is_string( $k ) ) {
					$why = self::string_problem( $k, $chars, true );
					if ( null !== $why ) {
						return $why;
					}
				}
				$why = self::walk( $child, $depth + 1, $nodes, $chars );
				if ( null !== $why ) {
					return $why;
				}
			}
			return null;
		}
		if ( is_string( $v ) ) {
			return self::string_problem( $v, $chars, false );
		}
		if ( is_int( $v ) || is_bool( $v ) || null === $v ) {
			return null;
		}
		if ( is_float( $v ) ) {
			return is_finite( $v ) ? null : 'A number is not finite.';
		}
		return 'Unsupported value type.';
	}

	/**
	 * Examine one key or string.
	 *
	 * @param string $s      Text.
	 * @param int    $chars  Running character total.
	 * @param bool   $is_key Whether this is an object key.
	 */
	private static function string_problem( string $s, int &$chars, bool $is_key ): ?string {
		$chars += strlen( $s );
		if ( $chars > self::MAX_CHARS ) {
			return 'The answer is too large.';
		}
		if ( ! mb_check_encoding( $s, 'UTF-8' ) ) {
			return 'Invalid text encoding.';
		}
		if ( $is_key && in_array( strtolower( $s ), self::BAD_KEYS, true ) ) {
			return 'A forbidden key was present.';
		}
		if ( str_contains( $s, '<' ) || str_contains( $s, '>' ) ) {
			return 'Markup or code is not allowed.';
		}
		if ( 1 === preg_match( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $s ) ) {
			return 'Control characters are not allowed.';
		}
		// Look through whitespace, zero-width characters and HTML entities that hide a scheme: "java&#9;script:", "j a v a...".
		$dec  = strtolower( html_entity_decode( $s, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
		$flat = preg_replace( '/[\s\x{00AD}\x{200B}-\x{200F}\x{2028}\x{2029}\x{2060}\x{FEFF}]+/u', '', $dec ) ?? '';
		// Script schemes are refused anywhere (even glued to other letters once whitespace is removed); data-like
		// schemes need a word boundary so that ordinary words such as "metadata:" are not caught.
		if ( 1 === preg_match( '/(javascript|vbscript|livescript):/', $flat ) || 1 === preg_match( '/(^|[^a-z0-9])(mocha|data|blob|file|filesystem|about)\s*:/', $dec ) || 1 === preg_match( '/^(data|blob|file|about):/', $flat ) ) {
			return 'A script, data or file address is not allowed.';
		}
		if ( 1 === preg_match( '/(^|[^a-z0-9_])on[a-z]{3,20}\s*=/', $dec ) || 1 === preg_match( '/(^|[^a-z0-9_])on[a-z]{3,20}=/', $flat ) || str_contains( $flat, 'expression(' ) ) {
			return 'Event-handler-like text is not allowed.';
		}
		if ( str_contains( $flat, '${' ) || str_contains( $flat, '{{' ) || str_contains( $flat, '{%' ) ) {
			return 'Template or code syntax is not allowed.';
		}
		if ( 1 === preg_match( '/\[\s*\/?\s*(scroll_craft|embed|gallery|caption|audio|video|playlist|php|code|include)\b/i', $s ) ) {
			return 'Shortcodes are not allowed.';
		}
		return null;
	}
}
