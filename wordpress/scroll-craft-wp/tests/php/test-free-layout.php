<?php
/**
 * Scene version 5, the free layout (rc.4): validation, per-device placement, rendering, safety, backward compatibility.
 *
 * @package ScrollCraftWP
 */

use ScrollCraftWP\Renderer;
use ScrollCraftWP\Scene;

require_once dirname( __DIR__, 2 ) . '/includes/interface-media-source.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-renderer.php';
require_once __DIR__ . '/media-stub.php';

$m         = new Stub_Media();
$m->images = array( 7 => 'https://example.org/a.jpg' );
$val       = static function ( array $in ): array {
	return Scene::validate( $in );
};
$free      = static function ( array $layers, array $extra = array() ): array {
	return array_merge( array( 'version' => 5, 'layout' => 'free', 'layers' => $layers ), $extra );
};
$codes     = static function ( array $r ): array {
	return array_map( static fn( $e ) => $e['path'] . '|' . $e['code'], $r['errors'] );
};

$good = $val( $free( array(
	array( 'type' => 'heading', 'text' => 'Hello', 'x' => 20, 'y' => 30, 'w' => 50, 'rot' => -6, 'anchor' => 'tl', 'opacity' => 0.8, 'color' => '#FFB347', 'mobile' => array( 'x' => 50, 'w' => 90, 'anchor' => 'tc' ), 'tablet' => array( 'rot' => 3 ) ),
	array( 'type' => 'image', 'text' => '', 'image' => 7, 'alt' => 'A', 'x' => 80, 'y' => 60, 'w' => 30, 'rot' => 10 ),
	array( 'type' => 'button', 'text' => 'Go', 'url' => '/go', 'x' => 50, 'y' => 90, 'anchor' => 'bc' ),
) ) );
ok( $good['ok'], 'free: a full free-layout scene is valid', wp_json_encode( $good['errors'] ?? null ) );
$L = $good['scene']['layers'] ?? array();
ok( 'free' === ( $good['scene']['layout'] ?? '' ) && 'tl' === $L[0]['anchor'] && '#ffb347' === $L[0]['color'] && 50.0 === (float) $L[0]['mobile']['x'], 'free: values are normalised (colour lower-cased, device overrides kept)' );
ok( null === $L[2]['mobile'] && null === $L[2]['rot'] && 10.0 === (float) $L[1]['rot'], 'free: absent overrides stay null' );
ok( 5 === Scene::minimal_version( $good['scene'] ), 'free: the lowest version that can hold it is 5' );

// Round trip: the editor saves to_input() and it must validate to the same scene.
$again = $val( Scene::to_input( $good['scene'] ) );
ok( $again['ok'] && $again['scene'] == $good['scene'], 'free: to_input round-trips exactly' );

// Refusals.
ok( in_array( 'layout|not_allowed', $codes( $val( array( 'version' => 4, 'layout' => 'free', 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) ) ), true ), 'free: refused in a version 4 document' );
ok( in_array( 'layers[0].rot|not_allowed', $codes( $val( array( 'version' => 5, 'layers' => array( array( 'type' => 'text', 'text' => 'x', 'rot' => 5 ) ) ) ) ), true ), 'free: v5 keys refused outside the free layout' );
ok( in_array( 'layers[0].x|not_allowed', $codes( $val( array( 'version' => 5, 'layers' => array( array( 'type' => 'text', 'text' => 'x', 'x' => 5 ) ) ) ) ), true ), 'free: text placement refused outside the free layout (unchanged rule)' );
foreach ( array( 'rot' => 200, 'opacity' => 0.01, 'anchor' => 'middle', 'color' => 'red', 'x' => 101, 'w' => 3 ) as $k => $v ) {
	$r = $val( $free( array( array( 'type' => 'text', 'text' => 'x', $k => $v ) ) ) );
	ok( ! $r['ok'], "free: $k = " . wp_json_encode( $v ) . ' is refused' );
}
ok( ! $val( $free( array( array( 'type' => 'image', 'text' => '', 'image' => 7, 'alt' => 'A', 'color' => '#ffffff' ) ) ) )['ok'], 'free: a picture has no text colour' );
ok( ! $val( $free( array( array( 'type' => 'text', 'text' => 'x', 'mobile' => array( 'colour' => 1 ) ) ) ) )['ok'], 'free: unknown device key refused' );
ok( ! $val( $free( array( array( 'type' => 'text', 'text' => 'x', 'tablet' => 'wide' ) ) ) )['ok'], 'free: device override must be an object' );
ok( ! $val( $free( array( array( 'type' => 'text', 'text' => 'x', 'color' => 'url(javascript:alert(1))' ) ) ) )['ok'], 'free: a colour is never free text' );

