<?php
/**
 * The Scroll Craft Section block (dynamic).
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the block from blocks/section/block.json and renders it on the server.
 * The saved content is only the block comment with its attributes; markup is
 * produced at render time from a validated scene, so a plugin update improves
 * every existing section and a malformed scene can never reach the page.
 */
final class Block {

	public const NAME = 'scroll-craft/section';

	/**
	 * Register the block type and its editor translations.
	 */
	public static function register(): void {
		register_block_type(
			SCROLL_CRAFT_WP_DIR . 'blocks/section',
			array( 'render_callback' => array( self::class, 'render' ) )
		);
		wp_set_script_translations( generate_block_asset_handle( self::NAME, 'editorScript' ), 'scroll-craft-wp' );
	}

	/**
	 * Render callback.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 */
	public static function render( array $attributes ): string {
		$input  = isset( $attributes['scene'] ) && is_array( $attributes['scene'] ) ? $attributes['scene'] : Scene::default_scene();
		$result = Scene::validate( $input );

		if ( ! $result['ok'] ) {
			if ( ! current_user_can( 'edit_posts' ) ) {
				return '';
			}
			$items = '';
			foreach ( $result['errors'] as $e ) {
				$items .= '<li><code>' . esc_html( '' === $e['path'] ? 'scene' : $e['path'] ) . '</code> ' . esc_html( $e['message'] ) . '</li>';
			}
			return '<div class="scroll-craft__error" role="alert"><strong>' . esc_html__( 'Scroll Craft: this section has settings that cannot be used, so it is not shown to visitors.', 'scroll-craft-wp' ) . '</strong><ul>' . $items . '</ul></div>';
		}

		if ( 0 === Renderer::visible_layers( $result['scene'] ) ) {
			if ( ! current_user_can( 'edit_posts' ) ) {
				return '';
			}
			return '<div class="scroll-craft__error" role="alert">' . esc_html__( 'Scroll Craft: every text piece in this section is hidden, so nothing is shown to visitors. Show at least one piece.', 'scroll-craft-wp' ) . '</div>';
		}

		Assets::enqueue();
		return Renderer::render(
			$result['scene'],
			new Media(),
			static function ( array $attrs ): string {
				return get_block_wrapper_attributes( $attrs );
			}
		);
	}
}
