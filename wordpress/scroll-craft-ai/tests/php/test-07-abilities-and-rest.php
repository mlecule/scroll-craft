<?php
/**
 * Abilities API registration, permission callbacks, REST routes and permissions.
 */

use ScrollCraftAI\Abilities;
use ScrollCraftAI\Plugin;
use ScrollCraftAI\Rest;
use ScrollCraftAI\Service;

$canary = 'sk-CANARY-abilities-0123456789abcdef';
putenv( 'SCROLL_CRAFT_AI_API_KEY=' . $canary );
sc_settings();
Plugin::boot();
do_action( 'wp_abilities_api_categories_init' );
do_action( 'wp_abilities_api_init' );
do_action( 'rest_api_init' );

// ---- registration ----------------------------------------------------------------------------------------------
$want = array( 'list-scenes', 'get-scene', 'validate-scene', 'create-scene', 'update-scene', 'suggest-animation', 'list-presets', 'generate-preset' );
ok( isset( $GLOBALS['sc_categories']['scroll-craft'] ), 'the ability category is registered' );
ok( count( $GLOBALS['sc_abilities'] ) === count( $want ), 'exactly the eight abilities are registered' );
foreach ( $want as $w ) {
	$a = $GLOBALS['sc_abilities'][ 'scroll-craft/' . $w ] ?? null;
	ok( null !== $a, 'ability registered: scroll-craft/' . $w );
	if ( null === $a ) {
		continue;
	}
	ok( 'scroll-craft' === $a['category'] && is_array( $a['input_schema'] ) && is_array( $a['output_schema'] ) && is_callable( $a['execute_callback'] ) && is_callable( $a['permission_callback'] ), 'ability has category, schemas and callbacks: ' . $w );
	ok( true === ( $a['meta']['mcp']['public'] ?? false ) && true === ( $a['meta']['show_in_rest'] ?? false ), 'ability is exposed to MCP and REST: ' . $w );
	ok( 'object' === $a['input_schema']['type'] && false === $a['input_schema']['additionalProperties'], 'ability input schema is a closed object: ' . $w );
	ok( false === $a['meta']['annotations']['destructive'], 'no ability is marked destructive: ' . $w );
}
ok( true === $GLOBALS['sc_abilities']['scroll-craft/list-scenes']['meta']['annotations']['readonly'] && false === $GLOBALS['sc_abilities']['scroll-craft/create-scene']['meta']['annotations']['readonly'], 'read-only annotations are accurate' );
ok( ! function_exists( 'wp_register_ability_never_defined' ), 'sanity' );

