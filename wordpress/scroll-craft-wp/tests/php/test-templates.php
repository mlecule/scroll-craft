<?php
/**
 * Template gallery tests (SIMULATED: no WordPress). The gallery is the first thing a new user sees, so every template must be a
 * valid scene, belong to one of the nine kinds of animation, carry no bundled media, and draw a card that says what it is.
 */

use ScrollCraftWP\Scene;
use ScrollCraftWP\Templates;

require_once dirname( __DIR__, 2 ) . '/includes/class-scene-exchange.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-presets.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-templates.php';
if ( ! function_exists( 'number_format_i18n' ) ) {
	function number_format_i18n( $n ) { // phpcs:ignore
		return number_format( (float) $n );
	}
}

$cats = Templates::categories();
$want = array( 'hero', 'video', 'parallax', 'type', 'product', 'gallery', 'stats', 'story', 'blank' );
ok( array_keys( $cats ) === $want, 'templates: the nine categories of the assignment, in order', implode( ',', array_keys( $cats ) ) );
foreach ( $cats as $k => $c ) {
	ok( '' !== trim( (string) $c['label'] ) && '' !== trim( (string) $c['hint'] ), "templates: category $k has a plain label and a one-line hint" );
}

$all = Templates::all();
$ids = array_column( $all, 'id' );
ok( count( $all ) >= 30, 'templates: at least thirty templates', (string) count( $all ) );
ok( count( $ids ) === count( array_unique( $ids ) ), 'templates: ids are unique' );
// A template that fails validation is silently dropped by all(); make that loud here: every defined template must be listed.
$defined = array_merge( array_column( \ScrollCraftWP\Presets::builtin(), 'id' ), array_column( Templates::extra(), 'id' ) );
ok( array() === array_diff( $defined, $ids ), 'templates: none is dropped for failing validation', implode( ',', array_diff( $defined, $ids ) ) );

$perCat = array_fill_keys( $want, 0 );
foreach ( $all as $t ) {
	$id = $t['id'];
	ok( isset( $cats[ $t['category'] ] ), "template $id: belongs to a known category", $t['category'] );
	if ( isset( $perCat[ $t['category'] ] ) ) {
		++$perCat[ $t['category'] ];
	}
	$v = Scene::validate( $t['scene'] );
	ok( $v['ok'], "template $id: is a valid scene", json_encode( $v['errors'] ?? array() ) );
	ok( '' !== trim( $t['name'] ) && '' !== trim( $t['description'] ), "template $id: has a name and a plain description" );
	// No bundled media: licensing is settled by shipping none (docs/TEMPLATES-AND-LICENCES.md).
	$json = (string) json_encode( $t['scene'] );
	ok( 1 !== preg_match( '#https?://|\.(jpe?g|png|gif|webp|avif|mp4|webm|mov)\b|"(src|poster|image)"\s*:\s*"[^"]#i', $json ), "template $id: bundles no picture, video or web address" );
	ok( false !== strpos( (string) $t['card'], '<svg' ) && false !== strpos( (string) $t['card'], '<text' ), "template $id: its card shows real text" );
	ok( 1 !== preg_match( '/<script|onload=|javascript:/i', (string) $t['card'] ), "template $id: its card carries no script" );
	// Words the novice should never meet in a template.
	foreach ( array( 'lorem', 'Layer 1', 'TODO' ) as $bad ) {
		ok( false === stripos( $json, $bad ), "template $id: no placeholder word '$bad'" );
	}
}
foreach ( $perCat as $k => $n ) {
	ok( $n >= 1, "templates: category $k is not empty", (string) $n );
}
ok( null !== Templates::find( 'blank-scene' ), 'templates: the blank scene exists for experienced users' );
ok( null === Templates::find( 'no-such-template' ), 'templates: an unknown id finds nothing' );
