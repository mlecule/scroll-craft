<?php
/**
 * Limits and rules of the scene validator and the importer that the original PHP suite did not pin
 * (found by mutation testing, docs/MUTATION-TESTING.md). Literal numbers on purpose: the existing tests
 * compare against the class constants, so changing a constant could never fail them.
 *
 * SIMULATED (no WordPress). wp_json_encode() mirrors WordPress: invalid UTF-8 is converted, not fatal.
 * Usage: php tests/mutation-guards/scene-guards.php [path to wordpress/scroll-craft-wp]
 */
declare( strict_types=1 );

$plugin = rtrim( $argv[1] ?? dirname( __DIR__, 2 ) . '/wordpress/scroll-craft-wp', '/\\' );
require __DIR__ . '/bootstrap.php';
require_once $plugin . '/includes/class-scene.php';
require_once $plugin . '/includes/class-scene-exchange.php';

use ScrollCraftWP\Scene;
use ScrollCraftWP\Scene_Exchange;

function env( array $over = array() ): array {
	return array_replace_recursive(
		array(
			'format'           => 'scroll-craft-scene',
			'exchange_version' => 1,
			'name'             => 'Demo',
			'scene'            => array( 'version' => 2, 'layers' => array( array( 'type' => 'heading', 'text' => 'Hi' ) ) ),
			'media'            => array(),
		),
		$over
	);
}
function codes( array $r ): array {
	return array_map( static fn( $e ) => $e['path'] . '|' . $e['code'], $r['errors'] );
}
function media( string $filename, string $mime = 'image/png', string $kind = 'image', string $role = 'background.image' ): array {
	return env( array( 'media' => array( array( 'role' => $role, 'kind' => $kind, 'filename' => $filename, 'mime' => $mime ) ) ) );
}

// --- scene validator ---------------------------------------------------------------------------------------------
$layer = static fn( array $l ): array => array( 'version' => 2, 'layers' => array( $l ) );
$ok    = Scene::validate( $layer( array( 'type' => 'button', 'text' => 'Go', 'url' => 'https://example.com/' . str_repeat( 'a', 2000 ) ) ) );
check( true === $ok['ok'], 'a 2,020 character link is accepted (below the 2,048 limit)' );
$long = Scene::validate( $layer( array( 'type' => 'button', 'text' => 'Go', 'url' => 'https://example.com/' . str_repeat( 'a', 2100 ) ) ) );
check( false === $long['ok'] && in_array( 'layers[0].url|length', codes( $long ), true ), 'a 2,120 character link is refused with a length error: ' . json_encode( codes( $long ) ) );

$bad = Scene::validate( $layer( array( 'type' => 'heading', 'text' => "Hi \xFF there" ) ) );
check( false === $bad['ok'], 'text with invalid UTF-8 is refused even though wp_json_encode() would sanitise it: ' . json_encode( codes( $bad ) ) );
check( 20000 === Scene::MAX_JSON_CHARS && 12 === Scene::MAX_LAYERS && 2048 === Scene::URL_MAX, 'documented scene limits are 20,000 characters, 12 layers, 2,048-character links' );

// --- importer limits (literal numbers: 100,000 bytes, depth 12) --------------------------------------------------------
$base = json_encode( env() );
$pad  = static fn( int $total ): string => $base . str_repeat( ' ', $total - strlen( $base ) );
check( true === Scene_Exchange::parse( $pad( 100000 ) )['ok'], 'a valid file of exactly 100,000 bytes is accepted' );
$over = Scene_Exchange::parse( $pad( 100001 ) );
check( false === $over['ok'] && array( '|too_large' ) === codes( $over ), 'a valid file of 100,001 bytes is refused as too large: ' . json_encode( codes( $over ) ) );
$nest = static fn( int $n ): string => str_repeat( '[', $n ) . str_repeat( ']', $n );
$deep = static fn( int $n ): array => Scene_Exchange::parse( '{"format":"scroll-craft-scene","exchange_version":1,"name":"x","media":' . $nest( $n ) . ',"scene":{"version":2,"layers":[{"type":"heading","text":"Hi"}]}}' );
$r13  = $deep( 13 );
check( false === $r13['ok'] && array( '|type' ) === codes( $r13 ) && str_contains( $r13['errors'][0]['message'], 'not a valid JSON' ), 'JSON nested 14 levels deep is refused by the decoder (depth limit 12): ' . json_encode( codes( $r13 ) ) );
$r10 = $deep( 9 );
check( ! in_array( '|type', codes( $r10 ), true ), 'JSON nested 10 levels deep is still decoded (limit is not tighter than documented)' );
check( 100000 === Scene_Exchange::MAX_BYTES && 12 === Scene_Exchange::MAX_DEPTH, 'documented importer limits are 100,000 bytes and depth 12' );