// Rendering.
$html = Renderer::render( $good['scene'], $m );
ok( str_contains( $html, 'scroll-craft__free' ) && 3 === substr_count( $html, 'data-sc-slot=' ), 'free: one slot per piece, in order' );
ok( str_contains( $html, '--sc-x:20' ) && str_contains( $html, '--sc-rot:-6' ) && str_contains( $html, '--sc-ax:0' ) && str_contains( $html, '--sc-lc:#ffb347' ), 'free: position, turn, anchor and colour become custom properties' );
ok( str_contains( $html, '--sc-x-m:50' ) && str_contains( $html, '--sc-rot-t:3' ), 'free: tablet and mobile overrides are emitted' );
ok( ! preg_match( '/style="[^"]*(javascript|expression|url\()/i', $html ), 'free: nothing but numbers and a validated colour reaches a style attribute' );
ok( 1 === preg_match( '/data-sc-slot="0"/', $html ) && 1 === preg_match( '/data-sc-slot="2"/', $html ), 'free: slots carry their layer index (the editor selects by it)' );
// A hidden piece is skipped but the remaining pieces keep their own index.
$h = $good['scene'];
$h['layers'][0]['hidden'] = true;
$hh = Renderer::render( $h, $m );
ok( ! str_contains( $hh, 'data-sc-slot="0"' ) && str_contains( $hh, 'data-sc-slot="1"' ), 'free: hidden pieces are not drawn and indexes stay stable' );
// The same scene without the free layout is not changed by this feature.
$stage = $val( array( 'version' => 4, 'layers' => array( array( 'type' => 'heading', 'text' => 'Hi' ) ) ) );
ok( ! str_contains( Renderer::render( $stage['scene'], $m ), 'scroll-craft__slot' ), 'free: older scenes render exactly as before (no slots)' );

// A piece can change its anchor on one screen size (a left-aligned heading that is centred on a phone).
ok( str_contains( $html, '--sc-ax-m:50' ) && str_contains( $html, '--sc-ay-m:0' ) && str_contains( $html, 'scroll-craft__slot--hm-c' ), 'free: a per-device anchor sets that device\'s origin and its text alignment class' );
ok( ! str_contains( $html, '--sc-ax-t' ), 'free: a device with no anchor of its own emits nothing (it follows the larger screen)' );
ok( ! $val( $free( array( array( 'type' => 'text', 'text' => 'x', 'mobile' => array( 'anchor' => 'nowhere' ) ) ) ) )['ok'], 'free: a device anchor must be one of the nine' );

// Exports strip media; that must keep a free scene a free (version 5) scene, with its placement, and re-validate.
$with_bg = $val( $free( array( array( 'type' => 'heading', 'text' => 'Hi', 'x' => 10, 'y' => 20, 'rot' => 4 ), array( 'type' => 'image', 'text' => '', 'image' => 7, 'alt' => 'A', 'x' => 70, 'y' => 50 ) ), array( 'background' => array( 'type' => 'image', 'image' => 7, 'overlay' => 0.3 ) ) ) );
ok( $with_bg['ok'], 'free: a free scene with a picture background is valid', wp_json_encode( $with_bg['errors'] ?? null ) );
$stripped = Scene::strip_media( Scene::to_input( $with_bg['scene'] ) );
$back     = $val( $stripped );
ok( 5 === $stripped['version'] && $back['ok'], 'free: stripping media (export, presets) keeps version 5 so the exported scene still imports', wp_json_encode( $back['errors'] ?? null ) );
ok( $back['ok'] && 'free' === $back['scene']['layout'] && 10.0 === (float) $back['scene']['layers'][0]['x'] && 4.0 === (float) $back['scene']['layers'][0]['rot'] && 'image' === ( $back['scene']['background']['want'] ?? '' ), 'free: placement and the still-needs-a-picture marker survive stripping' );
