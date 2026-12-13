<?php
/**
 * REST controller for scenes.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Scenes are not public content: they are only meant to be shown through a shortcode or block on a page.
 * WordPress' default REST controller lets anyone list the PUBLISHED posts of any post type that has
 * show_in_rest, even a non-public one. This controller requires the ability to edit posts for every read,
 * so anonymous visitors cannot enumerate scenes (the editor needs REST, and editors are logged in).
 */
final class Scenes_REST_Controller extends \WP_REST_Posts_Controller {

	/**
	 * Reading the collection needs edit_posts.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 * @return true|\WP_Error
	 */
	public function get_items_permissions_check( $request ) {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return new \WP_Error( 'rest_forbidden', __( 'Sorry, you are not allowed to list scenes.', 'scroll-craft-wp' ), array( 'status' => rest_authorization_required_code() ) );
		}
		return parent::get_items_permissions_check( $request );
	}

	/**
	 * Reading one scene needs edit_posts.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 * @return true|\WP_Error
	 */
	public function get_item_permissions_check( $request ) {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return new \WP_Error( 'rest_forbidden', __( 'Sorry, you are not allowed to read scenes.', 'scroll-craft-wp' ), array( 'status' => rest_authorization_required_code() ) );
		}
		return parent::get_item_permissions_check( $request );
	}
}
