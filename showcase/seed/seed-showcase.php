<?php
/**
 * Scroll Craft product showcase for the shared WordPress Plugin Lab.
 *   SC_SHOWCASE_ASSETS=<repo>/showcase/assets wp eval-file showcase/seed/seed-showcase.php
 * Needs Elementor (Free), Hello Elementor and Scroll Craft active. Synthetic/fictional content only; creates no users.
 * Idempotent: removes only pages tagged _sc_showcase (never the regression fixtures tagged _sc_widget_demo / _sc_lab_demo) and
 * re-uses media already imported (tagged _sc_showcase_asset). Prints SHOWCASE_JSON:{...}.
 * Animations use only the Scroll Craft widget's own settings. No custom JavaScript.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( 'local' !== wp_get_environment_type() ) {
	fwrite( STDERR, "refusing: not a local environment\n" );
	exit( 1 );
}
if ( ! defined( 'ELEMENTOR_VERSION' ) || ! defined( 'SCROLL_CRAFT_WP_VERSION' ) ) {
	fwrite( STDERR, "Elementor and Scroll Craft must be active\n" );
	exit( 1 );
}
require_once __DIR__ . '/lib.php';
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';
require_once ABSPATH . 'wp-admin/includes/image.php';

$only   = getenv( 'SC_SHOWCASE_ONLY' ) ? explode( ',', getenv( 'SC_SHOWCASE_ONLY' ) ) : array(); // e.g. "auto,arch" to rebuild some pages only.
$assets = getenv( 'SC_SHOWCASE_ASSETS' ) ? getenv( 'SC_SHOWCASE_ASSETS' ) : dirname( __DIR__ ) . '/assets';

// Media.
$media = require __DIR__ . '/media.php';
foreach ( $media['photos'] as $key => $alt ) {
	SCS::import( $assets, 'photos/' . $key . '.jpg', $key, $alt );
}
foreach ( $media['videos'] as $key => $pair ) {
	SCS::import( $assets, $pair[0], $key );
	SCS::import( $assets, $pair[1], $key . '-poster' );
}

// Pages: each file returns array( key => array( title, slug, parent_key, order, excerpt, build => callable ) ) in dependency order.
$defs = array();
foreach ( array( 'pages-lab.php', 'pages-auto.php', 'pages-arch.php', 'pages-adventure.php', 'pages-tech.php', 'pages-fitness.php', 'pages-hotel.php' ) as $f ) {
	if ( is_readable( __DIR__ . '/' . $f ) ) {
		$defs = array_merge( $defs, require __DIR__ . '/' . $f );
	}
}
// Remove previous showcase pages (only ours).
foreach ( get_posts( array( 'post_type' => 'page', 'meta_key' => '_sc_showcase', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $old ) {
	$k = get_post_meta( $old, '_sc_showcase', true );
	if ( ! $only || in_array( $k, $only, true ) ) {
		wp_delete_post( $old, true );
	}
}
$ids = array();
foreach ( get_posts( array( 'post_type' => 'page', 'meta_key' => '_sc_showcase', 'post_status' => 'any', 'numberposts' => -1 ) ) as $kept ) {
	$ids[ get_post_meta( $kept->ID, '_sc_showcase', true ) ] = (int) $kept->ID;
}
foreach ( $defs as $key => $d ) {
	if ( $only && ! in_array( $key, $only, true ) ) {
		continue;
	}
	$parent = isset( $d['parent'] ) ? ( $ids[ $d['parent'] ] ?? 0 ) : 0;
	$ids[ $key ] = SCS::page( array(
		'key'      => $key,
		'title'    => $d['title'],
		'slug'     => $d['slug'],
		'parent'   => $parent,
		'order'    => $d['order'] ?? 0,
		'excerpt'  => $d['excerpt'] ?? '',
		'template' => $d['template'] ?? 'elementor_header_footer',
		'content'  => ( $d['build'] )( $ids ),
	) );
}
if ( class_exists( '\Elementor\Plugin' ) ) {
	\Elementor\Plugin::$instance->files_manager->clear_cache();
}
echo "\nSHOWCASE_JSON:" . wp_json_encode( $ids ) . "\n";
