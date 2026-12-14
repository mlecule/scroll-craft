<?php
/**
 * Durable, atomic storage for single-use tokens, rate counters, the spending ledger and the audit trail.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Every method must be safe under concurrent callers (different PHP processes sharing one database) and must NOT depend on
 * an object cache. A method that cannot be sure it succeeded reports failure (false / null) and the caller fails closed.
 * The production implementation is Db_Ledger (one InnoDB row per key; atomic single-statement updates).
 */
interface Ledger_Backend {

	/**
	 * Can the store be used right now (table present, writable)? False means every gated action fails closed.
	 */
	public function ready(): bool;

	/**
	 * Store a value under a new key. False when the key already exists or on any error.
	 *
	 * @param string $key     Key (max 64 chars).
	 * @param string $value   Value (max 2000 chars).
	 * @param int    $expires Unix time after which the row may be deleted.
	 */
	public function put_once( string $key, string $value, int $expires ): bool;

	/**
	 * Atomically remove a key and return its value. Exactly one of several concurrent callers receives the value; the others
	 * and an unknown key get null. Null on any error.
	 *
	 * @param string $key Key.
	 */
	public function take( string $key ): ?string;

	/**
	 * Atomically add $delta to a counter only if the result stays at or below $cap (single conditional UPDATE).
	 * True: added. False: refused, the cap would be exceeded. Null: store error (treat as refused).
	 *
	 * @param string $key     Counter key.
	 * @param int    $delta   Amount (positive).
	 * @param int    $cap     Inclusive ceiling.
	 * @param int    $expires Unix time after which the row may be deleted.
	 */
	public function add_below( string $key, int $delta, int $cap, int $expires ): ?bool;

	/**
	 * Add a signed amount unconditionally (settlement, refunds). The counter never goes below zero.
	 *
	 * @param string $key     Counter key.
	 * @param int    $delta   Amount (may be negative).
	 * @param int    $expires Expiry for a new row.
	 */
	public function add( string $key, int $delta, int $expires ): bool;

	/**
	 * Current counter value. Null on error; 0 when the key does not exist.
	 *
	 * @param string $key Key.
	 */
	public function get( string $key ): ?int;

	/**
	 * Append an audit row; returns its id, or 0 on failure.
	 *
	 * @param array<string,mixed> $row Fields: ts, user_id, op, provider, month, est_micro, status, source.
	 */
	public function audit_add( array $row ): int;

	/**
	 * Update an audit row (status, actual_micro, source).
	 *
	 * @param int                 $id     Row id.
	 * @param array<string,mixed> $fields Fields.
	 */
	public function audit_update( int $id, array $fields ): bool;

	/**
	 * Newest audit rows first.
	 *
	 * @param int $limit Maximum rows.
	 * @return array<int,array<string,mixed>>
	 */
	public function audit_list( int $limit ): array;

	/**
	 * Delete expired keys and audit rows older than $audit_before. Returns the number of rows removed.
	 *
	 * @param int $now          Now.
	 * @param int $audit_before Unix time; older audit rows are removed.
	 */
	public function purge( int $now, int $audit_before ): int;
}
