<?php
/**
 * Saved scenes (custom post type) and the [scroll_craft] shortcode.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Scene storage for the shortcode.
 *
 * Storage mechanism (documented in the README): a "scene" is an ordinary,
 * non-public post of type scroll_craft_scene whose content is exactly one Scroll
 * Craft Section block. Beginners edit it in the normal block editor; there is no
 * second editor to learn. The shortcode [scroll_craft id="123"] looks the post up
 * and renders its block through the same code path as the block itself, so
 * validation, escaping and asset loading are identical. Only PUBLISHED,
 * non-password-protected scenes render for visitors.
 */
final class Scenes {

	public const POST_TYPE = 'scroll_craft_scene';

	/**
	 * Register the post type, shortcode and admin column.
	 */
	public static function register(): void {
		register_post_type(
			self::POST_TYPE,
			array(
				'labels'                => array(
					'name'          => __( 'Scroll Craft scenes', 'scroll-craft-wp' ),
					'singular_name' => __( 'Scene', 'scroll-craft-wp' ),
					'add_new'       => __( 'Add new scene', 'scroll-craft-wp' ),
					'add_new_item'  => __( 'Add new scene', 'scroll-craft-wp' ),
					'edit_item'     => __( 'Edit scene', 'scroll-craft-wp' ),
					'all_items'     => __( 'All scenes', 'scroll-craft-wp' ),
					'menu_name'     => __( 'Scroll Craft', 'scroll-craft-wp' ),
				),
				'description'           => __( 'Reusable scroll animations. Insert one anywhere with its shortcode.', 'scroll-craft-wp' ),
				'public'                => false,
				'publicly_queryable'    => false,
				'exclude_from_search'   => true,
				'show_ui'               => true,
				'show_in_menu'          => true,
				'show_in_nav_menus'     => false,
				'show_in_admin_bar'     => false,
				'show_in_rest'          => true,
				'rest_base'             => 'scroll-craft-scenes',
				'rest_controller_class' => Scenes_REST_Controller::class,
				'menu_icon'             => 'dashicons-images-alt2',
				'menu_position'         => 58,
				'capability_type'       => 'post',
				'map_meta_cap'          => true,
				'supports'              => array( 'title', 'editor', 'revisions' ),
				'has_archive'           => false,
				'rewrite'               => false,
				'query_var'             => false,
				'can_export'            => true,
				'template'              => array( array( 'scroll-craft/section' ) ),
				'template_lock'         => 'all',
			)
		);

		add_shortcode( 'scroll_craft', array( self::class, 'shortcode' ) );
		add_filter( 'manage_' . self::POST_TYPE . '_posts_columns', array( self::class, 'columns' ) );
		add_action( 'manage_' . self::POST_TYPE . '_posts_custom_column', array( self::class, 'column' ), 10, 2 );
	}

	/**
	 * Add a shortcode column to the list table.
	 *
	 * @param array<string,string> $columns Columns.
	 * @return array<string,string>
	 */
	public static function columns( array $columns ): array {
		$columns['scroll_craft_shortcode'] = __( 'Shortcode', 'scroll-craft-wp' );
		return $columns;
	}

	/**
	 * Print the shortcode column.
	 *
	 * @param string $column  Column key.
	 * @param int    $post_id Post ID.
	 */
	public static function column( string $column, int $post_id ): void {
		if ( 'scroll_craft_shortcode' === $column ) {
			echo '<code>' . esc_html( '[scroll_craft id="' . $post_id . '"]' ) . '</code>';
		}
	}

	/**
	 * Find the first Scroll Craft block in a parsed block tree.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @return array<string,mixed>|null
	 */
	public static function find_block( array $blocks ): ?array {
		foreach ( $blocks as $block ) {
			if ( ( $block['blockName'] ?? '' ) === Block::NAME ) {
				return $block;
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$found = self::find_block( $block['innerBlocks'] );
				if ( null !== $found ) {
					return $found;
				}
			}
		}
		return null;
	}

	/**
	 * A message only people who can edit ever see.
	 *
	 * @param string $message Plain text.
	 * @param bool   $show    Whether the viewer may see it.
	 */
	private static function notice( string $message, bool $show ): string {
		if ( ! $show ) {
			return '';
		}
		return '<div class="scroll-craft__error" role="alert">' . esc_html( $message ) . '</div>';
	}

	/**
	 * [scroll_craft id="123"]
	 *
	 * @param array<string,string>|string $atts Shortcode attributes.
	 */
	public static function shortcode( $atts ): string {
		$atts = shortcode_atts( array( 'id' => '0' ), is_array( $atts ) ? $atts : array(), 'scroll_craft' );
		$id   = absint( $atts['id'] );
		$post = $id > 0 ? get_post( $id ) : null;

		if ( ! ( $post instanceof \WP_Post ) || self::POST_TYPE !== $post->post_type ) {
			/* translators: %s: the id given to the shortcode. */
			return self::notice( sprintf( __( 'Scroll Craft: no scene with id "%s".', 'scroll-craft-wp' ), $atts['id'] ), current_user_can( 'edit_posts' ) );
		}
		$can_edit = current_user_can( 'edit_post', $post->ID );
		if ( 'publish' !== $post->post_status || post_password_required( $post ) ) {
			/* translators: %d: scene id. */
			return self::notice( sprintf( __( 'Scroll Craft: scene %d is not published, so visitors do not see it.', 'scroll-craft-wp' ), $post->ID ), $can_edit );
		}
		$block = self::find_block( parse_blocks( $post->post_content ) );
		if ( null === $block ) {
			/* translators: %d: scene id. */
			return self::notice( sprintf( __( 'Scroll Craft: scene %d has no Scroll Craft section in it.', 'scroll-craft-wp' ), $post->ID ), $can_edit );
		}
		return render_block( $block );
	}
}
