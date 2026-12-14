<?php
/**
 * Rate limits and the monthly budget (transients).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Counts provider requests per user and per site, per hour and per day, and spend per calendar month.
 * Fixed windows; counters are plain transients (not atomic under heavy concurrency: a tiny overshoot is possible, an
 * undershoot is not, because the counter is advanced BEFORE the request is made).
 */
final class Limits {

	private const PREFIX = 'scroll_craft_ai_';

	/**
	 * Transient key for a counter.
	 *
	 * @param string $bucket  Bucket name.
	 * @param string $subject Subject ("site" or "u123").
	 * @param int    $window  Window length in seconds.
	 */
	private static function key( string $bucket, string $subject, int $window ): string {
		return self::PREFIX . 'rl_' . substr( hash( 'sha256', $bucket . '|' . $subject . '|' . (string) intdiv( Clock::now(), $window ) ), 0, 32 );
	}

	/**
	 * Current count in a window.
	 *
	 * @param string $bucket  Bucket.
	 * @param string $subject Subject.
	 * @param int    $window  Window seconds.
	 */
	private static function count( string $bucket, string $subject, int $window ): int {
		$v = get_transient( self::key( $bucket, $subject, $window ) );
		return is_numeric( $v ) ? (int) $v : 0;
	}

	/**
	 * Advance a counter.
	 *
	 * @param string $bucket  Bucket.
	 * @param string $subject Subject.
	 * @param int    $window  Window seconds.
	 */
	private static function bump( string $bucket, string $subject, int $window ): void {
		set_transient( self::key( $bucket, $subject, $window ), self::count( $bucket, $subject, $window ) + 1, $window + 60 );
	}

	/**
	 * Spend key for the current calendar month (UTC).
	 */
	private static function spend_key(): string {
		return self::PREFIX . 'spend_' . gmdate( 'Ym', Clock::now() );
	}

	/**
	 * Spend so far this month.
	 */
	public static function spent(): float {
		$v = get_transient( self::spend_key() );
		return is_numeric( $v ) ? (float) $v : 0.0;
	}

	/**
	 * Check every limit and, only if all pass, record one provider request.
	 *
	 * @param int                 $user_id User.
	 * @param float               $cost    Estimated cost of this request.
	 * @param array<string,mixed> $s       Settings.
	 * @return array{ok:bool,code:string,message:string}
	 */
	public static function reserve( int $user_id, float $cost, array $s ): array {
		$u     = 'u' . $user_id;
		$tests = array(
			array( 'user_hour', $u, 3600, (int) $s['user_hour'], __( 'You have reached your hourly limit for AI requests. Try again later.', 'scroll-craft-ai' ) ),
			array( 'user_day', $u, 86400, (int) $s['user_day'], __( 'You have reached your daily limit for AI requests. Try again tomorrow.', 'scroll-craft-ai' ) ),
			array( 'site_hour', 'site', 3600, (int) $s['site_hour'], __( 'This site has reached its hourly limit for AI requests. Try again later.', 'scroll-craft-ai' ) ),
			array( 'site_day', 'site', 86400, (int) $s['site_day'], __( 'This site has reached its daily limit for AI requests. Try again tomorrow.', 'scroll-craft-ai' ) ),
		);
		foreach ( $tests as $t ) {
			if ( self::count( $t[0], $t[1], $t[2] ) >= $t[3] ) {
				return array(
					'ok'      => false,
					'code'    => 'rate_limited',
					'message' => $t[4],
				);
			}
		}
		$cap = (float) $s['monthly_cost_cap'];
		if ( $cap > 0 && ( self::spent() + $cost ) > $cap ) {
			return array(
				'ok'      => false,
				'code'    => 'budget_exhausted',
				'message' => __( 'The monthly AI budget set by an administrator has been reached. No further requests are made this month.', 'scroll-craft-ai' ),
			);
		}
		foreach ( $tests as $t ) {
			self::bump( $t[0], $t[1], $t[2] );
		}
		if ( $cost > 0 ) {
			set_transient( self::spend_key(), round( self::spent() + $cost, 6 ), 40 * DAY_IN_SECONDS );
		}
		return array(
			'ok'      => true,
			'code'    => 'ok',
			'message' => '',
		);
	}

	/**
	 * A simple counter for other actions (previews, writes). Returns false when the cap is reached.
	 *
	 * @param string $bucket Bucket.
	 * @param int    $user_id User.
	 * @param int    $max    Maximum per window.
	 * @param int    $window Window seconds.
	 */
	public static function hit( string $bucket, int $user_id, int $max, int $window = 3600 ): bool {
		$subject = 'u' . $user_id;
		if ( self::count( $bucket, $subject, $window ) >= $max ) {
			return false;
		}
		self::bump( $bucket, $subject, $window );
		return true;
	}
}
