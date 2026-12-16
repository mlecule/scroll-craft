<?php
/**
 * Seed (and clean up) the RC4 verification fixtures in the shared Plugin Lab. Synthetic content only.
 *
 *   wp eval-file tests/wp/seed/seed-rc4-acceptance.php            creates the fixtures, prints one JSON line of ids
 *   wp eval-file tests/wp/seed/seed-rc4-acceptance.php cleanup    removes everything it made
 *
 * Everything is tagged with the post meta `_sc_rc4_fixture` (NOT `_sc_widget_demo` / `_sc_lab_demo`, which other seed scripts delete).
 * The scene uses two sample pictures from the plugin's own demo assets, imported once into the Media Library (tagged _sc_demo_asset).
 */

use ScrollCraftWP\Demo_Assets;
use ScrollCraftWP\Library;
use ScrollCraftWP\Scene;

if ( ! defined( 'ABSPATH' ) || 'local' !== wp_get_environment_type() ) {
	exit( 1 );
}
$admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'orderby' => 'ID' ) );
wp_set_current_user( (int) $admins[0]->ID );
$mode = isset( $args[0] ) ? (string) $args[0] : '';

$existing = get_posts(
	array(
		'post_type'   => 'any',
		'post_status' => 'any',
		'numberposts' => -1,
		'meta_key'    => '_sc_rc4_fixture', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
		'fields'      => 'ids',
	)
);
foreach ( $existing as $pid ) {
	wp_delete_post( (int) $pid, true );
}
if ( 'cleanup' === $mode ) {
	echo wp_json_encode( array( 'removed' => count( $existing ) ) ) . "\n";
	return;
}

$a = Demo_Assets::import( 'lake-peyto' );
$b = Demo_Assets::import( 'headphones-dark' );

$input = array(
	'version'    => 5,
	'layout'     => 'free',
	'span'       => 4,
	'align'      => 'left',
	'palette'    => array( 'canvas' => '#0e1116', 'ink' => '#f4efe6', 'accent' => '#e8b04a' ),
	'background' => array( 'type' => 'color', 'overlay' => 0.35 ),
	'layers'     => array(
		array( 'type' => 'image', 'text' => '', 'image' => $a, 'alt' => 'A mountain lake at dawn', 'x' => 74, 'y' => 50, 'w' => 46, 'rot' => 3, 'from' => 0.02, 'effect' => 'reveal', 'direction' => 'left', 'name' => 'Lake picture', 'mobile' => array( 'x' => 50, 'y' => 78, 'w' => 78 ) ),
		array( 'type' => 'heading', 'text' => 'Northbound Lodge', 'x' => 8, 'y' => 30, 'w' => 46, 'anchor' => 'tl', 'from' => 0.05, 'name' => 'Headline', 'color' => '#e8b04a', 'mobile' => array( 'x' => 50, 'y' => 20, 'w' => 88, 'textSize' => 0.8, 'anchor' => 'tc' ) ),
		array( 'type' => 'text', 'text' => 'Eleven rooms, one fire, and a lake that is never the same colour twice.', 'x' => 8, 'y' => 52, 'w' => 36, 'anchor' => 'tl', 'from' => 0.2, 'name' => 'Intro', 'mobile' => array( 'x' => 50, 'y' => 34, 'w' => 86, 'anchor' => 'tc' ) ),
		array( 'type' => 'stat', 'text' => 'nights hosted last year', 'value' => 4200, 'suffix' => '+', 'x' => 8, 'y' => 78, 'w' => 30, 'anchor' => 'tl', 'from' => 0.35, 'name' => 'Counter', 'mobile' => array( 'x' => 50, 'y' => 48, 'w' => 70, 'anchor' => 'tc' ) ),
		array( 'type' => 'button', 'text' => 'Book a room', 'url' => '/book', 'x' => 30, 'y' => 90, 'anchor' => 'bc', 'from' => 0.5, 'name' => 'Book button', 'mobile' => array( 'x' => 50, 'y' => 90 ) ),
		array( 'type' => 'image', 'text' => 'Evening on the water', 'image' => $b, 'alt' => 'Headphones on a dark table', 'x' => 90, 'y' => 18, 'w' => 18, 'rot' => -8, 'from' => 0.45, 'name' => 'Small picture', 'mobile' => array( 'x' => 86, 'y' => 7, 'w' => 22 ) ),
	),
);
$r = Scene::validate( $input );
if ( ! $r['ok'] ) {
	fwrite( STDERR, wp_json_encode( $r['errors'] ) . "\n" );
	exit( 1 );
}
$scene_id = Library::create_scene_post( 'SC RC4 custom scene', Scene::to_input( $r['scene'] ) );
wp_update_post( array( 'ID' => $scene_id, 'post_status' => 'publish' ) );
update_post_meta( $scene_id, '_sc_rc4_fixture', '1' );

$page = wp_insert_post(
	array(
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_title'   => 'SC RC4 shortcode page',
		'post_content' => '<!-- wp:shortcode -->[scroll_craft id="' . $scene_id . '"]<!-- /wp:shortcode --><!-- wp:paragraph --><p>After the scene.</p><!-- /wp:paragraph -->',
	)
);
update_post_meta( $page, '_sc_rc4_fixture', '1' );

$el = array(
	array(
		'id'       => 'rc4sec01',
		'elType'   => 'section',
		'settings' => array(),
		'elements' => array(
			array(
				'id'       => 'rc4col01',
				'elType'   => 'column',
				'settings' => array( '_column_size' => 100 ),
				'elements' => array(
					array(
						'id'         => 'rc4wid01',
						'elType'     => 'widget',
						'widgetType' => 'shortcode',
						'settings'   => array( 'shortcode' => '[scroll_craft id="' . $scene_id . '"]' ),
						'elements'   => array(),
					),
				),
			),
		),
	),
);
$epage = wp_insert_post(
	array(
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_title'   => 'SC RC4 Elementor page',
		'post_content' => '',
	)
);
update_post_meta( $epage, '_elementor_edit_mode', 'builder' );
update_post_meta( $epage, '_elementor_template_type', 'wp-page' );
update_post_meta( $epage, '_elementor_version', defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : '3.0.0' );
update_post_meta( $epage, '_elementor_data', wp_slash( wp_json_encode( $el ) ) );
update_post_meta( $epage, '_sc_rc4_fixture', '1' );

echo wp_json_encode(
	array(
		'scene'         => $scene_id,
		'page'          => $page,
		'elementorPage' => $epage,
		'pageUrl'       => get_permalink( $page ),
		'elementorUrl'  => get_permalink( $epage ),
	)
) . "\n";
