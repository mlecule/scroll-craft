<?php
/**
 * Secrets never appear anywhere: a canary key is planted and every output is searched.
 */

use ScrollCraftAI\Abilities;
use ScrollCraftAI\Admin;
use ScrollCraftAI\Logger;
use ScrollCraftAI\Provider_Registry;
use ScrollCraftAI\Redactor;
use ScrollCraftAI\Rest;
use ScrollCraftAI\Secrets;
use ScrollCraftAI\Service;
use ScrollCraftAI\Settings;

$canary = 'sk-CANARY-Zx9Q7vK2mP4wL8nB3tR6yU1e';
putenv( 'SCROLL_CRAFT_AI_API_KEY=' . $canary );
$lines            = array();
Logger::$sink     = static function ( string $l ) use ( &$lines ) {
	$lines[] = $l;
};
sc_settings(
	array(
		'provider'         => 'http',
		'endpoint'         => 'https://api.provider-example.com/v1/chat/completions',
		'allowed_hosts'    => array( 'api.provider-example.com' ),
		'model'            => 'm',
		'cost_per_request' => 0.01,
		'monthly_cost_cap' => 50,
	)
);
$store = new Memory_Store();
$id    = $store->add( 'S', sc_scene() );
sc_login( 1, sc_admin_caps( array( $id ) ) );

$outputs = array();
$t       = new Fake_Transport();
// The "server" misbehaves in every way it can: echoes the key in an error body, in a header, in model output.
$t->queue[] = array( 'status' => 500, 'headers' => array( 'x-echo' => $canary ), 'body' => 'failure ' . $canary );
$t->queue[] = array( 'error' => 'transport_error' );
$t->queue[] = sc_openai_response( array( 'name' => 'T', 'scene' => sc_scene( array( 'layers' => array( array( 'type' => 'text', 'text' => 'key is ' . $canary ) ) ) ) ) );
$t->queue[] = sc_openai_response( array( 'name' => 'T', 'scene' => sc_scene() ) );
$svc        = sc_service( $store, $t );
for ( $i = 0; $i < 4; $i++ ) {
	$outputs[] = sc_flow( $svc, 'create_scene', array( 'brief' => 'hero ' . $i, 'apply' => true ) );
}
$outputs[] = $svc->status();
$outputs[] = $svc->list_scenes();
$outputs[] = $svc->get_scene( $id );
$outputs[] = $svc->list_presets();
$outputs[] = $svc->ai_preview( 'edit_scene', array( 'scene_id' => $id, 'instruction' => 'make it dark' ) );
$outputs[] = $svc->validate_scene( sc_scene() );

// REST and ability layers.
$outputs[] = Rest::respond( $svc->status() + array( 'ok' => true ) );
$outputs[] = Rest::respond( Service::fail( 'provider_error', 'failed ' . $canary ) );
$outputs[] = Abilities::to_result( Service::fail( 'x', 'oops ' . $canary ) );
$outputs[] = Abilities::definitions();

// Settings screen and stored data.
$html      = Admin::render( array() );
$outputs[] = $html;
$outputs[] = $GLOBALS['sc_options'];
$outputs[] = $GLOBALS['sc_transients'];
$outputs[] = $store->scenes;
$outputs[] = $lines;
$outputs[] = $GLOBALS['sc_hooks'];
$outputs[] = ScrollCraftWP\Scene_Exchange::to_json( ScrollCraftWP\Scene_Exchange::export( ScrollCraftWP\Scene::validate( sc_scene() )['scene'], 'Export test' ) );

$found = array();
foreach ( $outputs as $i => $o ) {
	if ( sc_contains( $o, $canary ) ) {
		$found[] = $i;
	}
}
ok( array() === $found, 'the key appears in no result, REST/ability output, status, settings HTML, option, transient, saved scene, export or log', json_encode( $found ) );
ok( ! str_contains( $html, $canary ) && str_contains( $html, 'Found in environment: yes' ), 'the settings screen says the key was found but never shows it' );
ok( ! str_contains( $html, 'name="api_key"' ) && ! str_contains( $html, 'type="password"' ), 'the settings screen has no key field' );
ok( ! str_contains( (string) json_encode( Settings::defaults() ), 'key' ) || ! array_key_exists( 'api_key', Settings::defaults() ), 'settings have no key field' );
$saved = Settings::sanitise( array( 'api_key' => $canary, 'enabled' => '1', 'model' => $canary ) );
ok( ! array_key_exists( 'api_key', $saved ), 'an api_key in a settings form post is dropped' );
ok( ! empty( $lines ), 'the log was exercised' );

// Redactor.
$k = $canary;
foreach ( array(
	'raw'          => 'a ' . $k . ' b',
	'urlencoded'   => rawurlencode( $k ),
	'json escaped' => substr( json_encode( $k ), 1, -1 ),
	'base64'       => base64_encode( $k ),
	'bearer'       => 'Authorization: Bearer abcdef123456789',
	'sk pattern'   => 'token sk-abcdefghijklmnop1234',
	'api_key=...'  => 'api_key=supersecretvalue123',
) as $label => $text ) {
	$red = Redactor::redact( $text );
	ok( ! str_contains( $red, $k ) && ! str_contains( $red, 'abcdef123456789' ) && ! str_contains( $red, 'abcdefghijklmnop1234' ) && ! str_contains( $red, 'supersecretvalue123' ) && str_contains( $red, '[REDACTED]' ), 'redactor removes: ' . $label, $red );
}
$red = Redactor::redact( array( 'authorization' => 'x', 'nested' => array( 'X-Api-Key' => 'y', 'text' => 'ok ' . $k ), 'n' => 5 ) );
ok( '[REDACTED]' === $red['authorization'] && '[REDACTED]' === $red['nested']['X-Api-Key'] && ! str_contains( $red['nested']['text'], $k ) && 5 === $red['n'], 'redactor handles arrays and sensitive keys' );
ok( 'plain text stays' === Redactor::redact( 'plain text stays' ), 'redactor leaves ordinary text alone' );

// Secrets source.
putenv( 'SCROLL_CRAFT_AI_API_KEY' );
ok( '' === Secrets::api_key() && false === Secrets::status()['found'], 'no env and no constant: no key' );
putenv( 'SCROLL_CRAFT_AI_API_KEY=   ' );
ok( '' === Secrets::api_key(), 'a blank value is no key' );
putenv( 'SCROLL_CRAFT_AI_API_KEY=' . $canary );
ok( $canary === Secrets::api_key() && true === Secrets::status()['env'] && false === Secrets::status()['constant'], 'the environment variable is read' );
ok( ! array_key_exists( 'key', Secrets::status() ) && ! sc_contains( Secrets::status(), $canary ), 'status reports booleans only' );
