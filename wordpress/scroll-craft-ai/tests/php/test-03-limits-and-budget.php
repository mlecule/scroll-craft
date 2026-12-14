<?php
/**
 * Rate limits, budget cap, input-size limits.
 */

use ScrollCraftAI\Clock;
use ScrollCraftAI\Settings;

$answer = array(
	'name'  => 'T',
	'scene' => sc_scene(),
);
$http   = array(
	'provider'         => 'http',
	'endpoint'         => 'https://api.provider-example.com/v1/chat/completions',
	'allowed_hosts'    => array( 'api.provider-example.com' ),
	'model'            => 'm',
	'cost_per_request' => 0.4,
);
putenv( 'SCROLL_CRAFT_AI_API_KEY=sk-test-canary-0123456789' );
sc_login( 1, sc_admin_caps() );

$fresh = static function ( array $settings ) use ( $answer ) {
	sc_reset();
	putenv( 'SCROLL_CRAFT_AI_API_KEY=sk-test-canary-0123456789' );
	sc_login( 1, sc_admin_caps() );
	sc_settings( $settings );
	$t = new Fake_Transport();
	for ( $i = 0; $i < 20; $i++ ) {
		$t->queue[] = sc_openai_response( $answer );
	}
	return array( sc_service( new Memory_Store(), $t ), $t );
};

// ---- per-user hourly cap ---------------------------------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'user_hour' => 2 ) );
$codes           = array();
for ( $i = 0; $i < 4; $i++ ) {
	$codes[] = sc_flow( $svc, 'create_scene', array( 'brief' => 'hero ' . $i ) )['code'] ?? 'ok';
}
ok( array( 'ok', 'ok', 'rate_limited', 'rate_limited' ) === $codes, 'per-user hourly cap blocks the third request', json_encode( $codes ) );
ok( 2 === count( $t->requests ), 'blocked requests never reach the transport' );
Clock::$offset = 3700;
ok( true === sc_flow( $svc, 'create_scene', array( 'brief' => 'later' ) )['ok'], 'the cap resets after the hour' );
Clock::$offset = 0;

// ---- per-user daily cap ----------------------------------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'user_hour' => 100, 'user_day' => 2 ) );
$codes           = array();
for ( $i = 0; $i < 3; $i++ ) {
	$codes[] = sc_flow( $svc, 'create_scene', array( 'brief' => 'hero ' . $i ) )['code'] ?? 'ok';
}
ok( array( 'ok', 'ok', 'rate_limited' ) === $codes, 'per-user daily cap blocks the third request' );

// ---- site-wide cap (shared by different users) -----------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'user_hour' => 100, 'user_day' => 100, 'site_hour' => 2 ) );
sc_login( 1, sc_admin_caps() );
sc_flow( $svc, 'create_scene', array( 'brief' => 'a' ) );
sc_login( 2, sc_admin_caps() );
sc_flow( $svc, 'create_scene', array( 'brief' => 'b' ) );
sc_login( 3, sc_admin_caps() );
$r = sc_flow( $svc, 'create_scene', array( 'brief' => 'c' ) );
ok( 'rate_limited' === ( $r['code'] ?? '' ) && 2 === count( $t->requests ), 'site-wide hourly cap blocks a third user' );

// ---- monthly budget ---------------------------------------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'user_hour' => 100, 'user_day' => 100, 'site_hour' => 100, 'site_day' => 100, 'monthly_cost_cap' => 1.0 ) );
$codes           = array();
for ( $i = 0; $i < 4; $i++ ) {
	$codes[] = sc_flow( $svc, 'create_scene', array( 'brief' => 'hero ' . $i ) )['code'] ?? 'ok';
}
ok( array( 'ok', 'ok', 'budget_exhausted', 'budget_exhausted' ) === $codes, 'monthly budget cap fails closed once it would be exceeded', json_encode( $codes ) );
ok( 2 === count( $t->requests ), 'no request is made past the budget' );
Clock::$offset = 40 * 86400;
$r             = sc_flow( $svc, 'create_scene', array( 'brief' => 'next month' ) );
ok( true === ( $r['ok'] ?? false ), 'a new month starts a new budget' );
Clock::$offset = 0;

