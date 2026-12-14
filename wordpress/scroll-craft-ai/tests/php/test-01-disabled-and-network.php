<?php
/**
 * Disabled by default, nothing registered, and ZERO outbound calls on every disabled or unauthorised path.
 * A stubbed wp_remote_request records any call that reaches the network layer; the REAL Wp_Transport is used here.
 */

use ScrollCraftAI\Abilities;
use ScrollCraftAI\Authorisation;
use ScrollCraftAI\Clock;
use ScrollCraftAI\Plugin;
use ScrollCraftAI\Provider_Registry;
use ScrollCraftAI\Service;
use ScrollCraftAI\Settings;
use ScrollCraftAI\Wp_Transport;

$real = static fn( ?Memory_Store $st = null ) => new Service( $st ?? new Memory_Store(), new Provider_Registry( new Wp_Transport( static fn( $h ) => array( '93.184.216.34' ) ), static fn( $h ) => array( '93.184.216.34' ) ) );
$http = array(
	'provider'         => 'http',
	'endpoint'         => 'https://api.provider-example.com/v1/chat/completions',
	'allowed_hosts'    => array( 'api.provider-example.com' ),
	'model'            => 'm',
	'cost_per_request' => 0.01,
);

// ---- off by default -------------------------------------------------------------------------------------------
ok( false === Settings::defaults()['enabled'], 'the default setting is off' );
ok( false === Settings::enabled(), 'AI is off on a fresh site (no option stored)' );
sc_login( 1, sc_admin_caps( array( 100 ) ) );
Plugin::boot();
ok( ! isset( $GLOBALS['sc_hooks']['rest_api_init'] ), 'disabled: no REST routes hook registered' );
ok( ! isset( $GLOBALS['sc_hooks']['wp_abilities_api_init'] ) && ! isset( $GLOBALS['sc_hooks']['wp_abilities_api_categories_init'] ), 'disabled: no abilities hook registered' );
ok( isset( $GLOBALS['sc_hooks']['admin_menu'] ), 'disabled: the settings screen exists so an administrator can switch it on' );
do_action( 'rest_api_init' );
do_action( 'wp_abilities_api_init' );
ok( array() === $GLOBALS['sc_routes'] && array() === $GLOBALS['sc_abilities'], 'disabled: no route and no ability registered' );

$svc = $real();
foreach ( array(
	'list_scenes'     => fn() => $svc->list_scenes(),
	'get_scene'       => fn() => $svc->get_scene( 100 ),
	'create_scene'    => fn() => $svc->create_scene( 't', sc_scene() ),
	'update_scene'    => fn() => $svc->update_scene( 100, sc_scene() ),
	'validate_scene'  => fn() => $svc->validate_scene( sc_scene() ),
	'list_presets'    => fn() => $svc->list_presets(),
	'save_preset'     => fn() => $svc->save_preset( 'n', '', sc_scene() ),
	'ai_preview'      => fn() => $svc->ai_preview( 'create_scene', array( 'brief' => 'x' ) ),
	'ai_run'          => fn() => $svc->ai_run( 'create_scene', array( 'brief' => 'x' ), str_repeat( 'a', 48 ) ),
) as $name => $call ) {
	$r = $call();
	ok( false === $r['ok'] && 'ai_disabled' === $r['code'], 'disabled: ' . $name . ' fails closed', json_encode( $r ) );
}
ok( 0 === sc_net_calls(), 'disabled: zero outbound calls' );

// A stored option that says enabled, but a kill switch in the environment, still means off.
sc_settings( $http );
putenv( 'SCROLL_CRAFT_AI_API_KEY=sk-test-canary-0123456789' );
putenv( 'SCROLL_CRAFT_AI_DISABLED=1' );
ok( false === Settings::enabled() && true === Settings::kill_switch(), 'kill switch overrides the enabled option' );
$r = $real()->ai_preview( 'create_scene', array( 'brief' => 'x' ) );
ok( 'ai_disabled' === ( $r['code'] ?? '' ) && 0 === sc_net_calls(), 'kill switch: preview refused, zero calls' );
putenv( 'SCROLL_CRAFT_AI_DISABLED' );

// ---- enabled but every precondition missing: still zero calls --------------------------------------------------
putenv( 'SCROLL_CRAFT_AI_API_KEY' );
sc_settings( $http );
$svc = $real();
$r   = $svc->ai_preview( 'create_scene', array( 'brief' => 'a hero' ) );
ok( 'no_credentials' === ( $r['code'] ?? '' ), 'no credentials: preview fails closed', json_encode( $r ) );
$r = $svc->ai_run( 'create_scene', array( 'brief' => 'a hero' ), str_repeat( 'a', 48 ) );
ok( 'no_credentials' === ( $r['code'] ?? '' ), 'no credentials: run fails closed' );
ok( 0 === sc_net_calls(), 'no credentials: zero outbound calls' );

