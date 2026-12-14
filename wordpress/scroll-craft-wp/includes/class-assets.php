<?php
/**
 * Front-end asset registration and conditional loading.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the engine, its scoped stylesheet and the small front-end script
 * once, and enqueues them only on requests that actually contain a section.
 * Handles are fixed, so two sections (or a block plus a shortcode) never load
 * anything twice: WordPress de-duplicates by handle.
 */
final class Assets {

	public const ENGINE_JS  = 'scroll-craft-wp-engine';
	public const FRONT_JS   = 'scroll-craft-wp-frontend';
	public const ENGINE_CSS = 'scroll-craft-wp-engine-style';
	public const CSS        = 'scroll-craft-wp-style';
	public const TIMELINE   = 'scroll-craft-wp-timeline';
	public const PREVIEW    = 'scroll-craft-wp-preview';

	/**
	 * Whether the inline configuration has been attached this request.
	 *
	 * @var bool
	 */
	private static bool $localized = false;

	/**
	 * Version string that changes whenever the file's contents change.
	 *
	 * @param string $relative Path relative to the plugin directory.
	 */
	public static function version( string $relative ): string {
		$file = SCROLL_CRAFT_WP_DIR . $relative;
		$hash = is_readable( $file ) ? hash_file( 'crc32b', $file ) : false;
		return SCROLL_CRAFT_WP_VERSION . ( $hash ? '-' . $hash : '' );
	}

	/**
	 * Register (do not enqueue) every handle. Cheap and always safe.
	 */
	public static function register(): void {
		$script_args = array(
			'strategy'  => 'defer',
			'in_footer' => true,
		);
		wp_register_script( self::ENGINE_JS, SCROLL_CRAFT_WP_URL . 'assets/engine/scrollcraft.js', array(), self::version( 'assets/engine/scrollcraft.js' ), $script_args );
		wp_register_script( self::FRONT_JS, SCROLL_CRAFT_WP_URL . 'assets/frontend.js', array( self::ENGINE_JS ), self::version( 'assets/frontend.js' ), $script_args );
		wp_register_style( self::ENGINE_CSS, SCROLL_CRAFT_WP_URL . 'assets/engine/scrollcraft.scoped.css', array(), self::version( 'assets/engine/scrollcraft.scoped.css' ) );
		// Editor-only (the visual timeline): registered here so the block and the Elementor panel share one copy.
		// Nothing enqueues these on the front end.
		wp_register_script( self::TIMELINE, SCROLL_CRAFT_WP_URL . 'assets/timeline.js', array(), self::version( 'assets/timeline.js' ), array( 'in_footer' => true ) );
		// The block editor's live preview: a sandboxed frame that runs the real engine (see assets/preview.js).
		wp_register_script( self::PREVIEW, SCROLL_CRAFT_WP_URL . 'assets/preview.js', array(), self::version( 'assets/preview.js' ), array( 'in_footer' => true ) );
		wp_add_inline_script(
			self::PREVIEW,
			'window.ScrollCraftPreviewConfig=' . wp_json_encode(
				array(
					'engineJs'  => SCROLL_CRAFT_WP_URL . 'assets/engine/scrollcraft.js?ver=' . self::version( 'assets/engine/scrollcraft.js' ),
					'engineCss' => SCROLL_CRAFT_WP_URL . 'assets/engine/scrollcraft.scoped.css?ver=' . self::version( 'assets/engine/scrollcraft.scoped.css' ),
					'css'       => SCROLL_CRAFT_WP_URL . 'assets/scroll-craft-wp.css?ver=' . self::version( 'assets/scroll-craft-wp.css' ),
					'inner'     => SCROLL_CRAFT_WP_URL . 'assets/preview-inner.js?ver=' . self::version( 'assets/preview-inner.js' ),
				)
			) . ';',
			'before'
		);
		wp_register_style( self::TIMELINE, SCROLL_CRAFT_WP_URL . 'assets/timeline.css', array(), self::version( 'assets/timeline.css' ) );
		wp_register_style( self::CSS, SCROLL_CRAFT_WP_URL . 'assets/scroll-craft-wp.css', array( self::ENGINE_CSS ), self::version( 'assets/scroll-craft-wp.css' ) );
	}

	/**
	 * Enqueue everything a section needs. Idempotent.
	 */
	public static function enqueue(): void {
		wp_enqueue_style( self::CSS );
		wp_enqueue_script( self::FRONT_JS );

		if ( ! self::$localized ) {
			self::$localized = true;
			wp_localize_script(
				self::FRONT_JS,
				'ScrollCraftWP',
				array(
					// Only people who can edit see diagnostics. Visitors never do.
					'diagnostics' => current_user_can( 'edit_posts' ),
					'i18n'        => array(
						/* translators: %s: description of the page element, for example "div.site-content". */
						'stickyBlocked' => __( 'Scroll Craft: this section cannot stay pinned while it animates, because a parent element (%s) clips scrolling. Ask your theme or page builder to set that element\'s overflow to "visible" (or "clip"). The text is still readable. Only visitors who can edit this page see this message.', 'scroll-craft-wp' ),
						'dismiss'       => __( 'Dismiss', 'scroll-craft-wp' ),
					),
				)
			);
		}
	}

	/**
	 * Enqueue early (so styles print in <head>) on singular pages whose content
	 * contains the block or the shortcode. Anything this misses (a section in a
	 * widget, template or pattern) is enqueued when it renders.
	 */
	public static function maybe_enqueue_for_request(): void {
		if ( ! is_singular() ) {
			return;
		}
		$post = get_queried_object();
		if ( ! ( $post instanceof \WP_Post ) ) {
			return;
		}
		if ( has_block( 'scroll-craft/section', $post ) || has_shortcode( $post->post_content, 'scroll_craft' ) ) {
			self::enqueue();
		}
	}
}
