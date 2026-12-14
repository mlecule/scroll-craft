<?php
/**
 * Own-process test: the API key defined as a PHP constant (the documented wp-config.php way).
 */

$canary = 'sk-CONSTCANARY-Qw8Er7Ty6Ui5Op4';
define( 'SCROLL_CRAFT_AI_API_KEY', $canary );
require dirname( __DIR__ ) . '/bootstrap.php';

$lines        = array();
ScrollCraftAI\Logger::$sink = static function ( string $l ) use ( &$lines ) {
	$lines[] = $l;
};
ok( $canary === ScrollCraftAI\Secrets::api_key() && true === ScrollCraftAI\Secrets::status()['constant'] && false === ScrollCraftAI\Secrets::status()['env'], 'the constant is read' );
sc_settings(
	array(
		'provider'         => 'http',
		'endpoint'         => 'https://api.provider-example.com/v1/chat/completions',
		'allowed_hosts'    => array( 'api.provider-example.com' ),
		'model'            => 'm',
		'cost_per_request' => 0.01,
	)
);
sc_login( 1, sc_admin_caps() );
$t = new Fake_Transport();
$t->queue[] = array( 'status' => 401, 'headers' => array(), 'body' => 'bad key ' . $canary );
$t->queue[] = sc_openai_response( array( 'name' => 'T', 'scene' => sc_scene() ) );
$svc        = sc_service( new Memory_Store(), $t );
$a          = sc_flow( $svc, 'create_scene', array( 'brief' => 'x', 'apply' => true ) );
$b          = sc_flow( $svc, 'create_scene', array( 'brief' => 'y', 'apply' => true ) );
ok( false === $a['ok'] && true === $b['ok'], 'one failing and one working request' );
ok( 'Bearer ' . $canary === $t->requests[1]['headers']['authorization'], 'the key reaches the provider in the header' );
ok( ! str_contains( $t->requests[1]['body'], $canary ), 'but never in the body' );
$all = array( $a, $b, $svc->status(), ScrollCraftAI\Admin::render( array() ), $GLOBALS['sc_options'], $GLOBALS['sc_transients'], $lines );
ok( ! sc_contains( $all, $canary ), 'the constant key appears in no output, setting, transient or log' );
ok( str_contains( ScrollCraftAI\Admin::render( array() ), 'Found in constant: yes' ), 'the settings page reports the constant as found' );
sc_finish( 'proc const-secret' );
exit( $GLOBALS['sc_fail'] ? 1 : 0 );
