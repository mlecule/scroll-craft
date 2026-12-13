<?php
/**
 * Scroll Craft demo fixtures for the shared WordPress Plugin Lab (wordpress-plugin-lab.local).
 *   wp eval-file tests/wp/seed/seed-lab-demo.php [--media=<dir>]   (env SC_LAB_MEDIA=<dir> also works)
 * Synthetic content only. Idempotent: removes only posts tagged _sc_lab_demo, never touches other projects' fixtures.
 * Unlike tests/wp/seed/seed.php this creates NO users and NO hostile content, so it is safe in the shared lab.
 * Prints SEED_JSON:{...}.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( 'local' !== wp_get_environment_type() ) {
	fwrite( STDERR, "refusing: not a local environment\n" );
	exit( 1 );
}
$P = 'Scroll Craft Demo: ';
$scene = static function ( string $label, array $extra = array() ): array {
	return array_merge( array(
		'version' => 1,
		'title'   => $label,
		'span'    => 3,
		'layers'  => array(
			array( 'type' => 'heading', 'text' => $label . ' headline', 'effect' => 'kinetic' ),
			array( 'type' => 'text', 'text' => $label . ' body copy', 'effect' => 'rise' ),
			array( 'type' => 'button', 'text' => 'Go', 'url' => '#after' ),
		),
	), $extra );
};
$block   = static fn( array $s ): string => '<!-- wp:scroll-craft/section {"align":"full","scene":' . wp_json_encode( $s ) . '} /-->';
$filler  = '<!-- wp:paragraph --><p>Filler paragraph so the page scrolls.</p><!-- /wp:paragraph -->';
$spacer  = '<!-- wp:spacer {"height":"60vh"} --><div style="height:60vh" aria-hidden="true" class="wp-block-spacer"></div><!-- /wp:spacer -->';
$after   = '<!-- wp:paragraph {"anchor":"after"} --><p id="after">After the scene</p><!-- /wp:paragraph -->';

foreach ( get_posts( array( 'post_type' => array( 'page', 'scroll_craft_scene', 'attachment' ), 'meta_key' => '_sc_lab_demo', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $old ) {
	wp_delete_post( $old, true );
}
$make = static function ( array $args ): int {
	if ( isset( $args['post_content'] ) ) {
		$args['post_content'] = wp_slash( $args['post_content'] ); // wp_insert_post() expects slashed data.
	}
	$id = wp_insert_post( array_merge( array( 'post_status' => 'publish', 'post_type' => 'page', 'post_author' => 1, 'meta_input' => array( '_sc_lab_demo' => 1 ) ), $args ), true );
	if ( is_wp_error( $id ) ) {
		fwrite( STDERR, $id->get_error_message() . "\n" );
		exit( 1 );
	}
	return (int) $id;
};

$ids = array();
$ids['plain']  = $make( array( 'post_title' => $P . 'Plain (control)', 'post_content' => $filler ) );
$ids['one']    = $make( array( 'post_title' => $P . 'Single scene', 'post_content' => $filler . $spacer . $block( $scene( 'One' ) ) . $spacer . $after ) );
$ids['three']  = $make( array( 'post_title' => $P . 'Three scenes', 'post_content' => $spacer . $block( $scene( 'Alpha' ) ) . $spacer . $block( $scene( 'Beta' ) ) . $spacer . $block( $scene( 'Gamma' ) ) . $spacer ) );
$ids['effects'] = $make( array( 'post_title' => $P . 'Effects', 'post_content' => $spacer . $block( array(
	'version' => 1, 'title' => 'Effects', 'span' => 4,
	'palette' => array( 'accent' => '#e11d48' ),
	'layers'  => array(
		array( 'type' => 'heading', 'text' => 'Reveal heading', 'effect' => 'reveal' ),
		array( 'type' => 'text', 'text' => 'Reveal text', 'effect' => 'reveal' ),
		array( 'type' => 'button', 'text' => 'Rise button', 'url' => '#after', 'effect' => 'rise' ),
	),
) ) . $spacer . $after ) );
$ids['scene']     = $make( array( 'post_type' => 'scroll_craft_scene', 'post_title' => $P . 'Reusable scene', 'post_content' => $block( $scene( 'Shortcoded' ) ) ) );
$ids['shortcode'] = $make( array( 'post_title' => $P . 'Shortcode', 'post_content' => $filler . '[scroll_craft id="' . $ids['scene'] . '"]' . $spacer ) );

// Media scene, only when fixture media is supplied (tests/fixtures/media).
$dir = getenv( 'SC_LAB_MEDIA' );
if ( $dir && is_readable( $dir . '/poster.jpg' ) && is_readable( $dir . '/scrub-fixture.mp4' ) ) {
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	$m = array();
	foreach ( array( 'poster' => 'poster.jpg', 'video' => 'scrub-fixture.mp4', 'image' => 'background.jpg' ) as $k => $f ) {
		if ( ! is_readable( $dir . '/' . $f ) ) {
			continue;
		}
		$tmp = wp_tempnam( $f );
		copy( $dir . '/' . $f, $tmp );
		$att = media_handle_sideload( array( 'name' => 'sc-lab-' . $f, 'tmp_name' => $tmp ), 0 );
		if ( ! is_wp_error( $att ) ) {
			update_post_meta( $att, '_sc_lab_demo', 1 );
			$m[ $k ] = $att;
		}
	}
	$ids['media'] = $m;
	if ( isset( $m['video'], $m['poster'] ) ) {
		$ids['video'] = $make( array( 'post_title' => $P . 'Video background', 'post_content' => $spacer . $block( $scene( 'Video', array( 'background' => array( 'type' => 'video', 'video' => $m['video'], 'poster' => $m['poster'], 'overlay' => 0.4 ) ) ) ) . $spacer ) );
	}
	if ( isset( $m['image'] ) ) {
		$ids['image'] = $make( array( 'post_title' => $P . 'Image background', 'post_content' => $spacer . $block( $scene( 'Image', array( 'background' => array( 'type' => 'image', 'image' => $m['image'], 'overlay' => 0.3 ) ) ) ) . $spacer ) );
	}
}

// Elementor Free pages (shortcode widget in a Flexbox container), only when Elementor is active.
if ( defined( 'ELEMENTOR_VERSION' ) ) {
	$sc = static fn( string $i ): array => array( 'id' => $i, 'elType' => 'widget', 'widgetType' => 'shortcode', 'settings' => array( 'shortcode' => '[scroll_craft id="' . $ids['scene'] . '"]' ), 'elements' => array() );
	$sp = static fn( string $i ): array => array( 'id' => $i, 'elType' => 'widget', 'widgetType' => 'spacer', 'settings' => array( 'space' => array( 'unit' => 'vh', 'size' => 60 ) ), 'elements' => array() );
	foreach ( array(
		'el_full'     => array( 'Elementor full-width container', array( 'content_width' => 'full' ), array() ),
		'el_boxed'    => array( 'Elementor boxed container', array( 'content_width' => 'boxed' ), array() ),
		'el_overflow' => array( 'Elementor overflow:hidden container (known sticky breaker)', array( 'content_width' => 'full', 'overflow' => 'hidden' ), array() ),
		'el_canvas'   => array( 'Elementor Canvas template', array( 'content_width' => 'full' ), array( 'page_template' => 'elementor_canvas', 'meta_input' => array( '_sc_lab_demo' => 1, '_wp_page_template' => 'elementor_canvas' ) ) ),
	) as $k => $def ) {
		$data = array( array( 'id' => 'c' . substr( md5( $k ), 0, 7 ), 'elType' => 'container', 'isInner' => false, 'settings' => $def[1], 'elements' => array( $sp( 'a' . substr( md5( $k . 1 ), 0, 7 ) ), $sc( 'b' . substr( md5( $k . 2 ), 0, 7 ) ), $sp( 'd' . substr( md5( $k . 3 ), 0, 7 ) ) ) ) );
		$meta = array( '_sc_lab_demo' => 1, '_elementor_edit_mode' => 'builder', '_elementor_template_type' => 'wp-page', '_elementor_version' => ELEMENTOR_VERSION );
		$args = array_merge( array( 'post_title' => $P . $def[0], 'post_content' => '' ), $def[2] );
		$args['meta_input'] = array_merge( $meta, $def[2]['meta_input'] ?? array() );
		$ids[ $k ] = $make( $args );
		update_post_meta( $ids[ $k ], '_elementor_data', wp_slash( wp_json_encode( $data ) ) );
	}
}
foreach ( $ids as $k => $v ) {
	if ( is_int( $v ) ) {
		$ids[ $k ] = array( 'id' => $v, 'url' => get_permalink( $v ) );
	}
}
echo "\nSEED_JSON:" . wp_json_encode( $ids ) . "\n";
