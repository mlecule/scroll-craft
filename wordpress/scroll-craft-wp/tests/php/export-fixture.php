<?php
/**
 * Build the standalone HTML export of a scene (JSON on stdin) with the REAL exporter and the REAL shipped assets,
 * printing {"html":...,"media":[...],"notes":[...]} as JSON. Used by the browser tests; no WordPress needed.
 * Attachment IDs 1/2/3 stand for background.jpg, poster.jpg and scrub-fixture.mp4.
 */

declare( strict_types=1 );

require __DIR__ . '/stubs.php';
$inc = dirname( __DIR__, 2 ) . '/includes/';
require $inc . 'class-scene.php';
require $inc . 'interface-media-source.php';
require $inc . 'class-renderer.php';
require $inc . 'class-scene-exchange.php';
require $inc . 'class-html-media.php';
require $inc . 'class-html-export.php';

$input = json_decode( (string) stream_get_contents( STDIN ), true );
$r     = ScrollCraftWP\Scene::validate( $input );
if ( ! $r['ok'] ) {
	fwrite( STDERR, wp_json_encode( $r['errors'] ) );
	exit( 1 );
}
$root   = dirname( __DIR__, 2 ) . '/assets/';
$assets = array(
	'engine_js'   => (string) file_get_contents( $root . 'engine/scrollcraft.js' ),
	'engine_css'  => (string) file_get_contents( $root . 'engine/scrollcraft.scoped.css' ),
	'plugin_css'  => (string) file_get_contents( $root . 'scroll-craft-wp.css' ),
	'frontend_js' => (string) file_get_contents( $root . 'frontend.js' ),
);
$names  = array(
	'image' => array( 1 => 'background.jpg', 2 => 'poster.jpg' ),
	'video' => array( 3 => 'scrub-fixture.mp4' ),
);
$out    = ScrollCraftWP\Html_Export::build(
	$r['scene'],
	'Export test',
	$assets,
	static function ( int $id, string $kind ) use ( $names ): ?array {
		return isset( $names[ $kind ][ $id ] ) ? array( 'filename' => $names[ $kind ][ $id ] ) : null;
	},
	'0.3.0'
);
echo wp_json_encode( $out );
