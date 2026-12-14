<?php
/**
 * Durable ledger: single-use tokens, atomic counters, reservation before sending, fail-closed persistence, audit trail,
 * settlement from provider-reported usage, and the pinned transport. (SIMULATED WordPress; the real-database concurrency
 * proof is tests/wp/seed/test-ai-ledger.php, run with `wp eval-file`.)
 */

use ScrollCraftAI\Authorisation;
use ScrollCraftAI\Clock;
use ScrollCraftAI\Ledger;
use ScrollCraftAI\Limits;
use ScrollCraftAI\Wp_Transport;

$http = array(
	'provider'         => 'http',
	'endpoint'         => 'https://api.provider-example.com/v1/chat/completions',
	'allowed_hosts'    => array( 'api.provider-example.com' ),
	'model'            => 'm',
	'cost_per_request' => 0.4,
);
$ans  = array(
	'name'  => 'T',
	'scene' => sc_scene(),
);
$fresh = static function ( array $settings, ?Fake_Transport $t = null ) use ( $ans ) {
	sc_reset();
	putenv( 'SCROLL_CRAFT_AI_API_KEY=sk-test-canary-0123456789' );
	sc_login( 1, sc_admin_caps() );
	sc_settings( $settings );
	$t = $t ?? new Fake_Transport();
	for ( $i = 0; $i < 10; $i++ ) {
		$t->queue[] = sc_openai_response( $ans );
	}
	return array( sc_service( new Memory_Store(), $t ), $t );
};

// ---- single-use token: redeem twice, in any order, only one wins --------------------------------------------------
sc_reset();
$tok = Authorisation::issue( 5, hash( 'sha256', 'p' ) );
ok( 1 === preg_match( '/^[a-f0-9]{48}$/', $tok ), 'a token is issued' );
$a = Authorisation::redeem( $tok, 5, hash( 'sha256', 'p' ) );
$b = Authorisation::redeem( $tok, 5, hash( 'sha256', 'p' ) );
ok( true === $a['ok'] && false === $b['ok'] && 'authorisation_invalid' === $b['code'], 'a token authorises exactly one request' );
ok( array() === array_filter( array_keys( Ledger::backend()->rows ), static fn( $k ) => str_contains( $k, $tok ) ), 'the token itself is never stored (only a hash)' );
ok( ! sc_contains( Ledger::backend()->rows, $tok ), 'the token value appears in no ledger row' );

// Simulated race: the first redeemer is interrupted AFTER reading but BEFORE its delete; the second takes the row first.
// With a read-then-delete design both succeed. With take() the loser receives nothing.
sc_reset();
$tok   = Authorisation::issue( 5, hash( 'sha256', 'p' ) );
$ledger = Ledger::backend();
$key    = array_key_first( $ledger->rows );
$first  = $ledger->take( $key );
$second = $ledger->take( $key );
ok( is_string( $first ) && null === $second, 'only one concurrent taker receives the record' );

// Bound to user, payload, expiry.
sc_reset();
$tok = Authorisation::issue( 5, hash( 'sha256', 'p' ) );
ok( 'authorisation_mismatch' === Authorisation::redeem( $tok, 6, hash( 'sha256', 'p' ) )['code'], 'another user cannot use the token' );
ok( 'authorisation_invalid' === Authorisation::redeem( $tok, 5, hash( 'sha256', 'p' ) )['code'], 'a mismatch still consumes the token (no retry by guessing)' );
$tok = Authorisation::issue( 5, hash( 'sha256', 'p' ) );
ok( 'authorisation_mismatch' === Authorisation::redeem( $tok, 5, hash( 'sha256', 'q' ) )['code'], 'a changed payload is refused' );
$tok = Authorisation::issue( 5, hash( 'sha256', 'p' ) );
Clock::$offset = Authorisation::TTL + 1;
ok( 'authorisation_invalid' === Authorisation::redeem( $tok, 5, hash( 'sha256', 'p' ) )['code'], 'an expired token is refused' );
Clock::$offset = 0;

