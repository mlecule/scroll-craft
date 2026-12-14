<?php
/**
 * Real-database concurrency tests for the Scroll Craft AI ledger (0.5.0): single-use tokens, atomic caps, reservation,
 * survival of a cache flush. This script starts its own parallel worker PROCESSES (each a separate WP-CLI process with its own
 * database connection), which is the only way to prove atomicity: a single PHP process cannot race itself.
 *
 *   wp eval-file tests/wp/seed/test-ai-ledger.php
 *
 * Optional environment: SC_PHP_ARGS (extra php arguments for workers, e.g. "-d extension=curl"), SC_WORKERS (default 12),
 * SC_ALLOW_DESTRUCTIVE=1 (also drops the add-on's own ledger table to prove it is recreated; disposable sites only).
 * Synthetic data only; every key it writes starts with "ztest_" or is restored; makes no HTTP request.
 * Prints "AI-LEDGER:{json}" and exits 1 on any failure.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( ! class_exists( 'ScrollCraftAI\\Db_Ledger' ) ) {
	echo 'AI-LEDGER:{"passed":0,"failed":1,"failures":["Scroll Craft AI must be active"]}' . "\n";
	exit( 1 );
}
use ScrollCraftAI\Authorisation;
use ScrollCraftAI\Db_Ledger;
use ScrollCraftAI\Ledger;
use ScrollCraftAI\Limits;

global $wpdb;
$mode = isset( $args[0] ) ? (string) $args[0] : 'main';

// ---------------------------------------------------------------- worker
if ( 'worker' === $mode ) {
	$what   = (string) ( $args[1] ?? '' );
	$ledger = Ledger::backend();
	// Barrier: every worker has booted WordPress; they all start hammering the database at the same instant.
	$start = (float) ( $args[ count( $args ) - 1 ] ?? 0 );
	while ( microtime( true ) < $start ) {
		usleep( 200 );
	}
	if ( 'takemany' === $what ) {
		$won = array();
		foreach ( explode( ',', (string) $args[2] ) as $k ) {
			if ( null !== $ledger->take( $k ) ) {
				$won[] = $k;
			}
		}
		echo 'W:' . implode( ',', $won ) . "\n";
	} elseif ( 'redeemmany' === $what ) {
		$won = array();
		foreach ( explode( ',', (string) $args[2] ) as $t ) {
			if ( Authorisation::redeem( $t, 4242424, hash( 'sha256', 'ztest-payload' ) )['ok'] ) {
				$won[] = substr( $t, 0, 8 );
			}
		}
		echo 'W:' . implode( ',', $won ) . "\n";
	} elseif ( 'cap' === $what ) {
		$ok = 0;
		for ( $i = 0; $i < (int) $args[4]; $i++ ) {
			$ok += true === $ledger->add_below( (string) $args[2], 1, (int) $args[3], time() + 600 ) ? 1 : 0;
		}
		echo 'W:' . $ok . "\n";
	} elseif ( 'redeem' === $what ) {
		$r = Authorisation::redeem( (string) $args[2], 4242424, hash( 'sha256', 'ztest-payload' ) );
		echo 'W:' . ( $r['ok'] ? 'OK' : $r['code'] ) . "\n";
	} elseif ( 'reserve' === $what ) {
		$s = array( 'user_hour' => 1000, 'user_day' => 1000, 'site_hour' => 1000, 'site_day' => 1000, 'monthly_cost_cap' => (float) $args[3] );
		$r = Limits::reserve( 4242424, (float) $args[2], $s, 'ztest', 'mock' );
		echo 'W:' . ( $r['ok'] ? 'OK' : $r['code'] ) . "\n";
	}
	exit( 0 );
}

// ---------------------------------------------------------------- main
$results = array();
$check   = static function ( string $name, bool $pass, string $detail = '' ) use ( &$results ): void {
	$results[] = array( 'name' => $name, 'pass' => $pass, 'detail' => $detail );
};
$workers = max( 4, (int) ( getenv( 'SC_WORKERS' ) ?: 12 ) );
$php     = array_merge( array( PHP_BINARY ), array_filter( explode( ' ', (string) getenv( 'SC_PHP_ARGS' ) ) ) );
$argv0   = $_SERVER['argv'];
$base    = array_merge( $php, array_slice( $argv0, 0, array_search( 'eval-file', $argv0, true ) + 2 ) );
$spawn   = static function ( array $worker_args ) use ( $base, $workers ): array {
	$procs = array();
	$start = microtime( true ) + 6 + $workers * 0.4; // generous: all workers must have booted WordPress before the barrier.
	for ( $i = 0; $i < $workers; $i++ ) {
		$cmd  = array_merge( $base, $worker_args, array( sprintf( '%.4f', $start ) ) );
		$p    = proc_open( $cmd, array( 1 => array( 'pipe', 'w' ), 2 => array( 'pipe', 'w' ) ), $pipes );
		$procs[] = array( $p, $pipes );
	}
	$out = array();
	foreach ( $procs as $pp ) {
		$text = stream_get_contents( $pp[1][1] );
		$err  = stream_get_contents( $pp[1][2] );
		proc_close( $pp[0] );
		$out[] = preg_match( '/^W:(.*)$/m', (string) $text, $m ) ? $m[1] : 'ERR:' . trim( substr( $text . $err, 0, 200 ) );
	}
	return $out;
};

$ledger = Ledger::backend();
$check( 'ledger tables exist and the store is ready', $ledger->ready() );
$check( 'database engine is InnoDB (atomic row updates)', 'InnoDB' === $wpdb->get_var( $wpdb->prepare( 'SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = %s', Db_Ledger::table() ) ) );

// 1. take(): across N processes and 60 keys, every key is won exactly once.
$keys = array();
for ( $i = 0; $i < 60; $i++ ) {
	$keys[] = 'ztest_take_' . $i . '_' . bin2hex( random_bytes( 4 ) );
	$ledger->put_once( $keys[ $i ], 'v', time() + 600 );
}
$check( 'put_once refuses an existing key', ! $ledger->put_once( $keys[0], 'v2', time() + 600 ) );
$res   = $spawn( array( 'worker', 'takemany', implode( ',', $keys ) ) );
$tally = array_count_values( array_filter( explode( ',', implode( ',', $res ) ) ) );
$bad   = array_filter( $tally, static fn( $n ) => 1 !== $n );
$check( "take(): each of 60 records is received by exactly one of $workers racing processes", 60 === count( $tally ) && array() === $bad, json_encode( array( count( $tally ), $bad ) ) );

// 2. add_below(): the cap holds under parallel load.
$key = 'ztest_cap_' . bin2hex( random_bytes( 6 ) );
$res = $spawn( array( 'worker', 'cap', $key, '50', '10' ) );
$sum = array_sum( array_map( 'intval', $res ) );
$val = $ledger->get( $key );
$check( "add_below(): $workers processes x 10 tries against a cap of 50 succeed exactly 50 times", 50 === $sum && 50 === $val, json_encode( array( $sum, $val, $res ) ) );

// 3. A single-use authorisation token cannot be redeemed twice in parallel (60 tokens, N racing processes).
$tokens = array();
for ( $i = 0; $i < 60; $i++ ) {
	$tokens[] = Authorisation::issue( 4242424, hash( 'sha256', 'ztest-payload' ) );
}
$check( '60 tokens issued', 60 === count( array_filter( $tokens ) ) );
$res   = $spawn( array( 'worker', 'redeemmany', implode( ',', $tokens ) ) );
$tally = array_count_values( array_filter( explode( ',', implode( ',', $res ) ) ) );
$bad   = array_filter( $tally, static fn( $n ) => 1 !== $n );
$check( "tokens: each of 60 tokens authorises exactly one request among $workers racing processes", 60 === count( $tally ) && array() === $bad, json_encode( array( count( $tally ), $bad ) ) );
$check( 'tokens: the stored records are gone afterwards', null === $ledger->take( 'a_' . substr( hash( 'sha256', $tokens[0] ), 0, 40 ) ) );

// 4. Budget: reservations in parallel never exceed the cap.
$month_key = 'm_' . Limits::month();
$before    = $ledger->get( $month_key );
$res       = $spawn( array( 'worker', 'reserve', '0.3', (string) ( $before / 1000000 + 1.0 ) ) );
$ok        = count( array_filter( $res, static fn( $r ) => 'OK' === $r ) );
$delta     = $ledger->get( $month_key ) - $before;
$check( "budget: $workers parallel reservations of 0.3 against 1.0 headroom admit exactly 3", 3 === $ok && 900000 === $delta, json_encode( array( $ok, $delta, $res ) ) );
$bad = array_filter( $res, static fn( $r ) => ! in_array( $r, array( 'OK', 'budget_exhausted' ), true ) );
$check( 'budget: every refusal is a budget refusal, none is an error', array() === $bad, json_encode( $bad ) );

// 5. A cache flush cannot reset anything.
$was = $ledger->get( $key );
wp_cache_flush();
delete_transient( 'anything' );
$check( 'a cache flush leaves counters unchanged (they are database rows, not cached)', $was === $ledger->get( $key ) && 50 === $was );

// 6. Audit rows carry no content; restore the budget counter and remove the test rows.
$rows = $ledger->audit_list( 50 );
$mine = array_values( array_filter( $rows, static fn( $r ) => 'ztest' === $r['op'] ) );
$check( 'audit: one row per admitted reservation, labelled as an estimate', 3 === count( $mine ) && 'estimate' === $mine[0]['source'] && 300000 === (int) $mine[0]['est_micro'], json_encode( $mine ) );
$check( 'audit: rows hold only ids, counts and labels', array() === array_diff( array_keys( $mine[0] ?? array() ), array( 'id', 'ts', 'user_id', 'op', 'provider', 'month', 'est_micro', 'actual_micro', 'source', 'status' ) ) );
$ledger->add( $month_key, -900000, 0 );
// phpcs:disable WordPress.DB
$wpdb->query( "DELETE FROM " . Db_Ledger::audit_table() . " WHERE op = 'ztest'" );
$wpdb->query( "DELETE FROM " . Db_Ledger::table() . " WHERE k LIKE 'ztest\\_%'" );
// phpcs:enable
$check( 'budget counter restored', $ledger->get( $month_key ) === $before );

// 7. purge removes only expired rows.
$ledger->put_once( 'ztest_old', 'x', time() - 10 );
$ledger->put_once( 'ztest_new', 'x', time() + 600 );
$ledger->purge( time(), time() - 90 * DAY_IN_SECONDS );
$check( 'purge: expired row removed, live row kept', null === $ledger->take( 'ztest_old' ) && 'x' === $ledger->take( 'ztest_new' ) );

// 8. Destructive (disposable sites only): a dropped table is recreated and the store fails closed until it is.
if ( '1' === getenv( 'SC_ALLOW_DESTRUCTIVE' ) ) {
	// phpcs:ignore WordPress.DB
	$wpdb->query( 'DROP TABLE ' . Db_Ledger::table() );
	delete_option( Db_Ledger::DB_VERSION_OPTION );
	$fresh = new Db_Ledger();
	$check( 'missing table: the store reinstalls itself on first use', $fresh->ready() && true === $fresh->put_once( 'ztest_x', '1', time() + 60 ) );
	$fresh->take( 'ztest_x' );
}

$failed = array_values( array_filter( $results, static fn( $r ) => ! $r['pass'] ) );
echo 'AI-LEDGER:' . wp_json_encode( array( 'passed' => count( $results ) - count( $failed ), 'failed' => count( $failed ), 'failures' => $failed ) ) . "\n";
exit( $failed ? 1 : 0 );
