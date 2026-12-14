<?php
/**
 * The ledger on the WordPress database ($wpdb), two small InnoDB tables.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Design: one row per key in `{prefix}scroll_craft_ai_ledger`. Every state change is a single SQL statement whose success
 * is read from the affected-row count, so two PHP processes can never both win:
 * - take(): DELETE ... WHERE k = %s, and only the caller whose DELETE affected one row receives the value.
 * - add_below(): UPDATE ... SET v = v + n WHERE k = %s AND v + n <= cap (the compare and the add are one atomic statement).
 * Nothing here uses the object cache or transients, so a cache flush cannot reset a counter or revive a token. When the
 * table is missing, cannot be created, or any statement errors, methods report failure and callers fail closed.
 * Tables are per site (the site's own prefix), so on multisite each site has its own limits and budget.
 */
final class Db_Ledger implements Ledger_Backend {

	public const DB_VERSION        = '1';
	public const DB_VERSION_OPTION = 'scroll_craft_ai_db_version';

	/**
	 * Result of the readiness probe for this request.
	 *
	 * @var bool|null
	 */
	private ?bool $ready = null;

	/**
	 * Ledger table name.
	 */
	public static function table(): string {
		global $wpdb;
		return $wpdb->prefix . 'scroll_craft_ai_ledger';
	}

	/**
	 * Audit table name.
	 */
	public static function audit_table(): string {
		global $wpdb;
		return $wpdb->prefix . 'scroll_craft_ai_audit';
	}