// --- importer media file names ---------------------------------------------------------------------------------------
foreach ( array(
	'logo.svg with an image mime'  => array( 'logo.svg', 'image/png' ),
	'parent directory'             => array( '../evil.png', 'image/png' ),
	'forward slash'                => array( 'a/b.png', 'image/png' ),
	'backslash'                    => array( 'a\\b.png', 'image/png' ),
	'colon (drive or stream)'      => array( 'a:b.png', 'image/png' ),
	'question mark'                => array( 'a?b.png', 'image/png' ),
	'hidden file with an image extension' => array( '.hidden.png', 'image/png' ),
	'angle bracket'                => array( '<x>.png', 'image/png' ),
	'quote'                        => array( 'a"b.png', 'image/png' ),
	'NUL byte'                     => array( "a\0b.png", 'image/png' ),
	'too long'                     => array( str_repeat( 'a', 130 ) . '.png', 'image/png' ),
	'phtml in the middle'          => array( 'x.phtml.png', 'image/png' ),
	'phar in the middle'           => array( 'x.phar.jpg', 'image/jpeg' ),
	'js in the middle'             => array( 'x.js.png', 'image/png' ),
	'sh in the middle'             => array( 'x.sh.png', 'image/png' ),
	'svg in the middle'            => array( 'x.svg.png', 'image/png' ),
	'htaccess in the middle'       => array( 'x.htaccess.png', 'image/png' ),
	'svgz'                         => array( 'x.svgz', 'image/png' ),
) as $label => $case ) {
	$r = Scene_Exchange::parse( json_encode( media( $case[0], $case[1] ) ) );
	check( false === $r['ok'] && in_array( 'media[0].filename|format', codes( $r ), true ), 'media file name refused: ' . $label . ' ' . json_encode( codes( $r ) ) );
}
foreach ( array( 'photo.jpg', 'a.b.png', 'Photo 1.WEBP', 'clip-77.avif', 'x.gif' ) as $good ) {
	$r = Scene_Exchange::parse( json_encode( media( $good, 'image/png' ) ) );
	check( true === $r['ok'], 'media file name accepted: ' . $good . ' ' . json_encode( codes( $r ) ) );
}
foreach ( array( 'a.mp4', 'a.webm', 'a.m4v' ) as $good ) {
	$r = Scene_Exchange::parse( json_encode( media( $good, 'video/mp4', 'video', 'background.video' ) ) );
	check( true === $r['ok'], 'video file name accepted: ' . $good . ' ' . json_encode( codes( $r ) ) );
}
$r = Scene_Exchange::parse( json_encode( media( 'a.png', 'image/svg+xml' ) ) );
check( false === $r['ok'] && in_array( 'media[0].mime|enum', codes( $r ), true ), 'image/svg+xml is refused as a MIME type' );
$r = Scene_Exchange::parse( json_encode( media( 'a.png', 'text/html' ) ) );
check( false === $r['ok'] && in_array( 'media[0].mime|enum', codes( $r ), true ), 'text/html is refused as a MIME type' );

echo $failed ? "\n$failed check(s) failed\n" : "\nall checks passed\n";
exit( $failed ? 1 : 0 );
