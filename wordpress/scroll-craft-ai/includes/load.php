<?php
/**
 * Loads the add-on's classes (no Composer autoloader needed).
 *
 * @package ScrollCraftAI
 */

defined( 'ABSPATH' ) || exit;

$scroll_craft_ai_files = array(
	'class-clock',
	'class-capabilities',
	'class-secrets',
	'class-redactor',
	'class-logger',
	'class-settings',
	'class-core-check',
	'class-url-guard',
	'class-content-guard',
	'interface-ledger',
	'class-db-ledger',
	'class-ledger',
	'class-limits',
	'class-authorisation',
	'interface-provider',
	'class-mock-provider',
	'interface-transport',
	'class-wp-transport',
	'class-http-provider',
	'class-provider-registry',
	'class-prompt',
	'class-patch',
	'interface-scene-store',
	'class-core-store',
	'class-service',
	'class-abilities',
	'class-rest',
	'class-admin',
	'class-plugin',
);
foreach ( $scroll_craft_ai_files as $scroll_craft_ai_file ) {
	require_once __DIR__ . '/' . $scroll_craft_ai_file . '.php';
}
unset( $scroll_craft_ai_files, $scroll_craft_ai_file );
