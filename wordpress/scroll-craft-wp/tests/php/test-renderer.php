<?php
/**
 * Renderer and block-definition tests (SIMULATED: no WordPress).
 */

use ScrollCraftWP\Renderer;
use ScrollCraftWP\Scene;

require_once dirname( __DIR__, 2 ) . '/includes/interface-media-source.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-renderer.php';
require_once __DIR__ . '/media-stub.php';

function sc_render( array $input, ?Stub_Media $media = null ): string {
	$r = Scene::validate( $input );
	if ( ! $r['ok'] ) {
		throw new RuntimeException( 'invalid test scene: ' . wp_json_encode( $r['errors'] ) );
	}
	return Renderer::render( $r['scene'], $media ?? new Stub_Media() );
}

Renderer::reset_counter();
$html = sc_render( Scene::default_scene() );
ok( str_contains( $html, 'class="sc-root scroll-craft"' ), 'root has sc-root and scroll-craft classes' );
ok( str_contains( $html, 'data-sc-act="pin"' ) && str_contains( $html, 'data-sc-span="3"' ), 'pinned act with span' );
ok( preg_match( '#<h2 class="sc-display sc-display--md" data-sc-cue="0.05">Your headline here</h2>#', $html ) === 1, 'heading is a real <h2> with a cue' );
ok( str_contains( $html, 'data-sc-cue="0.2"' ), 'second layer is staggered automatically (0.05 + 0.15)' );
ok( str_contains( $html, 'id="scroll-craft-1"' ), 'first section gets id scroll-craft-1' );
ok( str_contains( $html, 'class="sc-copy sc-copy--lead"' ), 'default alignment is lead' );
ok( ! str_contains( $html, 'scroll-craft__overlay' ), 'no overlay without media' );

// Unique ids and independence of repeated renders.
$h2 = sc_render( Scene::default_scene() );
$h3 = sc_render( Scene::default_scene() );
ok( str_contains( $h2, 'id="scroll-craft-2"' ) && str_contains( $h3, 'id="scroll-craft-3"' ), 'each section gets a unique id' );

// Escaping: render the worst case DIRECTLY, bypassing validation (defence in depth).
$normal = Scene::validate( Scene::default_scene() )['scene'];
$normal['title']                = '"><script>alert(1)</script>';
$normal['layers'][0]['text']    = '<img src=x onerror=alert(1)>';
$normal['layers'][1]['text']    = "a<b>\n<script>alert(2)</script>";
$normal['layers'][]             = array( 'type' => 'button', 'text' => '"><svg onload=alert(3)>', 'effect' => 'rise', 'from' => 0.5, 'to' => null, 'level' => null, 'url' => 'javascript:alert(4)' );
$normal['palette']['accent']    = '#fff;background:url(//evil)';
$evil = Renderer::render( $normal, new Stub_Media() );
ok( ! str_contains( $evil, '<script' ) && ! str_contains( $evil, '<img src=x' ) && ! str_contains( $evil, '<svg' ), 'markup in text is escaped, never emitted', $evil );
$tags_only = preg_replace( '/>[^<]*</', '><', $evil );
ok( ! preg_match( '/<[^>]*\son[a-z]+\s*=/i', $tags_only ), 'no live event-handler attribute inside any tag', $evil );
ok( ! str_contains( $evil, 'evil' ) && str_contains( $evil, '--sc-accent:#d8ff3e;' ), 'a non-hex colour cannot reach the style attribute (falls back)', $evil );
ok( ! str_contains( $evil, 'javascript:' ), 'javascript: link is dropped by esc_url' );
ok( ! str_contains( $evil, '"><script' ), 'title cannot break out of its attribute' );

// Layout effects.
$fx = sc_render( array(
	'version' => 1,
	'align'   => 'center',
	'span'    => 4.5,
	'layers'  => array(
		array( 'type' => 'heading', 'text' => 'K', 'effect' => 'kinetic', 'level' => 3, 'from' => 0.1, 'to' => 0.6 ),
		array( 'type' => 'text', 'text' => "Line one\nLine two", 'effect' => 'reveal' ),
		array( 'type' => 'button', 'text' => 'Go', 'url' => 'https://example.org/a?b=1&c=2' ),
	),
) );
ok( str_contains( $fx, '<h3 class="sc-display sc-display--md" data-sc-cue="0.1 0.6" data-sc-kinetic="words">K</h3>' ), 'kinetic heading with window and level 3' );
ok( str_contains( $fx, 'data-sc-reveal="up"' ) && str_contains( $fx, 'Line one<br>Line two' ), 'reveal paragraph keeps line breaks as <br>' );
ok( str_contains( $fx, 'href="https://example.org/a?b=1&amp;c=2"' ), 'button href escaped' );
ok( str_contains( $fx, 'sc-copy--center' ) && str_contains( $fx, 'data-sc-span="4.5"' ), 'center alignment and fractional span' );
ok( str_contains( $fx, 'class="scroll-craft__action" data-sc-cue="0.35"' ), 'button wrapper carries the cue (focus handling relies on it)' );

