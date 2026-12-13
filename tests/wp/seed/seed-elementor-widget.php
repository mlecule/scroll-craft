<?php
/**
 * Pages that use the native Scroll Craft Elementor widget, stored the way the Elementor editor stores them.
 *   SC_LAB_MEDIA=<repo>/tests/fixtures/media wp eval-file tests/wp/seed/seed-elementor-widget.php
 * Needs Elementor (Free) and Scroll Craft active. Synthetic content only; creates no users.
 * Idempotent: removes only posts and attachments tagged _sc_widget_demo, never other projects' fixtures.
 * Prints SEED_JSON:{...}. Intended for the shared lab and for disposable wp-env.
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
$P = 'Scroll Craft Widget: ';

foreach ( get_posts( array( 'post_type' => array( 'page', 'attachment' ), 'meta_key' => '_sc_widget_demo', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $old ) {
	wp_delete_post( $old, true );
}

// Media: sideloaded from the fixtures folder so image and video backgrounds are real attachments.
$media = array();
$dir   = getenv( 'SC_LAB_MEDIA' ) ? getenv( 'SC_LAB_MEDIA' ) : WP_CONTENT_DIR . '/sc/media'; // wp-env maps tests/fixtures/media here.
if ( $dir && is_readable( $dir . '/poster.jpg' ) ) {
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	foreach ( array( 'poster' => 'poster.jpg', 'video' => 'scrub-fixture.mp4', 'image' => 'background.jpg' ) as $k => $f ) {
		if ( ! is_readable( $dir . '/' . $f ) ) {
			continue;
		}
		$tmp = wp_tempnam( $f );
		copy( $dir . '/' . $f, $tmp );
		$att = media_handle_sideload( array( 'name' => 'sc-widget-' . $f, 'tmp_name' => $tmp ), 0 );
		if ( ! is_wp_error( $att ) ) {
			update_post_meta( $att, '_sc_widget_demo', 1 );
			$media[ $k ] = (int) $att;
		}
	}
}

$n  = 0;
$id = static function () use ( &$n ): string {
	++$n;
	return substr( md5( 'sc-widget-' . $n ), 0, 8 );
};
$pct    = static fn( int $v ): array => array( 'unit' => '%', 'size' => $v );
$widget = static function ( array $settings = array() ) use ( $id ): array {
	return array( 'id' => $id(), 'elType' => 'widget', 'widgetType' => 'scroll-craft-section', 'settings' => $settings, 'elements' => array() );
};
$spacer = static fn(): array => array( 'id' => $id(), 'elType' => 'widget', 'widgetType' => 'spacer', 'settings' => array( 'space' => array( 'unit' => 'vh', 'size' => 60 ) ), 'elements' => array() );
$heading = static fn( string $t ): array => array( 'id' => $id(), 'elType' => 'widget', 'widgetType' => 'heading', 'settings' => array( 'title' => $t ), 'elements' => array() );
$box    = static fn( array $settings, array $children ): array => array( 'id' => $id(), 'elType' => 'container', 'isInner' => false, 'settings' => $settings, 'elements' => $children );

$layers = static fn( string $label ): array => array(
	array( 'layer_type' => 'heading', 'layer_text' => $label . ' headline', 'heading_level' => '2', 'effect_heading' => 'kinetic', 'appears_at' => $pct( 5 ), '_id' => $id() ),
	array( 'layer_type' => 'text', 'layer_text' => $label . ' body copy', 'effect_text' => 'rise', 'appears_at' => $pct( 25 ), '_id' => $id() ),
	array( 'layer_type' => 'button', 'layer_text' => 'Go', 'button_link' => array( 'url' => '#after' ), 'appears_at' => $pct( 50 ), '_id' => $id() ),
);

$pages = array(
	'defaults'  => array( 'Defaults, full-width container', array( $box( array( 'content_width' => 'full' ), array( $spacer(), $widget(), $spacer(), $heading( 'After' ) ) ) ), array() ),
	'boxed'     => array( 'Boxed container', array( $box( array( 'content_width' => 'boxed' ), array( $spacer(), $widget( array( 'layers' => $layers( 'Boxed' ) ) ), $spacer() ) ) ), array() ),
	'overflow'  => array( 'Container with Overflow Hidden (known sticky breaker)', array( $box( array( 'content_width' => 'full', 'overflow' => 'hidden' ), array( $spacer(), $widget(), $spacer() ) ) ), array() ),
	'canvas'    => array( 'Elementor Canvas', array( $box( array( 'content_width' => 'full' ), array( $spacer(), $widget( array( 'layers' => $layers( 'Canvas' ) ) ), $spacer() ) ) ), array( 'page_template' => 'elementor_canvas' ) ),
	'fullwidth' => array( 'Elementor Full Width template', array( $box( array( 'content_width' => 'full' ), array( $spacer(), $widget( array( 'layers' => $layers( 'Full width' ) ) ), $spacer() ) ) ), array( 'page_template' => 'elementor_header_footer' ) ),
	'multiple'  => array(
		'Three independent widgets',
		array( $box( array( 'content_width' => 'full' ), array(
			$widget( array( 'layers' => $layers( 'First' ), 'color_canvas' => '#102a43', 'scroll_length' => 2 ) ),
			$spacer(),
			$widget( array( 'layers' => $layers( 'Second' ), 'color_canvas' => '#3b1d2a', 'text_position' => 'center', 'scroll_length' => 4, 'scroll_length_tablet' => 3, 'scroll_length_mobile' => 2 ) ),
			$spacer(),
			$widget( array( 'layers' => $layers( 'Third' ), 'color_canvas' => '#1f3d2b', 'text_position' => 'right' ) ),
			$spacer(),
		) ) ),
		array(),
	),
	'responsive' => array( 'Responsive: scroll length 5 / 3 / 1.5', array( $box( array( 'content_width' => 'full' ), array( $spacer(), $widget( array( 'layers' => $layers( 'Responsive' ), 'scroll_length' => 5, 'scroll_length_tablet' => 3, 'scroll_length_mobile' => 1.5 ) ), $spacer() ) ) ), array() ),
);
if ( isset( $media['image'] ) ) {
	$pages['image'] = array( 'Image background', array( $box( array( 'content_width' => 'full' ), array( $spacer(), $widget( array( 'layers' => $layers( 'Image' ), 'bg_type' => 'image', 'bg_image' => array( 'id' => $media['image'], 'url' => wp_get_attachment_url( $media['image'] ) ), 'bg_overlay' => $pct( 40 ) ) ), $spacer() ) ) ), array() );
}
if ( isset( $media['video'] ) ) {
	$pages['video'] = array( 'Video background', array( $box( array( 'content_width' => 'full' ), array( $spacer(), $widget( array( 'layers' => $layers( 'Video' ), 'bg_type' => 'video', 'bg_video' => array( 'id' => $media['video'], 'url' => wp_get_attachment_url( $media['video'] ) ), 'bg_poster' => array( 'id' => $media['poster'] ?? 0, 'url' => '' ), 'bg_overlay' => $pct( 40 ) ) ), $spacer() ) ) ), array() );
}
// A widget with a deliberately broken button link, to show the editor note and prove the page survives.
$pages['badlink'] = array( 'Button without a valid link', array( $box( array( 'content_width' => 'full' ), array( $spacer(), $widget( array( 'layers' => array(
	array( 'layer_type' => 'heading', 'layer_text' => 'Survives a bad link', 'heading_level' => '2', 'effect_heading' => 'rise', 'appears_at' => $pct( 5 ), '_id' => $id() ),
	array( 'layer_type' => 'button', 'layer_text' => 'Bad', 'button_link' => array( 'url' => 'javascript:alert(1)' ), 'appears_at' => $pct( 30 ), '_id' => $id() ),
) ) ), $spacer() ) ) ), array() );

$out = array( 'media' => $media );
foreach ( $pages as $key => $def ) {
	$meta = array( '_sc_widget_demo' => 1, '_elementor_edit_mode' => 'builder', '_elementor_template_type' => 'wp-page', '_elementor_version' => ELEMENTOR_VERSION );
	$args = array_merge(
		array( 'post_type' => 'page', 'post_status' => 'publish', 'post_author' => 1, 'post_title' => $P . $def[0], 'post_content' => '' ),
		$def[2]
	);
	if ( isset( $def[2]['page_template'] ) ) {
		$meta['_wp_page_template'] = $def[2]['page_template'];
	}
	$args['meta_input'] = $meta;
	$pid = wp_insert_post( $args, true );
	if ( is_wp_error( $pid ) ) {
		fwrite( STDERR, $pid->get_error_message() . "\n" );
		exit( 1 );
	}
	update_post_meta( $pid, '_elementor_data', wp_slash( wp_json_encode( $def[1] ) ) );
	$out[ $key ] = (int) $pid;
}
echo "\nSEED_JSON:" . wp_json_encode( $out ) . "\n";
