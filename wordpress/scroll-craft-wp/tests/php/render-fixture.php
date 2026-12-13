<?php
/**
 * Render a scene (JSON on stdin) to HTML on stdout, with a media stub that maps
 * attachment IDs to /media/<name> files. Used by the browser tests to exercise
 * the REAL PHP renderer without WordPress.
 *
 * Usage: php render-fixture.php < scene.json
 */

declare( strict_types=1 );

require __DIR__ . '/stubs.php';
require dirname( __DIR__, 2 ) . '/includes/class-scene.php';
require dirname( __DIR__, 2 ) . '/includes/interface-media-source.php';
require dirname( __DIR__, 2 ) . '/includes/class-renderer.php';
require __DIR__ . '/media-stub.php';

$input = json_decode( (string) stream_get_contents( STDIN ), true );
$count = (int) ( $argv[1] ?? 1 );
$m         = new Stub_Media();
$m->images = array( 1 => '/media/background.jpg', 2 => '/media/poster.jpg' );
$m->videos = array( 3 => '/media/scrub-fixture.mp4' );

$out = '';
for ( $i = 0; $i < $count; $i++ ) {
	$r = ScrollCraftWP\Scene::validate( $input );
	if ( ! $r['ok'] ) {
		fwrite( STDERR, wp_json_encode( $r['errors'] ) );
		exit( 1 );
	}
	$out .= "<div class=\"entry-spacer\" style=\"height:40vh\"></div>" . ScrollCraftWP\Renderer::render( $r['scene'], $m );
}
echo $out;
