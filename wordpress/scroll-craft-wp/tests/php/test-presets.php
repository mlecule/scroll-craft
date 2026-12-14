<?php
/**
 * Built-in preset library tests (SIMULATED: no WordPress).
 */

use ScrollCraftWP\Presets;
use ScrollCraftWP\Scene;
use ScrollCraftWP\Scene_Exchange;
use ScrollCraftWP\Renderer;

require_once dirname( __DIR__, 2 ) . '/includes/class-scene-exchange.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-presets.php';
require_once dirname( __DIR__, 2 ) . '/includes/interface-media-source.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-renderer.php';
require_once __DIR__ . '/media-stub.php';

$builtin = Presets::builtin();
$ids     = array_column( $builtin, 'id' );
ok( count( $builtin ) >= 11 && count( $ids ) === count( array_unique( $ids ) ), 'at least eleven built-in presets with unique ids' );

// The assignment lists these kinds of preset; each must be represented.
foreach ( array( 'fade-in-content', 'slide-in-content', 'parallax-imagery', 'pinned-storytelling', 'product-showcase', 'image-reveal', 'animated-typography', 'scroll-video', 'multi-layer-story', 'hero-banner', 'call-to-action' ) as $want ) {
	ok( in_array( $want, $ids, true ), 'preset exists: ' . $want );
}

foreach ( $builtin as $p ) {
	$r = Scene::validate( $p['scene'] );
	ok( $r['ok'], 'preset ' . $p['id'] . ' is a valid scene', json_encode( $r['errors'] ) );
	if ( ! $r['ok'] ) {
		continue;
	}
	ok( '' !== $p['name'] && '' !== $p['description'], 'preset ' . $p['id'] . ' has a name and description' );
	ok( 'color' === $r['scene']['background']['type'], 'preset ' . $p['id'] . ' starts on a plain colour (no bundled media, nothing downloaded)' );
	foreach ( $p['needs'] as $n ) {
		$kind = 'layer.image' === $n['role'] ? 'image' : ( Scene_Exchange::ROLES[ $n['role'] ] ?? '' );
		ok( $kind === $n['kind'] && '' !== $n['label'], 'preset ' . $p['id'] . ' media need ' . $n['role'] . ' is well formed' );
	}
	// Pictures are never bundled: every picture layer in a preset is a hidden placeholder with no attachment ID.
	foreach ( $r['scene']['layers'] as $l ) {
		if ( 'image' === $l['type'] ) {
			ok( true === $l['hidden'] && null === $l['image'], 'preset ' . $p['id'] . ' picture layer "' . $l['name'] . '" is a hidden placeholder' );
		}
	}
	$html = Renderer::render( $r['scene'], new Stub_Media() );
	ok( ( str_contains( $html, 'data-sc-cue' ) || str_contains( $html, 'scroll-craft__rail' ) || '' === $html ) && ! str_contains( $html, '<script' ), 'preset ' . $p['id'] . ' renders (or renders nothing until its pictures are added)' );
	// Once the person adds pictures (here: stub attachments) and describes them, the preset renders with them.
	$filled = $p['scene'];
	$stub   = new Stub_Media();
	foreach ( $filled['layers'] as $i => $l ) {
		if ( 'image' === $l['type'] ) {
			$stub->images[ 100 + $i ] = 'https://example.test/p' . $i . '.jpg';
			$filled['layers'][ $i ]['image']  = 100 + $i;
			$filled['layers'][ $i ]['alt']    = 'A described picture';
			$filled['layers'][ $i ]['hidden'] = false;
		}
	}
	$fr = Scene::validate( $filled );
	ok( $fr['ok'], 'preset ' . $p['id'] . ' is valid once its pictures are attached', json_encode( $fr['errors'] ) );
	if ( $fr['ok'] ) {
		$fh = Renderer::render( $fr['scene'], $stub );
		ok( '' !== $fh && ( ! str_contains( $p['id'], 'gallery' ) || substr_count( $fh, '<figure' ) >= 4 ), 'preset ' . $p['id'] . ' renders with its pictures' );
		ok( ! str_contains( $fh, 'alt=""' ) || false, 'preset ' . $p['id'] . ': pictures carry the described alt text' );
	}
	// Presets are plain demonstration text only.
	ok( ! preg_match( '#https?://#', json_encode( $p['scene'] ) ), 'preset ' . $p['id'] . ' contains no external links' );
	$env = Scene_Exchange::parse( Scene_Exchange::to_json( Scene_Exchange::export( $r['scene'], $p['name'] ) ) );
	ok( $env['ok'], 'preset ' . $p['id'] . ' survives export and import', json_encode( $env['errors'] ) );
	$svg = Presets::thumbnail_svg( $r['scene'] );
	ok( str_starts_with( $svg, '<svg' ) && ! str_contains( $svg, '<script' ) && substr_count( $svg, '<rect' ) >= count( $r['scene']['layers'] ) + 3, 'preset ' . $p['id'] . ' has a timeline thumbnail' );
}
$ov = Scene::validate( Presets::builtin_by_id( 'multi-layer-story' )['scene'] )['scene'];
$overlap = 0;
foreach ( $ov['layers'] as $a => $la ) {
	foreach ( $ov['layers'] as $b => $lb ) {
		if ( $b > $a && $lb['from'] < ( $la['to'] ?? 1 ) && $la['from'] < ( $lb['to'] ?? 1 ) ) {
			++$overlap;
		}
	}
}
ok( $overlap >= 3, 'the multi-layer preset really overlaps its layers' );

// Thumbnails only ever write validated colours and numbers.
$evil               = Scene::validate( Presets::builtin_by_id( 'hero-banner' )['scene'] )['scene'];
$evil['palette']['canvas'] = '"/><script>alert(1)</script>';
ok( ! str_contains( Presets::thumbnail_svg( $evil ), 'script' ), 'SEC: thumbnail falls back on a bad colour instead of writing it' );

ok( 12 === Presets::user_post_id( 'user-12' ) && 0 === Presets::user_post_id( 'user-0' ) && 0 === Presets::user_post_id( 'user-12abc' ) && 0 === Presets::user_post_id( "user-12\n" ) && 0 === Presets::user_post_id( 'fade-in-content' ), 'user preset ids parse strictly' );