// ---- permission callbacks ----------------------------------------------------------------------------------------
$store = new Memory_Store();
$mine  = $store->add( 'Mine', sc_scene() );
$other = $store->add( 'Other', sc_scene() );
$perm  = static function ( string $name, array $input = array() ) {
	return $GLOBALS['sc_abilities'][ 'scroll-craft/' . $name ]['permission_callback']( $input );
};
$inputs = array(
	'list-scenes'       => array(),
	'get-scene'         => array( 'id' => $mine ),
	'validate-scene'    => array( 'scene' => sc_scene() ),
	'create-scene'      => array( 'scene' => sc_scene() ),
	'update-scene'      => array( 'id' => $mine, 'scene' => sc_scene() ),
	'suggest-animation' => array( 'scene_id' => $mine, 'authorisation_token' => 'x' ),
	'list-presets'      => array(),
	'generate-preset'   => array( 'name' => 'n', 'scene' => sc_scene() ),
);
sc_login( 0, array() );
foreach ( $inputs as $n => $in ) {
	ok( false === $perm( $n, $in ), 'signed out: denied: ' . $n );
}
sc_login( 5, array( 'edit_posts' => true, 'edit_post:' . $mine => true ) );
foreach ( $inputs as $n => $in ) {
	ok( false === $perm( $n, $in ), 'no scroll_craft_ai_use capability: denied: ' . $n );
}
sc_login( 6, array( 'scroll_craft_ai_use' => true ) );
foreach ( array( 'create-scene', 'list-presets', 'generate-preset', 'get-scene', 'update-scene', 'suggest-animation' ) as $n ) {
	ok( false === $perm( $n, $inputs[ $n ] ), 'capability but no edit rights: denied: ' . $n );
}
ok( true === $perm( 'list-scenes' ) && true === $perm( 'validate-scene', $inputs['validate-scene'] ), 'capability alone is enough for the read-only checks' );
sc_login( 7, array( 'scroll_craft_ai_use' => true, 'edit_posts' => true, 'edit_post:' . $mine => true ) );
foreach ( $inputs as $n => $in ) {
	ok( true === $perm( $n, $in ), 'allowed for a user with the capability and rights on this scene: ' . $n );
}
ok( false === $perm( 'update-scene', array( 'id' => $other, 'scene' => sc_scene() ) ) && false === $perm( 'get-scene', array( 'id' => $other ) ) && false === $perm( 'suggest-animation', array( 'scene_id' => $other ) ), 'per-object check: another person\'s scene is denied' );
ok( false === $perm( 'update-scene', array( 'scene' => sc_scene() ) ) && false === $perm( 'get-scene', array( 'id' => 'abc' ) ), 'a missing or non-numeric scene ID is denied' );
sc_login( 8, array( 'scroll_craft_ai_use' => true, 'edit_posts' => true ) );
ok( true === $perm( 'create-scene', $inputs['create-scene'] ), 'creating needs edit_posts (not a specific scene)' );

// Switching the feature off turns every permission off.
sc_login( 7, sc_admin_caps( array( $mine ) ) );
ok( true === $perm( 'list-scenes' ), 'admin: allowed while enabled' );
sc_settings( array( 'enabled' => false ) );
ok( false === $perm( 'list-scenes' ) && false === $perm( 'create-scene', $inputs['create-scene'] ), 'disabled: every permission callback denies' );
sc_settings();

// ---- executing abilities (through the same Service) ------------------------------------------------------------------
// Execution uses Service::instance() (core store), which needs WordPress; test the conversion and the service wiring here.
$svc = sc_service( $store );
$r   = Abilities::to_result( $svc->create_scene( 'x', sc_scene() ) );
ok( is_array( $r ) && isset( $r['id'] ) && ! isset( $r['ok'] ), 'ability success result is the payload without the ok flag' );
$r = Abilities::to_result( $svc->create_scene( 'x', array( 'version' => 2, 'layers' => 'nope' ) ) );
ok( $r instanceof WP_Error && 'invalid_scene' === $r->get_error_code() && ! empty( $r->get_error_data()['errors'] ), 'ability failure is a WP_Error with the validator errors' );
$r = Abilities::execute( 'suggest_animation', array( 'scene_id' => 0 ) );
ok( $r instanceof WP_Error, 'suggest-animation without a usable scene cannot run' );
$r = $svc->ai_run( 'suggest_animation', array( 'scene_id' => $mine ), '' );
ok( 'authorisation_required' === $r['code'], 'suggest-animation without an authorisation token cannot run' );
ok( 0 === sc_net_calls(), 'abilities made no outbound call' );