putenv( 'SCROLL_CRAFT_AI_API_KEY=sk-test-canary-0123456789' );
sc_settings( array_merge( $http, array( 'allowed_hosts' => array() ) ) );
$r = $real()->ai_preview( 'create_scene', array( 'brief' => 'a hero' ) );
ok( false === $r['ok'] && 'provider_missing' === $r['code'], 'empty allowlist: nothing may be sent', json_encode( $r ) );
sc_settings( array_merge( $http, array( 'endpoint' => 'http://api.provider-example.com/v1' ) ) );
$r = $real()->ai_preview( 'create_scene', array( 'brief' => 'a hero' ) );
ok( false === $r['ok'], 'plain http endpoint: nothing may be sent' );
ok( 0 === sc_net_calls(), 'bad endpoint: zero outbound calls' );

sc_settings( $http );
$svc    = $real();
$params = array( 'brief' => 'a hero' );
// no token
$r = $svc->ai_run( 'create_scene', $params, '' );
ok( 'authorisation_required' === $r['code'], 'no token: refused' );
// garbage token
$r = $svc->ai_run( 'create_scene', $params, 'zz' );
ok( 'authorisation_required' === $r['code'], 'malformed token: refused' );
$r = $svc->ai_run( 'create_scene', $params, bin2hex( random_bytes( 24 ) ) );
ok( 'authorisation_invalid' === $r['code'], 'unknown token: refused' );
// expired token
$pv = $svc->ai_preview( 'create_scene', $params );
ok( true === $pv['ok'] && 0 === sc_net_calls(), 'preview itself sends nothing' );
Clock::$offset = Authorisation::TTL + 5;
$r             = $svc->ai_run( 'create_scene', $params, $pv['authorisation_token'] );
ok( 'authorisation_invalid' === $r['code'], 'expired token: refused' );
Clock::$offset = 0;
// wrong payload
$pv = $svc->ai_preview( 'create_scene', $params );
$r  = $svc->ai_run( 'create_scene', array( 'brief' => 'a DIFFERENT hero' ), $pv['authorisation_token'] );
ok( 'authorisation_mismatch' === $r['code'], 'token for another payload: refused' );
$r = $svc->ai_run( 'create_scene', $params, $pv['authorisation_token'] );
ok( 'authorisation_invalid' === $r['code'], 'a mismatched attempt burns the token (no retry)' );
// apply flag is part of the payload
$pv = $svc->ai_preview( 'create_scene', $params );
$r  = $svc->ai_run( 'create_scene', $params + array( 'apply' => true ), $pv['authorisation_token'] );
ok( 'authorisation_mismatch' === $r['code'], 'token preview without saving cannot be used to save' );
// other user
$pv = $svc->ai_preview( 'create_scene', $params );
sc_login( 2, sc_admin_caps() );
$r = $svc->ai_run( 'create_scene', $params, $pv['authorisation_token'] );
ok( 'authorisation_mismatch' === $r['code'], 'token of another user: refused' );
sc_login( 1, sc_admin_caps() );
ok( 0 === sc_net_calls(), 'every authorisation failure: zero outbound calls' );

// missing capability
sc_login( 3, array( 'edit_posts' => true ) );
$r = $svc->ai_preview( 'create_scene', $params );
ok( 'forbidden' === $r['code'], 'no add-on capability: preview refused' );
$r = $svc->create_scene( 't', sc_scene() );
ok( 'forbidden' === $r['code'], 'no add-on capability: create refused' );
sc_login( 0, array() );
$r = $svc->list_scenes();
ok( 'forbidden' === $r['code'], 'signed out: refused' );
ok( 0 === sc_net_calls(), 'missing capability: zero outbound calls' );

// ---- the one allowed path reaches the network layer exactly once, through Wp_Transport ---------------------------
sc_login( 1, sc_admin_caps() );
$pv = $svc->ai_preview( 'create_scene', $params );
$r  = $svc->ai_run( 'create_scene', $params, $pv['authorisation_token'] );
ok( 1 === sc_net_calls() && 'wp_remote_request' === $GLOBALS['sc_net'][0][0], 'authorised request: exactly one wp_remote_request call' );
$args = $GLOBALS['sc_net'][0][1][1] ?? array();
ok( 0 === ( $args['redirection'] ?? -1 ) && true === ( $args['reject_unsafe_urls'] ?? false ) && true === ( $args['sslverify'] ?? false ), 'transport never follows redirects, rejects unsafe URLs, verifies TLS' );
ok( ( $args['limit_response_size'] ?? 0 ) > 0 && ( $args['timeout'] ?? 0 ) > 0, 'transport caps response size and sets a timeout' );
ok( false === $r['ok'] && 'provider_error' === $r['code'], 'blocked network is reported as a provider error, nothing saved' );

// ---- the sample provider never touches the network ----------------------------------------------------------------
sc_reset();
sc_login( 1, sc_admin_caps() );
sc_settings();
$store = new Memory_Store();
$svc   = $real( $store );
$r     = sc_flow( $svc, 'create_scene', array( 'brief' => 'A calm product story', 'apply' => true ) );
ok( true === $r['ok'] && 0 === sc_net_calls(), 'mock provider: works with no credentials and makes zero outbound calls', json_encode( $r ) );