// Media.
$m         = new Stub_Media();
$m->images = array( 7 => 'https://example.org/wp-content/uploads/bg.jpg', 8 => 'https://example.org/wp-content/uploads/poster.jpg' );
$m->videos = array( 9 => 'https://example.org/wp-content/uploads/clip.mp4' );
$img = sc_render( array( 'version' => 1, 'background' => array( 'type' => 'image', 'image' => 7, 'overlay' => 0.5 ), 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ), $m );
ok( str_contains( $img, 'class="sc-stage__poster"' ) && str_contains( $img, 'scroll-craft__overlay' ) && str_contains( $img, '--sc-overlay:0.5' ), 'image background with overlay' );
ok( str_contains( $img, 'scroll-craft--media' ), 'media class set' );
$vid = sc_render( array( 'version' => 1, 'background' => array( 'type' => 'video', 'video' => 9, 'poster' => 8 ), 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ), $m );
ok( str_contains( $vid, '<video data-sc-scrub data-sc-src="https://example.org/wp-content/uploads/clip.mp4" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video>' ), 'scrub video has the engine contract and does not preload' );
ok( strpos( $vid, 'sc-stage__poster' ) < strpos( $vid, '<video' ), 'poster is rendered before the video' );
$missing = sc_render( array( 'version' => 1, 'background' => array( 'type' => 'video', 'video' => 999 ), 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ), $m );
ok( ! str_contains( $missing, '<video' ) && ! str_contains( $missing, 'scroll-craft__overlay' ), 'a deleted/disallowed video renders nothing instead of a broken element' );

// Wrapper attribute builder is used when provided.
$r  = Scene::validate( Scene::default_scene() );
$wr = Renderer::render( $r['scene'], new Stub_Media(), static fn( array $a ): string => 'class="wp-block-x ' . $a['class'] . ' alignfull" id="' . $a['id'] . '"' );
ok( str_contains( $wr, 'class="wp-block-x sc-root scroll-craft alignfull"' ) && substr_count( $wr, 'class="wp-block-x' ) === 1, 'block wrapper attributes are used exactly once' );

// The block's default scene (block.json) is a valid scene, and equals Scene::default_scene().
$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/blocks/section/block.json' ), true );
$bd    = Scene::validate( $block['attributes']['scene']['default'] );
ok( $bd['ok'], 'block.json default scene validates', wp_json_encode( $bd['errors'] ) );
$ds = Scene::validate( Scene::default_scene() );
ok( $ds['ok'] && $ds['scene'] == $bd['scene'], 'block.json default equals Scene::default_scene()' );
ok( 3 === $block['apiVersion'] && 'scroll-craft/section' === $block['name'], 'block is apiVersion 3 with the expected name' );

// v2: hidden layers are kept in the scene but never rendered; per-device spans reach the markup.
$v2 = sc_render( array(
	'version' => 2,
	'span'    => 4,
	'spans'   => array( 'mobile' => 2.5 ),
	'layers'  => array(
		array( 'type' => 'heading', 'text' => 'Shown', 'name' => 'Main' ),
		array( 'type' => 'text', 'text' => 'Draft copy', 'hidden' => true ),
	),
) );
ok( str_contains( $v2, 'Shown' ) && ! str_contains( $v2, 'Draft copy' ), 'hidden layer is not rendered' );
ok( str_contains( $v2, 'data-sc-span-desktop="4"' ) && str_contains( $v2, 'data-sc-span-mobile="2.5"' ) && str_contains( $v2, 'data-sc-span-tablet="4"' ), 'device spans fall back tablet to desktop' );
ok( ! str_contains( $v2, 'Main' ), 'layer names never reach visitors' );
$v1 = sc_render( array( 'version' => 1, 'layers' => array( array( 'type' => 'text', 'text' => 'Old' ) ) ) );
ok( ! str_contains( $v1, 'data-sc-span-mobile' ), 'a scene without device spans emits no per-device attributes' );