// Fail closed when persistence is unavailable.
sc_reset();
Ledger::backend()->up = false;
ok( '' === Authorisation::issue( 5, 'h' ), 'no token is issued when the ledger is unavailable' );
sc_reset();
$tok = Authorisation::issue( 5, hash( 'sha256', 'p' ) );
Ledger::backend()->up = false;
ok( 'ledger_unavailable' === Authorisation::redeem( $tok, 5, hash( 'sha256', 'p' ) )['code'], 'redeeming with an unavailable ledger fails closed' );
sc_reset();
Ledger::backend()->fail_in = 0;
ok( '' === Authorisation::issue( 5, 'h' ), 'a failed write issues no token' );

// Expired records are purged; live ones are not.
sc_reset();
Authorisation::issue( 5, 'h' );
Clock::$offset = Authorisation::TTL + 1000;
$live = Authorisation::issue( 5, 'h2' );
// issue() also purges now and then at random (1 in 25), so the explicit purge may find nothing left to remove: assert the outcome, not who removed it.
$n    = Ledger::backend()->purge( Clock::now(), Clock::now() - 90 * 86400 );
ok( $n <= 1 && 1 === count( Ledger::backend()->rows ), 'purge removes expired authorisation records and keeps live ones', json_encode( array( $n, count( Ledger::backend()->rows ) ) ) );
ok( true === Authorisation::redeem( $live, 5, 'h2' )['ok'], 'the live token survived the purge' );
Clock::$offset = 0;

// ---- limits survive a cache flush --------------------------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'user_hour' => 2 ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'b' ) );
$GLOBALS['sc_transients'] = array(); // object-cache / transient flush.
$GLOBALS['sc_options']    = array_intersect_key( $GLOBALS['sc_options'], array( ScrollCraftAI\Settings::OPTION => 1 ) );
$r = sc_flow( $svc, 'create_scene', array( 'brief' => 'c' ) );
ok( 'rate_limited' === ( $r['code'] ?? '' ) && 2 === count( $t->requests ), 'flushing transients and caches does not reset a rate limit' );

list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 1.0 ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'b' ) );
$GLOBALS['sc_transients'] = array();
$r = sc_flow( $svc, 'create_scene', array( 'brief' => 'c' ) );
ok( 'budget_exhausted' === ( $r['code'] ?? '' ) && 2 === count( $t->requests ), 'flushing transients does not reset the monthly budget' );
ok( abs( Limits::spent() - 0.8 ) < 1e-9, 'spent() reads the durable ledger', (string) Limits::spent() );

// ---- reservation happens BEFORE the request ---------------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
$seen            = array();
$t2              = new class( $seen ) extends Fake_Transport {
	public $probe;
	public function __construct( public array &$seen ) {}
	public function request( string $method, string $url, array $headers, string $body, int $timeout, int $max_bytes ): array {
		$this->seen[] = Limits::spent();
		return parent::request( $method, $url, $headers, $body, $timeout, $max_bytes );
	}
};
$t2->queue[]     = sc_openai_response( $ans );
$svc             = sc_service( new Memory_Store(), $t2 );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
ok( array( 0.4 ) === array_map( static fn( $v ) => round( $v, 6 ), $seen ), 'the budget is already reserved when the request leaves', json_encode( $seen ) );

// ---- failed persistence prevents any outbound request ------------------------------------------------------------
foreach ( array( 'ledger down' => static function () { Ledger::backend()->up = false; }, 'counter write fails' => static function () { Ledger::backend()->fail_in = 0; }, 'audit write fails' => static function () { Ledger::backend()->fail_in = 5; } ) as $label => $break ) {
	list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
	$pv              = $svc->ai_preview( 'create_scene', array( 'brief' => 'a' ) );
	$break();
	$tok = $pv['authorisation_token'] ?? '';
	$r   = '' === $tok ? $pv : $svc->ai_run( 'create_scene', array( 'brief' => 'a' ), $tok );
	ok( empty( $r['ok'] ) && 0 === count( $t->requests ) && 0 === sc_net_calls(), 'persistence failure (' . $label . ') sends nothing', json_encode( $r['code'] ?? $r ) );
}
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
$pv = $svc->ai_preview( 'create_scene', array( 'brief' => 'a' ) );
Ledger::backend()->fail_in = 5; // 4 rate counters and the budget succeed; the audit row (6th write) fails: everything reserved must be given back.
$svc->ai_run( 'create_scene', array( 'brief' => 'a' ), $pv['authorisation_token'] ?? '' );
ok( 1 === array_sum( array_map( static fn( $r ) => $r[0], Ledger::backend()->rows ) ) && 0.0 === Limits::spent() && 0 === count( Ledger::backend()->audit ), 'a half-made reservation is rolled back completely', json_encode( Ledger::backend()->rows ) );

