<?php
/**
 * Creates Elementor (Free) pages that contain the Scroll Craft shortcode, built the way the Elementor
 * editor stores them (_elementor_data + _elementor_edit_mode). Needs Elementor active and the seed from seed.php.
 * Prints SEED_JSON:{...}. Disposable wp-env only.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( 'local' !== wp_get_environment_type() ) {
	exit( 1 );
}
$found = get_posts( array( 'post_type' => 'scroll_craft_scene', 'post_status' => 'publish', 'meta_key' => '_sc_seed', 'title' => 'Scene pub', 'numberposts' => 1, 'fields' => 'ids' ) );
if ( ! $found ) {
	fwrite( STDERR, "run seed.php first (published seed scene missing)\n" );
	exit( 1 );
}
$scene_id = (int) $found[0];
foreach ( get_posts( array( 'post_type' => 'page', 'meta_key' => '_sc_seed_elementor', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $old ) {
	wp_delete_post( $old, true );
}
$shortcode = static fn( string $id ): array => array(
	'id' => $id, 'elType' => 'widget', 'widgetType' => 'shortcode', 'settings' => array( 'shortcode' => '[scroll_craft id="' . $scene_id . '"]' ), 'elements' => array(),
);
$spacer = static fn( string $id ): array => array( 'id' => $id, 'elType' => 'widget', 'widgetType' => 'spacer', 'settings' => array( 'space' => array( 'unit' => 'vh', 'size' => 60 ) ), 'elements' => array() );
$layouts = array(
	// Flexbox container, full width.
	'container_full' => array( array( 'id' => 'c1000001', 'elType' => 'container', 'isInner' => false, 'settings' => array( 'content_width' => 'full' ), 'elements' => array( $spacer( 'w1000001' ), $shortcode( 'w1000002' ), $spacer( 'w1000003' ) ) ) ),
	// Flexbox container, boxed.
	'container_boxed' => array( array( 'id' => 'c2000001', 'elType' => 'container', 'isInner' => false, 'settings' => array( 'content_width' => 'boxed' ), 'elements' => array( $spacer( 'w2000001' ), $shortcode( 'w2000002' ), $spacer( 'w2000003' ) ) ) ),
	// Container with Overflow: Hidden set (a common setting that breaks sticky).
	'container_overflow' => array( array( 'id' => 'c3000001', 'elType' => 'container', 'isInner' => false, 'settings' => array( 'content_width' => 'full', 'overflow' => 'hidden' ), 'elements' => array( $spacer( 'w3000001' ), $shortcode( 'w3000002' ), $spacer( 'w3000003' ) ) ) ),
);
$out = array();
foreach ( $layouts as $name => $data ) {
	$id = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'SC Elementor ' . $name, 'post_author' => 1, 'post_content' => '', 'meta_input' => array( '_sc_seed_elementor' => 1, '_elementor_edit_mode' => 'builder', '_elementor_template_type' => 'wp-page', '_elementor_version' => defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : '0' ) ), true );
	if ( is_wp_error( $id ) ) {
		fwrite( STDERR, $id->get_error_message() . "\n" );
		exit( 1 );
	}
	update_post_meta( $id, '_elementor_data', wp_slash( wp_json_encode( $data ) ) );
	$out[ $name ] = (int) $id;
	if ( 'container_full' === $name ) {
		// Same layout on Elementor's Canvas template (no theme header/footer).
		$cid = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'SC Elementor canvas', 'post_author' => 1, 'post_content' => '', 'page_template' => 'elementor_canvas', 'meta_input' => array( '_sc_seed_elementor' => 1, '_elementor_edit_mode' => 'builder', '_elementor_template_type' => 'wp-page', '_elementor_version' => defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : '0', '_wp_page_template' => 'elementor_canvas' ) ), true );
		update_post_meta( $cid, '_elementor_data', wp_slash( wp_json_encode( $data ) ) );
		$out['canvas'] = (int) $cid;
	}
}
echo "\nSEED_JSON:" . wp_json_encode( $out ) . "\n";