// ---- REST ---------------------------------------------------------------------------------------------------------------
$routes = array();
foreach ( $GLOBALS['sc_routes'] as $r ) {
	$routes[ $r[0] . $r[1] . ' ' . $r[2]['methods'] ] = $r[2];
	ok( 'scroll-craft-ai/v1' === $r[0] && is_callable( $r[2]['permission_callback'] ) && is_callable( $r[2]['callback'] ), 'route has a namespace, callback and permission callback: ' . $r[1] );
}
ok( count( $GLOBALS['sc_routes'] ) >= 10, 'the REST routes are registered' );
foreach ( $GLOBALS['sc_routes'] as $r ) {
	$cb = $r[2]['permission_callback'];
	sc_login( 0, array() );
	$req = new WP_REST_Request( array( 'id' => $mine ), array() );
	ok( $cb( $req ) instanceof WP_Error, 'REST signed out: denied: ' . $r[1] );
	sc_login( 5, array( 'edit_posts' => true, 'edit_post:' . $mine => true ) );
	ok( $cb( $req ) instanceof WP_Error, 'REST without the capability: denied: ' . $r[1] );
}
sc_login( 7, array( 'scroll_craft_ai_use' => true, 'edit_posts' => true, 'edit_post:' . $mine => true ) );
$scene_route = null;
foreach ( $GLOBALS['sc_routes'] as $r ) {
	if ( '/scenes/(?P<id>\d+)' === $r[1] ) {
		$scene_route = $r[2]['permission_callback'];
	}
}
ok( true === $scene_route( new WP_REST_Request( array( 'id' => $mine ) ) ), 'REST: own scene allowed' );
$denied = $scene_route( new WP_REST_Request( array( 'id' => $other ) ) );
ok( $denied instanceof WP_Error && 403 === $denied->get_error_data()['status'], 'REST: another scene denied with 403' );
$denied = $scene_route( new WP_REST_Request( array( 'id' => 'x' ) ) );
ok( $denied instanceof WP_Error, 'REST: a bad ID is denied' );

// Preview needs a browser session (REST nonce); an automated client cannot authorise itself.
sc_login( 7, sc_admin_caps( array( $mine ) ) );
$body = array( 'operation' => 'create_scene', 'params' => array( 'brief' => 'a hero' ) );
$r    = Rest::ai_preview( new WP_REST_Request( $body, array() ) );
ok( $r instanceof WP_Error && 'scroll_craft_ai_nonce_required' === $r->get_error_code(), 'REST preview without a nonce: refused (no token issued)' );
$r = Rest::ai_preview( new WP_REST_Request( $body, array( 'X-WP-Nonce' => 'forged' ) ) );
ok( $r instanceof WP_Error, 'REST preview with a forged nonce: refused' );
ok( array() === array_filter( array_keys( $GLOBALS['sc_transients'] ), static fn( $k ) => str_contains( $k, 'auth_' ) ), 'no authorisation token was stored for the refused previews' );
$r = Rest::ai_run( new WP_REST_Request( $body + array( 'authorisation_token' => '' ), array() ) );
ok( $r instanceof WP_Error && 403 === $r->get_error_data()['status'], 'REST run without a token: 403' );

// Status mapping and secrecy.
ok( 429 === Rest::status_for( 'rate_limited' ) && 429 === Rest::status_for( 'budget_exhausted' ) && 404 === Rest::status_for( 'not_found' ) && 403 === Rest::status_for( 'authorisation_invalid' ) && 422 === Rest::status_for( 'unsafe_output' ) && 413 === Rest::status_for( 'input_too_large' ), 'failure codes map to sensible HTTP statuses' );
$out = array(
	Rest::respond( Service::fail( 'provider_error', 'oops ' . $canary ) ),
	Rest::respond( $svc->status() + array( 'ok' => true ) ),
	Rest::respond( array( 'ok' => true, 'scenes' => array() ), 201 ),
);
ok( 201 === $out[2]->status && ! sc_contains( $out, $canary ), 'REST responses never contain the key' );

// ---- the whole round trip through REST (preview then run) with the mock provider -------------------------------------
$svc2 = sc_service( $store );
$pv   = $svc2->ai_preview( 'create_scene', array( 'brief' => 'Hero for a bakery' ) );
$run  = $svc2->ai_run( 'create_scene', array( 'brief' => 'Hero for a bakery' ), $pv['authorisation_token'] );
ok( true === $run['ok'], 'round trip works with the mock provider' );
$again = $svc2->ai_run( 'create_scene', array( 'brief' => 'Hero for a bakery' ), $pv['authorisation_token'] );
ok( 'authorisation_invalid' === $again['code'], 'the token cannot be used twice' );
