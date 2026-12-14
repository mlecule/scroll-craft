<?php
/**
 * Time source (one place, so limits and token expiry can be tested).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Current time. The offset exists only so unit tests can move time forward.
 */
final class Clock {

	/**
	 * Seconds added to the real time (tests only; always 0 in production).
	 *
	 * @var int
	 */
	public static int $offset = 0;

	/**
	 * Unix time now.
	 */
	public static function now(): int {
		return time() + self::$offset;
	}
}
