<?php
/**
 * Access point for the durable ledger.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Holds the one Ledger_Backend in use. Production: Db_Ledger. Tests inject their own with use().
 */
final class Ledger {

	/**
	 * Injected backend (tests).
	 *
	 * @var Ledger_Backend|null
	 */
	private static ?Ledger_Backend $backend = null;

	/**
	 * Replace the backend (tests only; null restores the default).
	 *
	 * @param Ledger_Backend|null $b Backend.
	 */
	public static function use( ?Ledger_Backend $b ): void {
		self::$backend = $b;
	}

	/**
	 * The backend in use.
	 */
	public static function backend(): Ledger_Backend {
		if ( null === self::$backend ) {
			self::$backend = new Db_Ledger();
		}
		return self::$backend;
	}
}