list( $svc, $t ) = $fresh( array_merge( $http, array( 'cost_per_request' => 0, 'monthly_cost_cap' => 5 ) ) );
$r               = sc_flow( $svc, 'create_scene', array( 'brief' => 'x' ) );
ok( 'budget_unconfigured' === ( $r['code'] ?? '' ) && 0 === count( $t->requests ), 'a budget with no cost estimate fails closed' );

// ---- input size limits ------------------------------------------------------------------------------------------
list( $svc, $t ) = $fresh( $http + array( 'max_prompt_chars' => 100 ) );
$r               = $svc->ai_preview( 'create_scene', array( 'brief' => str_repeat( 'x', 101 ) ) );
ok( 'input_too_large' === ( $r['code'] ?? '' ), 'prompt over the character limit: refused before any token is issued' );
ok( true === $svc->ai_preview( 'create_scene', array( 'brief' => str_repeat( 'x', 100 ) ) )['ok'], 'prompt at the limit is accepted' );
$r = $svc->ai_preview( 'create_scene', array( 'brief' => array( 'x' ) ) );
ok( 'invalid_input' === ( $r['code'] ?? '' ), 'a non-string prompt is refused' );
$r = $svc->ai_preview( 'create_scene', array( 'brief' => '   ' ) );
ok( 'invalid_input' === ( $r['code'] ?? '' ), 'an empty prompt is refused' );
$r = $svc->ai_preview( 'nope', array( 'brief' => 'x' ) );
ok( 'unknown_operation' === ( $r['code'] ?? '' ), 'an unknown operation is refused' );
ok( 0 === count( $t->requests ) && 0 === sc_net_calls(), 'size-limit failures send nothing' );

$store = new Memory_Store();
$big   = $store->add( 'Big', sc_scene( array( 'layers' => array_fill( 0, 12, array( 'type' => 'text', 'text' => str_repeat( 'w', 590 ) ) ) ) ) );
sc_login( 1, sc_admin_caps( array( $big ) ) );
sc_settings( array( 'max_scene_chars' => 3000 ) );
$r = sc_service( $store )->ai_preview( 'suggest_animation', array( 'scene_id' => $big ) );
ok( 'input_too_large' === ( $r['code'] ?? '' ), 'a scene over the size limit is not sent' );
$r = sc_service( $store )->create_scene( 't', sc_scene( array( 'layers' => array_fill( 0, 12, array( 'type' => 'text', 'text' => str_repeat( 'w', 590 ) ) ) ) ) );
ok( 'input_too_large' === ( $r['code'] ?? '' ) && array() === $store->writes, 'a scene over the size limit is not saved' );

// ---- bounds ------------------------------------------------------------------------------------------------------
$s = Settings::sanitise( array( 'max_output_tokens' => 99999999, 'max_prompt_chars' => -5, 'user_hour' => 'abc', 'monthly_cost_cap' => 'x', 'timeout' => 9999, 'max_response_bytes' => 999999999 ) );
ok( 4000 === $s['max_output_tokens'] && 50 === $s['max_prompt_chars'] && 10 === $s['user_hour'] && 0.0 === $s['monthly_cost_cap'] && 60 === $s['timeout'] && 1000000 === $s['max_response_bytes'], 'settings are clamped to hard bounds', json_encode( $s ) );
sc_settings( array( 'max_output_tokens' => 999999 ) );
ok( 4000 === Settings::all()['max_output_tokens'], 'a tampered stored option is re-clamped on read' );

// ---- write cap ---------------------------------------------------------------------------------------------------
sc_reset();
sc_login( 1, sc_admin_caps() );
sc_settings( array( 'write_hour' => 2 ) );
$store = new Memory_Store();
$svc   = sc_service( $store );
$codes = array();
for ( $i = 0; $i < 3; $i++ ) {
	$codes[] = $svc->create_scene( 'n' . $i, sc_scene() )['code'] ?? 'ok';
}
ok( array( 'ok', 'ok', 'rate_limited' ) === $codes && 2 === count( $store->writes ), 'saves through the add-on are capped per user per hour' );
