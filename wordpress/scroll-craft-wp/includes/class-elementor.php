<?php
/**
 * Elementor integration: category, widget registration and editor assets.
 *
 * Uses only Elementor Free's public APIs (widgets, controls, frontend hooks).
 * Nothing here needs, detects or depends on Elementor Pro or PRO Elements.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the widget only when Elementor is present and new enough.
 */
final class Elementor {

	public const MIN_VERSION = '3.5.0';
	public const CATEGORY    = 'scroll-craft';
	public const HANDLER_JS  = 'scroll-craft-wp-elementor';

	/**
	 * Hook the integration. Safe when Elementor is absent: nothing is added.
	 */
	public static function init(): void {
		// Elementor fires this as soon as its own file loads. Plugins load alphabetically, so Elementor
		// is usually already loaded when this runs, and a late add_action() would never be called.
		if ( did_action( 'elementor/loaded' ) ) {
			self::on_loaded();
			return;
		}
		add_action( 'elementor/loaded', array( self::class, 'on_loaded' ) );
	}

	/**
	 * Elementor is loaded: attach to its registration hooks.
	 */
	public static function on_loaded(): void {
		if ( ! self::is_supported() ) {
			return;
		}
		add_action( 'elementor/elements/categories_registered', array( self::class, 'register_category' ) );
		add_action( 'elementor/widgets/register', array( self::class, 'register_widget' ) );
		add_action( 'elementor/frontend/after_register_scripts', array( self::class, 'register_handler' ) );
	}

	/**
	 * Whether the installed Elementor has the APIs the widget uses.
	 */
	public static function is_supported(): bool {
		return defined( 'ELEMENTOR_VERSION' ) && version_compare( (string) ELEMENTOR_VERSION, self::MIN_VERSION, '>=' );
	}

	/**
	 * Add the "Scroll Craft" group to the widget panel.
	 *
	 * @param \Elementor\Elements_Manager $elements Elements manager.
	 */
	public static function register_category( $elements ): void {
		$elements->add_category(
			self::CATEGORY,
			array(
				'title' => __( 'Scroll Craft', 'scroll-craft-wp' ),
				'icon'  => 'eicon-parallax',
			)
		);
	}

	/**
	 * Register the widget.
	 *
	 * @param \Elementor\Widgets_Manager $widgets Widgets manager.
	 */
	public static function register_widget( $widgets ): void {
		require_once __DIR__ . '/class-elementor-widget.php';
		$widgets->register( new Elementor_Widget() );
	}

	/**
	 * Register the small Elementor handler script (mounts, remounts and cleans up
	 * engine instances). It is enqueued only through the widget's dependencies,
	 * so pages without the widget never load it.
	 */
	public static function register_handler(): void {
		wp_register_script(
			self::HANDLER_JS,
			SCROLL_CRAFT_WP_URL . 'assets/elementor.js',
			array( 'jquery', 'elementor-frontend', Assets::FRONT_JS ),
			Assets::version( 'assets/elementor.js' ),
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);
		wp_localize_script(
			self::HANDLER_JS,
			'ScrollCraftElementor',
			array(
				'i18n' => array(
					'container' => __( 'This section cannot stay pinned while it animates, because the Elementor container around it clips scrolling. Click that container, open Advanced → Layout → Overflow and choose "Default". The text is still readable meanwhile.', 'scroll-craft-wp' ),
					'legacy'    => __( 'This section cannot stay pinned while it animates, because the Elementor section or column around it clips scrolling. Click it, open Advanced → Layout → Overflow and choose "Default".', 'scroll-craft-wp' ),
					/* translators: %s: description of the page element, for example "div.site-content". */
					'theme'     => __( 'This section cannot stay pinned while it animates, because your theme or custom CSS (%s) clips scrolling. Try the "Elementor Full Width" or "Elementor Canvas" page layout in Page Settings, or ask the theme author to set that element\'s overflow to "visible" or "clip".', 'scroll-craft-wp' ),
					'dismiss'   => __( 'Dismiss', 'scroll-craft-wp' ),
				),
			)
		);
	}
}
