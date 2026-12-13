<?php
/**
 * Seeds content for the real-WordPress tests. Run with:
 *   wp eval-file wp-content/sc/seed/seed.php
 * Prints one JSON object of ids/URLs on the last line. Idempotent: it deletes what it made before.
 * Runs only in the disposable wp-env containers. Never run against a real site.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( 'local' !== wp_get_environment_type() ) {
	fwrite( STDERR, "refusing to seed: not a local environment\n" );
	exit( 1 );
}

$scene = static function ( string $label ): array {
	return array(
		'version' => 1,
		'title'   => $label,
		'span'    => 3,
		'layers'  => array(
			array( 'type' => 'heading', 'text' => $label . ' headline', 'effect' => 'kinetic' ),
			array( 'type' => 'text', 'text' => $label . ' body copy' ),
			array( 'type' => 'button', 'text' => 'Go', 'url' => '#after' ),
		),
	);
};
$block = static function ( array $scene ): string {
	return '<!-- wp:scroll-craft/section {"align":"full","scene":' . wp_json_encode( $scene ) . '} /-->';
};
$filler = '<!-- wp:paragraph --><p>Filler paragraph so the page scrolls.</p><!-- /wp:paragraph -->';
$spacer = '<!-- wp:spacer {"height":"60vh"} --><div style="height:60vh" aria-hidden="true" class="wp-block-spacer"></div><!-- /wp:spacer -->';

// Remove earlier seeds.
foreach ( get_posts( array( 'post_type' => array( 'post', 'page', 'scroll_craft_scene' ), 'meta_key' => '_sc_seed', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $old ) {
	wp_delete_post( $old, true );
}

$make = static function ( array $args ): int {
	// wp_insert_post() expects SLASHED data: without wp_slash() WordPress strips the backslashes that escape quotes in the block JSON and corrupts it.
	if ( isset( $args['post_content'] ) ) {
		$args['post_content'] = wp_slash( $args['post_content'] );
	}
	$id = wp_insert_post( array_merge( array( 'post_status' => 'publish', 'post_type' => 'page', 'post_author' => 1, 'meta_input' => array( '_sc_seed' => 1 ) ), $args ), true );
	if ( is_wp_error( $id ) ) {
		fwrite( STDERR, $id->get_error_message() . "\n" );
		exit( 1 );
	}
	return (int) $id;
};

$ids = array();
$ids['plain']   = $make( array( 'post_title' => 'SC Plain', 'post_content' => $filler ) );
$ids['one']     = $make( array( 'post_title' => 'SC One', 'post_content' => $filler . $spacer . $block( $scene( 'One' ) ) . $spacer . '<!-- wp:paragraph {"anchor":"after"} --><p id="after">After</p><!-- /wp:paragraph -->' ) );
$ids['three']   = $make( array( 'post_title' => 'SC Three', 'post_content' => $spacer . $block( $scene( 'Alpha' ) ) . $spacer . $block( $scene( 'Beta' ) ) . $spacer . $block( $scene( 'Gamma' ) ) . $spacer ) );

// Scene (shortcode storage): published, draft, and a page using each.
$ids['scene']       = $make( array( 'post_type' => 'scroll_craft_scene', 'post_title' => 'Scene pub', 'post_content' => $block( $scene( 'Shortcoded' ) ) ) );
$ids['scene_draft'] = $make( array( 'post_type' => 'scroll_craft_scene', 'post_status' => 'draft', 'post_title' => 'Scene draft', 'post_content' => $block( $scene( 'Hidden' ) ) ) );
$ids['shortcode']   = $make( array( 'post_title' => 'SC Shortcode', 'post_content' => $filler . '[scroll_craft id="' . $ids['scene'] . '"]' . $spacer ) );
$ids['shortcode_draft']   = $make( array( 'post_title' => 'SC Shortcode Draft', 'post_content' => '[scroll_craft id="' . $ids['scene_draft'] . '"] [scroll_craft id="999999"] [scroll_craft id="' . $ids['plain'] . '"]' ) );

// Hostile content stored directly in the database (bypassing the editor and REST validation).
$evil_markup = $scene( 'Evil' );
$evil_markup['layers'][0]['text'] = '<script>window.__pwn=1</script><img src=x onerror="window.__pwn=2">';
$evil_url = $scene( 'EvilUrl' );
$evil_url['layers'][2]['url'] = 'javascript:window.__pwn=3';
$evil_extra = $scene( 'EvilExtra' );
$evil_extra['unknown'] = '<script>window.__pwn=4</script>';
$evil_style = $scene( 'EvilStyle' );
$evil_style['palette'] = array( 'accent' => '#fff;background:url(//evil.example/x)' );
$evil_media = $scene( 'EvilMedia' );
$evil_media['background'] = array( 'type' => 'image', 'image' => $ids['plain'] ); // a page ID, not an attachment
$ids['evil'] = array();
foreach ( array( 'markup' => $evil_markup, 'url' => $evil_url, 'extra' => $evil_extra, 'style' => $evil_style, 'media' => $evil_media ) as $k => $s ) {
	$ids['evil'][ $k ] = $make( array( 'post_title' => 'SC Evil ' . $k, 'post_content' => $block( $s ) ) );
}

// Users for permission tests.
foreach ( array( 'sc_subscriber' => 'subscriber', 'sc_contributor' => 'contributor', 'sc_author' => 'author', 'sc_editor' => 'editor' ) as $login => $role ) {
	$user = get_user_by( 'login', $login );
	$uid  = $user ? $user->ID : wp_insert_user( array( 'user_login' => $login, 'user_pass' => wp_generate_password( 24 ), 'user_email' => $login . '@example.test', 'role' => $role ) );
	if ( is_wp_error( $uid ) ) {
		fwrite( STDERR, $uid->get_error_message() . "\n" );
		exit( 1 );
	}
	$pw = WP_Application_Passwords::create_new_application_password( $uid, array( 'name' => 'sc-test-' . wp_generate_password( 6, false ) ) );
	$ids['users'][ $role ] = array( 'id' => $uid, 'login' => $login, 'app_password' => $pw[0] );
}

// Real attachments (Media Library) for the image and video paths.
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';
require_once ABSPATH . 'wp-admin/includes/image.php';
$ids['media'] = array();
foreach ( array( 'poster' => 'poster.jpg', 'video' => 'scrub-fixture.mp4' ) as $k => $f ) {
	$src = WP_CONTENT_DIR . '/sc/media/' . $f;
	if ( ! is_readable( $src ) ) {
		continue;
	}
	$tmp = wp_tempnam( $f );
	copy( $src, $tmp );
	$att = media_handle_sideload( array( 'name' => $f, 'tmp_name' => $tmp ), 0 );
	if ( ! is_wp_error( $att ) ) {
		update_post_meta( $att, '_sc_seed', 1 );
		$ids['media'][ $k ] = $att;
	}
}
if ( isset( $ids['media']['poster'], $ids['media']['video'] ) ) {
	$vscene               = $scene( 'Video' );
	$vscene['background'] = array( 'type' => 'video', 'video' => $ids['media']['video'], 'poster' => $ids['media']['poster'], 'overlay' => 0.4 );
	$ids['video']         = $make( array( 'post_title' => 'SC Video', 'post_content' => $spacer . $block( $vscene ) . $spacer ) );
}

echo "\nSEED_JSON:" . wp_json_encode( $ids ) . "\n";