	/**
	 * Create or upgrade the tables (activation, and lazily on first use after an upgrade). Returns success.
	 */
	public static function install(): bool {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) ) {
			return false;
		}
		if ( ! function_exists( 'dbDelta' ) ) {
			$file = ABSPATH . 'wp-admin/includes/upgrade.php';
			if ( ! is_readable( $file ) ) {
				return false;
			}
			require_once $file; // @phpstan-ignore requireOnce.fileNotFound (ABSPATH is only known at run time)
		}
		$charset = $wpdb->get_charset_collate();
		$ledger  = self::table();
		$audit   = self::audit_table();
		dbDelta(
			"CREATE TABLE {$ledger} (
  k varchar(64) NOT NULL,
  v bigint(20) NOT NULL DEFAULT 0,
  d varchar(2000) NOT NULL DEFAULT '',
  exp bigint(20) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (k),
  KEY exp (exp)
) ENGINE=InnoDB {$charset};"
		);
		dbDelta(
			"CREATE TABLE {$audit} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  ts bigint(20) unsigned NOT NULL,
  user_id bigint(20) unsigned NOT NULL DEFAULT 0,
  op varchar(32) NOT NULL DEFAULT '',
  provider varchar(32) NOT NULL DEFAULT '',
  month char(6) NOT NULL DEFAULT '',
  est_micro bigint(20) NOT NULL DEFAULT 0,
  actual_micro bigint(20) DEFAULT NULL,
  source varchar(16) NOT NULL DEFAULT 'estimate',
  status varchar(16) NOT NULL DEFAULT 'reserved',
  PRIMARY KEY  (id),
  KEY ts (ts)
) ENGINE=InnoDB {$charset};"
		);
		if ( ! self::tables_exist() ) {
			return false;
		}
		update_option( self::DB_VERSION_OPTION, self::DB_VERSION, false );
		return true;
	}

	/**
	 * Do both tables exist?
	 */
	private static function tables_exist(): bool {
		global $wpdb;
		foreach ( array( self::table(), self::audit_table() ) as $t ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the ledger must never be cached.
			if ( $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $t ) ) ) !== $t ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Is the store usable? Installs on first use after an upgrade; false (fail closed) when that fails.
	 */
	public function ready(): bool {
		if ( null !== $this->ready ) {
			return $this->ready;
		}
		if ( self::DB_VERSION !== get_option( self::DB_VERSION_OPTION ) || ! self::tables_exist() ) {
			$this->ready = self::install();
		} else {
			$this->ready = true;
		}
		return $this->ready;
	}

	/**
	 * Store under a new key.
	 *
	 * @param string $key     Key.
	 * @param string $value   Value.
	 * @param int    $expires Expiry.
	 */
	public function put_once( string $key, string $value, int $expires ): bool {
		global $wpdb;
		if ( ! $this->ready() || strlen( $key ) > 64 || strlen( $value ) > 2000 ) {
			return false;
		}
		$wpdb->suppress_errors( true );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQL.NotPrepared -- table name is built from the site prefix.
		$n = $wpdb->query( $wpdb->prepare( 'INSERT IGNORE INTO ' . esc_sql( self::table() ) . ' (k, v, d, exp) VALUES (%s, 0, %s, %d)', $key, $value, $expires ) );
		$wpdb->suppress_errors( false );
		return 1 === $n;
	}

	/**
	 * Atomically remove a key and return its value.
	 *
	 * @param string $key Key.
	 */
	public function take( string $key ): ?string {
		global $wpdb;
		if ( ! $this->ready() ) {
			return null;
		}
		$t = esc_sql( self::table() );
		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name is built from the site prefix.
		$row = $wpdb->get_row( $wpdb->prepare( "SELECT d FROM {$t} WHERE k = %s", $key ), ARRAY_A );
		if ( ! is_array( $row ) ) {
			return null;
		}
		// Only the caller whose DELETE removes the row owns the value. A concurrent caller that read the same row deletes 0 rows.
		$n = $wpdb->query( $wpdb->prepare( "DELETE FROM {$t} WHERE k = %s", $key ) );
		// phpcs:enable
		return 1 === $n ? (string) $row['d'] : null;
	}

	/**
	 * Conditional atomic add.
	 *
	 * @param string $key     Key.
	 * @param int    $delta   Amount.
	 * @param int    $cap     Ceiling.
	 * @param int    $expires Expiry.
	 */
	public function add_below( string $key, int $delta, int $cap, int $expires ): ?bool {
		global $wpdb;
		if ( ! $this->ready() || $delta < 0 || strlen( $key ) > 64 ) {
			return null;
		}
		$t = esc_sql( self::table() );
		$wpdb->suppress_errors( true );
		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name is built from the site prefix.
		$wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$t} (k, v, d, exp) VALUES (%s, 0, '', %d)", $key, $expires ) );
		$n = $wpdb->query( $wpdb->prepare( "UPDATE {$t} SET v = v + %d WHERE k = %s AND v + %d <= %d", $delta, $key, $delta, $cap ) );
		// phpcs:enable
		$err = (string) $wpdb->last_error;
		$wpdb->suppress_errors( false );
		if ( '' !== $err || false === $n ) {
			return null;
		}
		return 1 === $n;
	}

	/**
	 * Unconditional add.
	 *
	 * @param string $key     Key.
	 * @param int    $delta   Amount.
	 * @param int    $expires Expiry.
	 */
	public function add( string $key, int $delta, int $expires ): bool {
		global $wpdb;
		if ( ! $this->ready() || strlen( $key ) > 64 ) {
			return false;
		}
		$t = esc_sql( self::table() );
		$wpdb->suppress_errors( true );
		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name is built from the site prefix.
		$wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$t} (k, v, d, exp) VALUES (%s, 0, '', %d)", $key, $expires ) );
		$n = $wpdb->query( $wpdb->prepare( "UPDATE {$t} SET v = GREATEST(0, v + %d) WHERE k = %s", $delta, $key ) );
		// phpcs:enable
		$err = (string) $wpdb->last_error;
		$wpdb->suppress_errors( false );
		return '' === $err && false !== $n;
	}

	/**
	 * Counter value.
	 *
	 * @param string $key Key.
	 */
	public function get( string $key ): ?int {
		global $wpdb;
		if ( ! $this->ready() ) {
			return null;
		}
		$t = esc_sql( self::table() );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name is built from the site prefix.
		$v = $wpdb->get_var( $wpdb->prepare( "SELECT v FROM {$t} WHERE k = %s", $key ) );
		if ( '' !== (string) $wpdb->last_error ) {
			return null;
		}
		return null === $v ? 0 : (int) $v;
	}

	/**
	 * Append an audit row.
	 *
	 * @param array<string,mixed> $row Fields.
	 */
	public function audit_add( array $row ): int {
		global $wpdb;
		if ( ! $this->ready() ) {
			return 0;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- audit trail.
		$ok = $wpdb->insert(
			self::audit_table(),
			array(
				'ts'        => (int) ( $row['ts'] ?? 0 ),
				'user_id'   => (int) ( $row['user_id'] ?? 0 ),
				'op'        => substr( (string) ( $row['op'] ?? '' ), 0, 32 ),
				'provider'  => substr( (string) ( $row['provider'] ?? '' ), 0, 32 ),
				'month'     => substr( (string) ( $row['month'] ?? '' ), 0, 6 ),
				'est_micro' => (int) ( $row['est_micro'] ?? 0 ),
				'source'    => substr( (string) ( $row['source'] ?? 'estimate' ), 0, 16 ),
				'status'    => substr( (string) ( $row['status'] ?? 'reserved' ), 0, 16 ),
			),
			array( '%d', '%d', '%s', '%s', '%s', '%d', '%s', '%s' )
		);
		return false === $ok ? 0 : (int) $wpdb->insert_id;
	}

	/**
	 * Update an audit row.
	 *
	 * @param int                 $id     Row id.
	 * @param array<string,mixed> $fields Fields.
	 */
	public function audit_update( int $id, array $fields ): bool {
		global $wpdb;
		if ( $id <= 0 || ! $this->ready() ) {
			return false;
		}
		$data   = array();
		$format = array();
		foreach ( array( 'status', 'source' ) as $f ) {
			if ( isset( $fields[ $f ] ) ) {
				$data[ $f ] = substr( (string) $fields[ $f ], 0, 16 );
				$format[]   = '%s';
			}
		}
		if ( array_key_exists( 'actual_micro', $fields ) && null !== $fields['actual_micro'] ) {
			$data['actual_micro'] = (int) $fields['actual_micro'];
			$format[]             = '%d';
		}
		if ( array() === $data ) {
			return true;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- audit trail.
		return false !== $wpdb->update( self::audit_table(), $data, array( 'id' => $id ), $format, array( '%d' ) );
	}

	/**
	 * Newest audit rows.
	 *
	 * @param int $limit Maximum rows.
	 * @return array<int,array<string,mixed>>
	 */
	public function audit_list( int $limit ): array {
		global $wpdb;
		if ( ! $this->ready() ) {
			return array();
		}
		$t = esc_sql( self::audit_table() );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name is built from the site prefix.
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT id, ts, user_id, op, provider, month, est_micro, actual_micro, source, status FROM {$t} ORDER BY id DESC LIMIT %d", max( 1, min( 500, $limit ) ) ), ARRAY_A );
		return is_array( $rows ) ? $rows : array();
	}

	/**
	 * Delete expired rows and old audit rows.
	 *
	 * @param int $now          Now.
	 * @param int $audit_before Cutoff.
	 */
	public function purge( int $now, int $audit_before ): int {
		global $wpdb;
		if ( ! $this->ready() ) {
			return 0;
		}
		$t = esc_sql( self::table() );
		$a = esc_sql( self::audit_table() );
		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table names are built from the site prefix.
		$n1 = (int) $wpdb->query( $wpdb->prepare( "DELETE FROM {$t} WHERE exp > 0 AND exp < %d", $now ) );
		$n2 = (int) $wpdb->query( $wpdb->prepare( "DELETE FROM {$a} WHERE ts < %d", $audit_before ) );
		// phpcs:enable
		return $n1 + $n2;
	}
}
