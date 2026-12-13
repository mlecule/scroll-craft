<?php
/**
 * HTML export tests (SIMULATED: no WordPress).
 */

use ScrollCraftWP\Html_Export;
use ScrollCraftWP\Scene;

require_once dirname( __DIR__, 2 ) . '/includes/class-scene-exchange.php';
require_once dirname( __DIR__, 2 ) . '/includes/interface-media-source.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-renderer.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-html-media.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-html-export.php';

$assets   = array(
	'engine_js'   => 'window.ScrollCraft={mount:function(){}};/* </script> in a comment */',
	'engine_css'  => '.sc-root{color:red}/* </style> */',
	'plugin_css'  => '.scroll-craft{display:block}',
	'frontend_js' => '/* frontend */',
);
$describe = static function ( int $id, string $kind ): ?array {
	if ( 404 === $id ) {
		return null;
	}
	return array( 'filename' => ( 'video' === $kind ? 'clip' : 'photo' ) . ( 7 === $id ? ' one' : '' ) . ( 'video' === $kind ? '.mp4' : '.jpg' ) );
};

$scene = Scene::validate( array(
	'version'    => 2,
	'title'      => 'Launch & "learn"',
	'background' => array( 'type' => 'video', 'video' => 9, 'poster' => 7, 'overlay' => 0.3 ),
	'layers'     => array(
		array( 'type' => 'heading', 'text' => 'Shown <3', 'name' => 'Head' ),
		array( 'type' => 'text', 'text' => 'Secret draft', 'hidden' => true ),
	),
) )['scene'];
$out = Html_Export::build( $scene, '', $assets, $describe, '0.3.0' );
$h   = $out['html'];
ok( str_starts_with( $h, '<!DOCTYPE html>' ) && str_contains( $h, '<html lang="en">' ), 'export is a complete HTML document' );
ok( str_contains( $h, 'Shown &lt;3' ) && ! str_contains( $h, 'Secret draft' ), 'visible text is escaped HTML and a hidden layer is not in the page' );
ok( (bool) array_filter( $out['notes'], static fn( $n ) => str_contains( $n, 'hidden text piece' ) ), 'the hidden layer is reported, not silently dropped' );
ok( (bool) array_filter( $out['notes'], static fn( $n ) => str_contains( $n, 'file://' ) ), 'the video / file:// limitation is reported' );
ok( (bool) array_filter( $out['notes'], static fn( $n ) => str_contains( $n, 'Layer names' ) ), 'dropped layer names are reported' );
ok( str_contains( $h, 'data-sc-src="media/clip.mp4"' ) && str_contains( $h, 'src="media/photo-one.jpg"' ), 'media paths are relative, in a media folder, with safe names' );
ok( ! str_contains( $h, '__sc_media__' ) && ! preg_match( '#https?://media#', $h ), 'no placeholder or fake host leaks into the page' );
ok( 2 === count( $out['media'] ) && 'background.video' === $out['media'][0]['role'] && 'background.poster' === $out['media'][1]['role'], 'media list names each file and its role' );
ok( str_contains( $h, '<title>Launch &amp; &quot;learn&quot;</title>' ) || str_contains( $h, '<title>Launch &amp; &#039;learn&#039;</title>' ), 'title is escaped' );
ok( 2 === substr_count( $h, '<script>' ), 'exactly two inline scripts (engine and start-up)' );
ok( ! str_contains( $h, '</script> in a comment' ) && ! str_contains( $h, '</style> */' ), 'bundled code cannot close its own element early' );
ok( ! preg_match( '#<(script|link)[^>]+(src|href)=["\']https?:#i', $h ), 'SEC: the page loads nothing from the network' );
ok( ! str_contains( $h, 'wp-content' ) && ! str_contains( $h, 'ABSPATH' ), 'no WordPress paths in the page' );

$missing = Scene::validate( array( 'version' => 2, 'background' => array( 'type' => 'image', 'image' => 404 ), 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) )['scene'];
$m       = Html_Export::build( $missing, 'T', $assets, $describe, '0.3.0' );
ok( (bool) array_filter( $m['notes'], static fn( $n ) => str_contains( $n, 'missing or not a supported type' ) ) && ! str_contains( $m['html'], '<img' ), 'a missing attachment is reported and replaced by a plain colour' );

$allhidden = Scene::validate( array( 'version' => 2, 'layers' => array( array( 'type' => 'text', 'text' => 'x', 'hidden' => true ) ) ) )['scene'];
$ah        = Html_Export::build( $allhidden, 'T', $assets, $describe, '0.3.0' );
ok( (bool) array_filter( $ah['notes'], static fn( $n ) => str_contains( $n, 'would be empty' ) ), 'an all-hidden scene says so' );

$dup = Scene::validate( array( 'version' => 2, 'background' => array( 'type' => 'video', 'video' => 8, 'poster' => 7 ), 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) )['scene'];
$d   = Html_Export::build( $dup, 'T', array_merge( $assets ), static fn( int $id, string $k ): array => array( 'filename' => 'same.jpg' ), '0.3.0' );
ok( 2 === count( array_unique( array_column( $d['media'], 'filename' ) ) ), 'two attachments with the same file name get different export names' );
$evil = Html_Export::build( $scene, '--><script>alert(1)</script>', $assets, static fn( int $id, string $k ): array => array( 'filename' => "a--><script>.jpg" ), '0.3.0 -->' );
ok( ! str_contains( explode( '<html', $evil['html'] )[0], '<script' ) && substr_count( explode( '<html', $evil['html'] )[0], '-->' ) === 1, 'SEC: nothing in the header comment can end the comment early' );
ok( ! str_contains( $evil['html'], '<title>--><script>' ), 'SEC: a hostile title is escaped' );
