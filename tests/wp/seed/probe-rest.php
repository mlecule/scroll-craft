<?php
/**
 * Diagnostic: which REST controller serves scenes, and what an anonymous request gets. Disposable wp-env only.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
$pt  = get_post_type_object( 'scroll_craft_scene' );
$ctl = $pt ? $pt->get_rest_controller() : null;
wp_set_current_user( 0 );
$res = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/scroll-craft-scenes' ) );
echo 'PROBE:' . wp_json_encode(
	array(
		'configured' => $pt ? $pt->rest_controller_class : null,
		'actual'     => $ctl ? get_class( $ctl ) : null,
		'anon_status' => $res->get_status(),
	)
) . "\n";
