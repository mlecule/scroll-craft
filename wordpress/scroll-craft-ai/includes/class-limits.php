<?php
/**
 * Rate limits, the monthly budget and the audit trail (durable ledger).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Counts provider requests per user and per site, per hour and per day, and spend per calendar month (UTC).
 *
 * Durable: counters live in the Ledger (database rows), not in transients, so flushing or evicting the object cache cannot
 * reset a limit or the budget.
 * Concurrency-safe: every counter change is one conditional atomic UPDATE (Ledger_Backend::add_below), so simultaneous
 * requests cannot both pass a limit. A limit that is half-reserved when a later one refuses is rolled back.
 * Reserve before sending: reserve() runs BEFORE the outbound request. If the ledger cannot persist, reserve() refuses and
 * nothing is sent.
 *
 * Money is held as integer micro-units (1 unit = 1,000,000 micro) so rounding cannot drift. The reservation is the
 * administrator's per-request ESTIMATE. When the provider reports usage, settle() corrects the month's total and labels
 * each row's cost source (estimate, usage_priced or reported) in the audit trail. The cap is enforced on reservations, so
 * actual cost reported after the fact can push the total above the cap by at most one request's difference; it is never
 * hidden. These are estimates, not an invoice: the provider's own billing page is the authority.
 */
final class Limits {

	public const MICRO = 1000000;

	/**
	 * Convert a cost in budget units to micro-units.
	 *
	 * @param float $cost Cost.
	 */
	public static function micro( float $cost ): int {
		return (int) max( 0, round( $cost * self::MICRO ) );
	}

	/**
	 * Ledger key for a rate counter.
	 *
	 * @param string $bucket  Bucket name.
	 * @param string $subject Subject ("site" or "u123").
	 * @param int    $window  Window length in seconds.
	 */
	private static function rate_key( string $bucket, string $subject, int $window ): string {
		return 'r_' . substr( hash( 'sha256', $bucket . '|' . $subject . '|' . (string) intdiv( Clock::now(), $window ) ), 0, 32 );
	}

	/**
	 * Month in UTC as YYYYMM.
	 */
	public static function month(): string {
		return gmdate( 'Ym', Clock::now() );
	}

	/**
	 * Ledger key of this month's spend.
	 *
	 * @param string $month YYYYMM.
	 */
	private static function spend_key( string $month ): string {
		return 'm_' . $month;
	}

	/**
	 * Estimated-plus-reported spend so far this month, in budget units. Zero when the ledger is unavailable.
	 */
	public static function spent(): float {
		$v = Ledger::backend()->get( self::spend_key( self::month() ) );
		return null === $v ? 0.0 : $v / self::MICRO;
	}

	/**
	 * Remove expired rows and old audit rows.
	 */
	public static function purge(): void {
		Ledger::backend()->purge( Clock::now(), Clock::now() - 90 * DAY_IN_SECONDS );
	}

