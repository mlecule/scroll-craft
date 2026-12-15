<?php
/**
 * Plugin Name:       Scroll Craft
 * Plugin URI:        https://github.com/mlecule/scroll-craft
 * Description:       Scroll-driven animated sections for WordPress. Build them with a block and visual controls. No code, no AI, no external services.
 * Version:           1.0.0-rc.2
 * Requires at least: 6.6
 * Requires PHP:      8.2
 * Author:            Scroll Craft contributors
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       scroll-craft-wp
 * Domain Path:       /languages
 *
 * @package ScrollCraftWP
 */

// This file must stay parseable by old PHP versions so the version check below can run.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'SCROLL_CRAFT_WP_VERSION', '1.0.0-rc.2' );
define( 'SCROLL_CRAFT_WP_FILE', __FILE__ );
define( 'SCROLL_CRAFT_WP_DIR', plugin_dir_path( __FILE__ ) );
define( 'SCROLL_CRAFT_WP_URL', plugin_dir_url( __FILE__ ) );
define( 'SCROLL_CRAFT_WP_MIN_PHP', '8.2' );
define( 'SCROLL_CRAFT_WP_MIN_WP', '6.6' );

/**
 * Describe what is missing, or return an empty string if requirements are met.
 *
 * @return string
 */
function scroll_craft_wp_requirements_error() {
	global $wp_version;
	if ( version_compare( PHP_VERSION, SCROLL_CRAFT_WP_MIN_PHP, '<' ) ) {
		/* translators: 1: required PHP version, 2: current PHP version. */
		return sprintf( __( 'Scroll Craft needs PHP %1$s or newer. This site runs PHP %2$s.', 'scroll-craft-wp' ), SCROLL_CRAFT_WP_MIN_PHP, PHP_VERSION );
	}
	if ( version_compare( $wp_version, SCROLL_CRAFT_WP_MIN_WP, '<' ) ) {
		/* translators: 1: required WordPress version, 2: current WordPress version. */
		return sprintf( __( 'Scroll Craft needs WordPress %1$s or newer. This site runs WordPress %2$s.', 'scroll-craft-wp' ), SCROLL_CRAFT_WP_MIN_WP, $wp_version );
	}
	return '';
}

/**
 * Activation: refuse (and stay inactive) when requirements are not met.
 *
 * @return void
 */
function scroll_craft_wp_activate() {
	$error = scroll_craft_wp_requirements_error();
	if ( '' !== $error ) {
		deactivate_plugins( plugin_basename( SCROLL_CRAFT_WP_FILE ) );
		wp_die( esc_html( $error ), esc_html__( 'Plugin could not be activated', 'scroll-craft-wp' ), array( 'back_link' => true ) );
	}
	require_once SCROLL_CRAFT_WP_DIR . 'includes/load.php';
	ScrollCraftWP\Plugin::activate();
}

/**
 * Deactivation: non-destructive.
 *
 * @return void
 */
function scroll_craft_wp_deactivate() {
	if ( '' === scroll_craft_wp_requirements_error() ) {
		require_once SCROLL_CRAFT_WP_DIR . 'includes/load.php';
		ScrollCraftWP\Plugin::deactivate();
	}
}

register_activation_hook( __FILE__, 'scroll_craft_wp_activate' );
register_deactivation_hook( __FILE__, 'scroll_craft_wp_deactivate' );

if ( '' !== scroll_craft_wp_requirements_error() ) {
	add_action(
		'admin_notices',
		static function () {
			echo '<div class="notice notice-error"><p>' . esc_html( scroll_craft_wp_requirements_error() ) . '</p></div>';
		}
	);
	return;
}

require_once SCROLL_CRAFT_WP_DIR . 'includes/load.php';
ScrollCraftWP\Plugin::init();
