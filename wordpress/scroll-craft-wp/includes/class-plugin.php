<?php
/**
 * Plugin bootstrap.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Wires the plugin's pieces to WordPress.
 */
final class Plugin {

	public const OPTION_VERSION = 'scroll_craft_wp_version';
	public const NOTICE         = 'scroll_craft_wp_activated';

	/**
	 * Hook everything up.
	 */
	public static function init(): void {
		add_action( 'init', array( self::class, 'on_init' ) );
		Elementor::init();
		Library_REST::init();
		Admin::init();
		Welcome::init();
		Studio::init();
		add_action( 'wp_enqueue_scripts', array( Assets::class, 'maybe_enqueue_for_request' ) );
		add_action( 'admin_notices', array( self::class, 'activation_notice' ) );
	}

	/**
	 * Register post type, shortcode, block and asset handles.
	 */
	public static function on_init(): void {
		Assets::register();
		Scenes::register();
		Presets::register();
		Block::register();
	}

	/**
	 * Run on activation. Only touches this plugin's own option and transient.
	 */
	public static function activate(): void {
		update_option( self::OPTION_VERSION, SCROLL_CRAFT_WP_VERSION, false );
		set_transient( self::NOTICE, 1, 5 * MINUTE_IN_SECONDS );
		set_transient( Studio::REDIRECT, 1, 5 * MINUTE_IN_SECONDS );
	}

	/**
	 * Run on deactivation. Non-destructive: scenes, pages and settings are kept.
	 */
	public static function deactivate(): void {
		delete_transient( self::NOTICE );
		delete_transient( Studio::REDIRECT );
	}

	/**
	 * One-time "how to start" notice after activation.
	 */
	public static function activation_notice(): void {
		if ( ! get_transient( self::NOTICE ) || ! current_user_can( 'edit_posts' ) ) {
			return;
		}
		delete_transient( self::NOTICE );
		echo '<div class="notice notice-success is-dismissible"><p><strong>' . esc_html__( 'Scroll Craft is ready.', 'scroll-craft-wp' ) . '</strong> ' .
			esc_html__( 'Make your first scroll animation in about two minutes. No code and no experience needed.', 'scroll-craft-wp' ) . '</p><p>' .
			'<a class="button button-primary" href="' . esc_url( Studio::url( Studio::PAGE_TEMPLATES ) ) . '">' . esc_html__( 'Create your first animation', 'scroll-craft-wp' ) . '</a> ' .
			'<a class="button" href="' . esc_url( Studio::url( Welcome::PAGE ) ) . '">' . esc_html__( 'Start here', 'scroll-craft-wp' ) . '</a>' .
			'</p></div>';
	}
}
