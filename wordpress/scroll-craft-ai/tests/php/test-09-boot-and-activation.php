<?php
/**
 * The main plugin file, boot decisions, activation and capabilities (core present case; the core-absent and
 * kill-switch cases run in their own PHP processes, see test-11).
 */

use ScrollCraftAI\Capabilities;
use ScrollCraftAI\Core_Check;
use ScrollCraftAI\Plugin;
use ScrollCraftAI\Settings;

// Loading the main file registers one activation hook and one plugins_loaded callback: nothing else, no request.
$GLOBALS['sc_hooks'] = array();
require dirname( __DIR__, 2 ) . '/scroll-craft-ai.php';
ok( array( 'plugins_loaded' ) === array_keys( $GLOBALS['sc_hooks'] ), 'loading the plugin file hooks only plugins_loaded', json_encode( array_keys( $GLOBALS['sc_hooks'] ) ) );
ok( 1 === count( $GLOBALS['sc_activation'] ?? array() ) && 'scroll_craft_ai_activate' === $GLOBALS['sc_activation'][0][1], 'one activation hook' );
ok( '0.5.0-rc.1' === SCROLL_CRAFT_AI_VERSION && '8.2' === SCROLL_CRAFT_AI_MIN_PHP && '6.6' === SCROLL_CRAFT_AI_MIN_WP, 'version and minimums match the core plugin' );
ok( '' === scroll_craft_ai_requirements_error(), 'requirements are met on this PHP' );
preg_match( '/^\s*\*\s*Version:\s*(\S+)/m', (string) file_get_contents( dirname( __DIR__, 2 ) . '/scroll-craft-ai.php' ), $v );
preg_match( '/^Stable tag:\s*(\S+)/m', (string) file_get_contents( dirname( __DIR__, 2 ) . '/readme.txt' ), $rt );
ok( ( $v[1] ?? '' ) === '0.5.0-rc.1' && ( $rt[1] ?? '' ) === '0.5.0-rc.1', 'plugin header and readme.txt both say 0.5.0-rc.1' );
$header = (string) file_get_contents( dirname( __DIR__, 2 ) . '/scroll-craft-ai.php' );
ok( str_contains( $header, 'Text Domain:       scroll-craft-ai' ) && str_contains( $header, 'Requires PHP:      8.2' ) && str_contains( $header, 'Requires at least: 6.6' ), 'header: text domain, PHP and WordPress minimums' );

// Old WordPress: activation refuses and deactivates itself.
$GLOBALS['wp_version'] = '6.5.0';
ok( str_contains( scroll_craft_ai_requirements_error(), 'needs WordPress 6.6' ), 'old WordPress is reported' );
$threw = false;
try {
	scroll_craft_ai_activate();
} catch ( RuntimeException $e ) {
	$threw = true;
}
ok( $threw && ! empty( $GLOBALS['sc_deactivated'] ), 'activation on old WordPress deactivates and stops' );
unset( $GLOBALS['wp_version'], $GLOBALS['sc_deactivated'] );

// Activation: administrator only, no options, no transients, no requests.
$GLOBALS['sc_roles'] = array(
	'administrator' => new Fake_Role(),
	'editor'        => new Fake_Role(),
	'author'        => new Fake_Role(),
);
scroll_craft_ai_activate();
ok( isset( $GLOBALS['sc_roles']['administrator']->caps[ Capabilities::USE ], $GLOBALS['sc_roles']['administrator']->caps[ Capabilities::MANAGE ] ), 'activation grants both capabilities to administrators' );
ok( array() === $GLOBALS['sc_roles']['editor']->caps && array() === $GLOBALS['sc_roles']['author']->caps, 'no other role gets them' );
ok( array() === $GLOBALS['sc_options'] && array() === $GLOBALS['sc_transients'] && 0 === sc_net_calls(), 'activation creates no option or transient and makes no request' );
ok( false === Settings::enabled(), 'still off after activation' );

// Boot with the core present.
ok( true === Core_Check::status()['ok'], 'core detected' );
$GLOBALS['sc_hooks'] = array();
sc_login( 1, sc_admin_caps() );
Plugin::boot();
ok( isset( $GLOBALS['sc_hooks']['admin_menu'] ) && ! isset( $GLOBALS['sc_hooks']['rest_api_init'] ) && ! isset( $GLOBALS['sc_hooks']['admin_notices'] ), 'boot (core present, off): settings page only' );
$GLOBALS['sc_hooks'] = array();
sc_settings();
Plugin::boot();
ok( isset( $GLOBALS['sc_hooks']['rest_api_init'], $GLOBALS['sc_hooks']['wp_abilities_api_init'] ), 'boot (core present, on): REST and abilities registered' );
ok( 0 === sc_net_calls(), 'boot made no request' );

// Capability constants.
ok( 'scroll_craft_ai_use' === Capabilities::USE && 'scroll_craft_ai_manage' === Capabilities::MANAGE, 'capability names' );