	/**
	 * Check every limit and, only if all pass, reserve one provider request (counters, budget and an audit row).
	 *
	 * @param int                 $user_id User.
	 * @param float               $cost    Estimated cost of this request.
	 * @param array<string,mixed> $s       Settings.
	 * @param string              $op      Operation name (audit only).
	 * @param string              $provider Provider id (audit only).
	 * @return array{ok:bool,code:string,message:string,reservation?:array<string,mixed>}
	 */
	public static function reserve( int $user_id, float $cost, array $s, string $op = '', string $provider = '' ): array {
		$ledger = Ledger::backend();
		$deny   = static fn( string $code, string $msg ): array => array(
			'ok'      => false,
			'code'    => $code,
			'message' => $msg,
		);
		if ( ! $ledger->ready() ) {
			return $deny( 'ledger_unavailable', __( 'The add-on\'s database tables are not available, so limits cannot be enforced and nothing was sent.', 'scroll-craft-ai' ) );
		}
		$u     = 'u' . $user_id;
		$tests = array(
			array( 'user_hour', $u, 3600, (int) $s['user_hour'], __( 'You have reached your hourly limit for AI requests. Try again later.', 'scroll-craft-ai' ) ),
			array( 'user_day', $u, 86400, (int) $s['user_day'], __( 'You have reached your daily limit for AI requests. Try again tomorrow.', 'scroll-craft-ai' ) ),
			array( 'site_hour', 'site', 3600, (int) $s['site_hour'], __( 'This site has reached its hourly limit for AI requests. Try again later.', 'scroll-craft-ai' ) ),
			array( 'site_day', 'site', 86400, (int) $s['site_day'], __( 'This site has reached its daily limit for AI requests. Try again tomorrow.', 'scroll-craft-ai' ) ),
		);
		/**
		 * Counter keys incremented so far (rolled back by $undo).
		 *
		 * @var array<int,string> $taken
		 */
		$taken = array();
		$undo  = static function () use ( $ledger, &$taken ): void {
			foreach ( $taken as $k ) {
				$ledger->add( $k, -1, 0 );
			}
		};
		foreach ( $tests as $t ) {
			$key = self::rate_key( $t[0], $t[1], $t[2] );
			$r   = $ledger->add_below( $key, 1, $t[3], Clock::now() + $t[2] + 60 );
			if ( true !== $r ) {
				$undo();
				return null === $r
					? $deny( 'ledger_unavailable', __( 'The add-on\'s limits could not be saved, so nothing was sent.', 'scroll-craft-ai' ) )
					: $deny( 'rate_limited', $t[4] );
			}
			$taken[] = $key;
		}

		$month = self::month();
		$micro = self::micro( $cost );
		$cap   = self::micro( (float) $s['monthly_cost_cap'] );
		$skey  = self::spend_key( $month );
		if ( $cap > 0 ) {
			$r = $ledger->add_below( $skey, $micro, $cap, Clock::now() + 60 * DAY_IN_SECONDS );
			if ( true !== $r ) {
				$undo();
				return null === $r
					? $deny( 'ledger_unavailable', __( 'The add-on\'s budget could not be saved, so nothing was sent.', 'scroll-craft-ai' ) )
					: $deny( 'budget_exhausted', __( 'The monthly AI budget set by an administrator has been reached. No further requests are made this month.', 'scroll-craft-ai' ) );
			}
		} elseif ( $micro > 0 && ! $ledger->add( $skey, $micro, Clock::now() + 60 * DAY_IN_SECONDS ) ) {
			$undo();
			return $deny( 'ledger_unavailable', __( 'The add-on\'s spending record could not be saved, so nothing was sent.', 'scroll-craft-ai' ) );
		}
		$audit = $ledger->audit_add(
			array(
				'ts'        => Clock::now(),
				'user_id'   => $user_id,
				'op'        => $op,
				'provider'  => $provider,
				'month'     => $month,
				'est_micro' => $micro,
				'source'    => 'estimate',
				'status'    => 'reserved',
			)
		);
		if ( $audit <= 0 ) {
			// An unaudited request is not allowed: give everything back and refuse.
			$undo();
			if ( $micro > 0 ) {
				$ledger->add( $skey, -$micro, 0 );
			}
			return $deny( 'ledger_unavailable', __( 'The add-on\'s audit record could not be saved, so nothing was sent.', 'scroll-craft-ai' ) );
		}
		return array(
			'ok'          => true,
			'code'        => 'ok',
			'message'     => '',
			'reservation' => array(
				'audit' => $audit,
				'month' => $month,
				'micro' => $micro,
			),
		);
	}

	/**
	 * Close a reservation after the provider call.
	 *
	 * @param array<string,mixed> $reservation From reserve().
	 * @param bool                $sent        Did a request leave the server? False refunds the budget (nothing can have been billed).
	 * @param int|null            $actual_micro Cost in micro-units derived from provider-reported usage, or null if none.
	 * @param string              $source      estimate | usage_priced | reported.
	 * @param bool                $success     Did the provider answer usefully.
	 */
	public static function settle( array $reservation, bool $sent, ?int $actual_micro, string $source, bool $success ): void {
		$ledger = Ledger::backend();
		$micro  = (int) ( $reservation['micro'] ?? 0 );
		$skey   = self::spend_key( (string) ( $reservation['month'] ?? self::month() ) );
		$id     = (int) ( $reservation['audit'] ?? 0 );
		if ( ! $sent ) {
			if ( $micro > 0 ) {
				$ledger->add( $skey, -$micro, 0 );
			}
			$ledger->audit_update(
				$id,
				array(
					'status'       => 'unsent',
					'actual_micro' => 0,
				)
			);
			return;
		}
		if ( null !== $actual_micro && $actual_micro !== $micro ) {
			$ledger->add( $skey, $actual_micro - $micro, 0 );
		}
		$ledger->audit_update(
			$id,
			array(
				'status'       => $success ? 'completed' : 'failed',
				'source'       => null !== $actual_micro ? $source : 'estimate',
				'actual_micro' => $actual_micro,
			)
		);
	}

	/**
	 * Audit rows for the administrator screen (user ids and counts only; never content, tokens or keys).
	 *
	 * @param int $limit Maximum rows.
	 * @return array<int,array<string,mixed>>
	 */
	public static function audit( int $limit = 50 ): array {
		return Ledger::backend()->audit_list( $limit );
	}

	/**
	 * A simple counter for other actions (previews, writes). Returns false when the cap is reached or the ledger fails.
	 *
	 * @param string $bucket  Bucket.
	 * @param int    $user_id User.
	 * @param int    $max     Maximum per window.
	 * @param int    $window  Window seconds.
	 */
	public static function hit( string $bucket, int $user_id, int $max, int $window = 3600 ): bool {
		return true === Ledger::backend()->add_below( self::rate_key( $bucket, 'u' . $user_id, $window ), 1, $max, Clock::now() + $window + 60 );
	}
}