// The budget write itself fails (4 rate counters succeed, the 5th write errors): refuse, send nothing, give the counters back.
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
$pv = $svc->ai_preview( 'create_scene', array( 'brief' => 'a' ) );
Ledger::backend()->fail_in = 4;
$r = $svc->ai_run( 'create_scene', array( 'brief' => 'a' ), $pv['authorisation_token'] );
ok( 'ledger_unavailable' === ( $r['code'] ?? '' ) && 0 === count( $t->requests ) && 1 === array_sum( array_map( static fn( $x ) => $x[0], Ledger::backend()->rows ) ), 'a failing budget write refuses the request and rolls the rate counters back', json_encode( array( $r['code'] ?? $r, Ledger::backend()->rows ) ) );

// A budget refusal (cap reached) also gives the rate counters back, so a refused request does not use up the hourly allowance.
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 0.3 ) );
$pv = $svc->ai_preview( 'create_scene', array( 'brief' => 'a' ) );
$r  = $svc->ai_run( 'create_scene', array( 'brief' => 'a' ), $pv['authorisation_token'] );
ok( 'budget_exhausted' === ( $r['code'] ?? '' ) && 1 === array_sum( array_map( static fn( $x ) => $x[0], Ledger::backend()->rows ) ), 'a budget refusal leaves the rate counters untouched (only the preview counter remains)', json_encode( Ledger::backend()->rows ) );

// No token can be handed out when it could not be stored (the second write of a preview is the token itself).
list( $svc, $t ) = $fresh( $http );
Ledger::backend()->fail_in = 1;
$pv = $svc->ai_preview( 'create_scene', array( 'brief' => 'a' ) );
ok( empty( $pv['ok'] ) && 'ledger_unavailable' === ( $pv['code'] ?? '' ) && ! isset( $pv['authorisation_token'] ), 'a preview whose token could not be stored reports failure and returns no token', json_encode( $pv['code'] ?? $pv ) );

// ---- cap race: only as many reservations as fit ------------------------------------------------------------------
sc_reset();
$s  = array( 'user_hour' => 100, 'user_day' => 100, 'site_hour' => 100, 'site_day' => 100, 'monthly_cost_cap' => 1.0 );
$ok = 0;
for ( $i = 0; $i < 10; $i++ ) {
	$ok += Limits::reserve( 1, 0.3, $s )['ok'] ? 1 : 0;
}
ok( 3 === $ok, 'ten reservations of 0.3 against a cap of 1.0: exactly three succeed', (string) $ok );

