<?php
/**
 * Plugin Name:       Scroll Craft AI (optional add-on)
 * Plugin URI:        https://github.com/mlecule/scroll-craft
 * Description:       Optional add-on for Scroll Craft. Off by default. Lets an administrator-approved AI provider or an MCP client suggest, create and edit scenes through the same validation as human input. Sends nothing anywhere until you press Send on a preview.
 * Version:           0.5.0-rc.1
 * Requires at least: 6.6
 * Requires PHP:      8.2
 * Author:            Scroll Craft contributors
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       scroll-craft-ai
 * Domain Path:       /languages
 *
 * @package ScrollCraftAI
 */

// This file must stay parseable by old PHP versions so the version check below can run.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'SCROLL_CRAFT_AI_VERSION', '0.5.0-rc.1' );
define( 'SCROLL_CRAFT_AI_FILE', __FILE__ );
define( 'SCROLL_CRAFT_AI_DIR', plugin_dir_path( __FILE__ ) );
define( 'SCROLL_CRAFT_AI_MIN_PHP', '8.2' );
define( 'SCROLL_CRAFT_AI_MIN_WP', '6.6' );

/**
 * Describe what is missing (PHP or WordPress), or return an empty string.
 *
 * @return string
 */
function scroll_craft_ai_requirements_error() {
	global $wp_version;
	if ( version_compare( PHP_VERSION, SCROLL_CRAFT_AI_MIN_PHP, '<' ) ) {
		/* translators: 1: required PHP version, 2: current PHP version. */
		return sprintf( __( 'Scroll Craft AI needs PHP %1$s or newer. This site runs PHP %2$s.', 'scroll-craft-ai' ), SCROLL_CRAFT_AI_MIN_PHP, PHP_VERSION );
	}
	if ( isset( $wp_version ) && version_compare( $wp_version, SCROLL_CRAFT_AI_MIN_WP, '<' ) ) {
		/* translators: 1: required WordPress version, 2: current WordPress version. */
		return sprintf( __( 'Scroll Craft AI needs WordPress %1$s or newer. This site runs WordPress %2$s.', 'scroll-craft-ai' ), SCROLL_CRAFT_AI_MIN_WP, $wp_version );
	}
	return '';
}

/**
 * Activation: refuse on old PHP/WordPress, otherwise grant the capabilities to administrators.
 * Creates no options, makes no requests, and leaves the feature switched off.
 *
 * @return void
 */
function scroll_craft_ai_activate() {
	$error = scroll_craft_ai_requirements_error();
	if ( '' !== $error ) {
		deactivate_plugins( plugin_basename( SCROLL_CRAFT_AI_FILE ) );
		wp_die( esc_html( $error ), esc_html__( 'Plugin could not be activated', 'scroll-craft-ai' ), array( 'back_link' => true ) );
	}
	require_once SCROLL_CRAFT_AI_DIR . 'includes/load.php';
	ScrollCraftAI\Capabilities::grant_defaults();
}

register_activation_hook( __FILE__, 'scroll_craft_ai_activate' );

if ( '' !== scroll_craft_ai_requirements_error() ) {
	add_action(
		'admin_notices',
		static function () {
			echo '<div class="notice notice-error"><p>' . esc_html( scroll_craft_ai_requirements_error() ) . '</p></div>';
		}
	);
	return;
}

require_once SCROLL_CRAFT_AI_DIR . 'includes/load.php';
// Wait until every plugin is loaded so the core plugin can be detected whatever the load order.
add_action( 'plugins_loaded', array( 'ScrollCraftAI\Plugin', 'boot' ), 20 );