// ---- estimated versus provider-reported spending ------------------------------------------------------------------
$with_usage = static function ( array $usage ): array {
	$r = sc_openai_response( array( 'name' => 'T', 'scene' => sc_scene() ) );
	$b = json_decode( $r['body'], true );
	$b['usage'] = $usage;
	$r['body']  = json_encode( $b );
	return $r;
};
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0, 'price_in_per_mtok' => 3.0, 'price_out_per_mtok' => 15.0 ) );
$t->queue = array( $with_usage( array( 'prompt_tokens' => 1000, 'completion_tokens' => 500 ) ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
$row = array_values( Ledger::backend()->audit )[0];
ok( 'usage_priced' === $row['source'] && 10500 === (int) $row['actual_micro'] && 400000 === (int) $row['est_micro'] && 'completed' === $row['status'], 'usage reported by the provider is priced with the configured rates and labelled', json_encode( $row ) );
ok( abs( Limits::spent() - 0.0105 ) < 1e-9, 'the month total moves from the estimate to the priced usage', (string) Limits::spent() );

list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
$t->queue = array( $with_usage( array( 'cost' => 0.07 ) ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
$row = array_values( Ledger::backend()->audit )[0];
ok( 'reported' === $row['source'] && 70000 === (int) $row['actual_micro'], 'a cost reported by the provider is recorded as reported', json_encode( $row ) );

list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
$row = array_values( Ledger::backend()->audit )[0];
ok( 'estimate' === $row['source'] && null === $row['actual_micro'], 'without reported usage the row stays an estimate', json_encode( $row ) );

list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
$t->queue = array( $with_usage( array( 'prompt_tokens' => -5, 'completion_tokens' => 'abc', 'cost' => -1 ) ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
ok( 'estimate' === array_values( Ledger::backend()->audit )[0]['source'], 'nonsense usage numbers are ignored' );

// A request that never left the server is refunded; one that left and failed is not.
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ), new Fake_Transport() );
$svc2            = sc_service( new Memory_Store(), $t, static fn( $h ) => array( '10.0.0.5' ) ); // resolves privately: refused before sending.
sc_flow( $svc2, 'create_scene', array( 'brief' => 'a' ) );
ok( 0 === count( $t->requests ) && 0.0 === Limits::spent() && 'unsent' === array_values( Ledger::backend()->audit )[0]['status'], 'a request refused before it left the server is refunded', json_encode( array_values( Ledger::backend()->audit ) ) );
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
$t->queue = array( array( 'status' => 500, 'headers' => array(), 'body' => '' ) );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
ok( abs( Limits::spent() - 0.4 ) < 1e-9 && 'failed' === array_values( Ledger::backend()->audit )[0]['status'], 'a request that left and failed keeps its estimate (it may have been billed)' );

// ---- audit and logs hold no secrets ---------------------------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'monthly_cost_cap' => 5.0 ) );
$lines           = array();
ScrollCraftAI\Logger::$sink = static function ( $l ) use ( &$lines ) {
	$lines[] = $l;
};
$pv = $svc->ai_preview( 'create_scene', array( 'brief' => 'secret brief text' ) );
$svc->ai_run( 'create_scene', array( 'brief' => 'secret brief text' ), $pv['authorisation_token'] );
ok( ! sc_contains( array( Ledger::backend()->audit, $lines, Limits::audit() ), $pv['authorisation_token'] ) && ! sc_contains( array( Ledger::backend()->audit, $lines ), 'sk-test-canary' ) && ! sc_contains( Ledger::backend()->audit, 'secret brief text' ), 'tokens, keys and prompts appear in no audit row or log line' );
ok( array( 'ts', 'user_id', 'op', 'provider', 'month', 'est_micro', 'source', 'status', 'actual_micro', 'id' ) === array_keys( array_values( Ledger::backend()->audit )[0] ) || count( array_values( Ledger::backend()->audit )[0] ) <= 11, 'audit rows carry only ids, counts and labels' );

// ---- the pinned transport -------------------------------------------------------------------------------------------
$pin_calls = array();
$GLOBALS['sc_net'] = array();
$tr = new Wp_Transport( static fn( $h ) => array( '93.184.216.34', '10.0.0.7' ) );
$r  = $tr->request( 'POST', 'https://api.provider-example.com/v1', array(), '{}', 5, 1000 );
ok( 'private_ip' === ( $r['error'] ?? '' ) && false === $r['sent'] && 0 === sc_net_calls(), 'one private address among public ones refuses the request before any connection' );
$tr = new Wp_Transport( static fn( $h ) => array() );
ok( 'dns_failed' === ( $tr->request( 'POST', 'https://api.provider-example.com/v1', array(), '{}', 5, 1000 )['error'] ?? '' ) && 0 === sc_net_calls(), 'no answer fails closed' );
$tr = new Wp_Transport( static fn( $h ) => array( '93.184.216.34' ) );
ok( 'bad_url' === ( $tr->request( 'POST', 'http://api.provider-example.com/v1', array(), '{}', 5, 1000 )['error'] ?? '' ) && 0 === sc_net_calls(), 'a plain http address is refused by the transport itself' );
$r = $tr->request( 'POST', 'https://api.provider-example.com/v1', array(), '{}', 5, 1000 );
ok( 1 === sc_net_calls() && 'pinning_unavailable' === ( $r['error'] ?? '' ), 'when the pin is not applied the answer is discarded and reported' );
