<?php
/**
 * Elementor settings to scene mapping (SIMULATED: no WordPress, no Elementor).
 * Every scene the widget produces must pass the one shared validator.
 */

use ScrollCraftWP\Elementor_Scene;
use ScrollCraftWP\Scene;

require_once dirname( __DIR__, 2 ) . '/includes/class-elementor-scene.php';

/**
 * Convert and assert the result validates.
 *
 * @param array<string,mixed> $settings Widget settings.
 * @param string              $name     Test name.
 * @return array{scene:array<string,mixed>,notes:array<int,string>,spans:array<string,float>}
 */
function sc_el( array $settings, string $name ): array {
	$r = Elementor_Scene::from_settings( $settings );
	$v = Scene::validate( $r['scene'] );
	ok( $v['ok'], $name . ': scene validates', $v['ok'] ? '' : wp_json_encode( $v['errors'] ) );
	return $r;
}

$pct = static fn( $n ): array => array(
	'unit' => '%',
	'size' => $n,
);

// The widget's shipped defaults.
$defaults = array(
	'layers'        => array(
		array(
			'layer_type'     => 'heading',
			'layer_text'     => 'Tell your story',
			'heading_level'  => '2',
			'effect_heading' => 'rise',
			'appears_at'     => $pct( 5 ),
		),
		array(
			'layer_type'  => 'text',
			'layer_text'  => 'A short line.',
			'effect_text' => 'rise',
			'appears_at'  => $pct( 25 ),
		),
	),
	'scroll_length' => 3,
	'bg_type'       => 'color',
	'color_canvas'  => '#0b0c10',
	'color_ink'     => '#f4f2ef',
	'color_accent'  => '#d8ff3e',
	'text_position' => 'left',
);
$r = sc_el( $defaults, 'defaults' );
ok( 2 === count( $r['scene']['layers'] ) && 0.05 === $r['scene']['layers'][0]['from'] && 0.25 === $r['scene']['layers'][1]['from'], 'percent becomes a 0..1 cue' );
ok( 3.0 === $r['scene']['span'] && array() === $r['notes'], 'defaults: span 3 and no notes' );
ok( ! isset( $r['scene']['background'] ), 'colour background is omitted' );

// Empty / missing settings still yield a decision, never a fatal error.
$r = Elementor_Scene::from_settings( array() );
ok( array() === $r['scene']['layers'] && false === Scene::validate( $r['scene'] )['ok'], 'no layers: scene is invalid (widget shows a hint)' );

// Empty text and tags.
$r = sc_el(
	array(
		'layers' => array(
			array( 'layer_type' => 'heading', 'layer_text' => '   ' ),
			array( 'layer_type' => 'heading', 'layer_text' => "Hello <b>bold</b>\nworld <script>alert(1)</script>" ),
			array( 'layer_type' => 'text', 'layer_text' => "line one\r\nline two" ),
		),
	),
	'tags and blanks'
);
ok( 2 === count( $r['scene']['layers'] ), 'blank layer dropped' );
ok( 'Hello bold world alert(1)' === $r['scene']['layers'][0]['text'], 'tags stripped, heading newline collapsed', $r['scene']['layers'][0]['text'] );
ok( "line one\nline two" === $r['scene']['layers'][1]['text'], 'paragraph keeps line breaks' );
ok( 1 === count( array_filter( $r['notes'], static fn( $n ) => str_contains( $n, 'empty' ) ) ), 'empty item is explained' );

// Length limits are enforced by shortening, with a note.
$r = sc_el( array( 'layers' => array( array( 'layer_type' => 'heading', 'layer_text' => str_repeat( 'x', 500 ) ) ) ), 'long heading' );
ok( Scene::HEADING_MAX === mb_strlen( $r['scene']['layers'][0]['text'] ) && 1 === count( $r['notes'] ), 'long heading shortened with a note' );

// More than 12 layers.
$many = array();
for ( $i = 0; $i < 15; $i++ ) {
	$many[] = array( 'layer_type' => 'text', 'layer_text' => 'Item ' . $i );
}
$r = sc_el( array( 'layers' => $many ), 'too many layers' );
ok( Scene::MAX_LAYERS === count( $r['scene']['layers'] ), 'layers capped at the schema maximum' );

// Effects are limited to what each kind supports: no Kinetic paragraphs, no Reveal buttons.
$r = sc_el(
	array(
		'layers' => array(
			array( 'layer_type' => 'text', 'layer_text' => 'p', 'effect_text' => 'kinetic' ),
			array( 'layer_type' => 'heading', 'layer_text' => 'h', 'effect_heading' => 'kinetic' ),
			array( 'layer_type' => 'button', 'layer_text' => 'Go', 'button_link' => array( 'url' => 'https://example.com/a' ), 'effect_heading' => 'reveal' ),
		),
	),
	'effects'
);
ok( 'rise' === $r['scene']['layers'][0]['effect'] && 'kinetic' === $r['scene']['layers'][1]['effect'] && 'rise' === $r['scene']['layers'][2]['effect'], 'effects constrained per kind' );
ok( 'https://example.com/a' === $r['scene']['layers'][2]['url'], 'button link kept' );

// Buttons: invalid or missing links never reach the page (and never break the section).
foreach ( array( '', 'javascript:alert(1)', 'example.com', 'data:text/html,x', '//evil.test', 'https://a.test/"onclick="x' ) as $bad ) {
	$r = sc_el(
		array(
			'layers' => array(
				array( 'layer_type' => 'text', 'layer_text' => 'ok' ),
				array( 'layer_type' => 'button', 'layer_text' => 'Go', 'button_link' => array( 'url' => $bad ) ),
			),
		),
		'bad link ' . $bad
	);
	ok( 1 === count( $r['scene']['layers'] ) && 1 === count( $r['notes'] ), 'bad link dropped with a note: ' . $bad );
}
foreach ( array( '#contact', '/about', 'mailto:hi@example.com', 'tel:+15045550100' ) as $good ) {
	$r = sc_el( array( 'layers' => array( array( 'layer_type' => 'button', 'layer_text' => 'Go', 'button_link' => array( 'url' => $good ) ) ) ), 'good link ' . $good );
	ok( 1 === count( $r['scene']['layers'] ), 'good link kept: ' . $good );
}

// Timing.
$r = sc_el(
	array(
		'layers' => array(
			array( 'layer_type' => 'text', 'layer_text' => 'a', 'appears_at' => $pct( 20 ), 'disappears_at' => $pct( 60 ) ),
			array( 'layer_type' => 'text', 'layer_text' => 'b', 'appears_at' => $pct( 50 ), 'disappears_at' => $pct( 30 ) ),
			array( 'layer_type' => 'text', 'layer_text' => 'c', 'appears_at' => $pct( 999 ), 'disappears_at' => $pct( 0 ) ),
			array( 'layer_type' => 'text', 'layer_text' => 'd' ),
		),
	),
	'timing'
);
ok( 0.6 === $r['scene']['layers'][0]['to'] && ! isset( $r['scene']['layers'][1]['to'] ), 'disappear kept only when after appear' );
ok( 0.95 === $r['scene']['layers'][2]['from'], 'appear clamped to the schema maximum' );
ok( 0.5 === $r['scene']['layers'][3]['from'], 'unset timing staggers by position (5 + 3*15 = 50%)' );

// Scroll length is responsive and cascades desktop -> tablet -> mobile.
$s = Elementor_Scene::spans( array( 'scroll_length' => 4 ) );
ok( 4.0 === $s['desktop'] && 4.0 === $s['tablet'] && 4.0 === $s['mobile'], 'spans inherit from desktop' );
$s = Elementor_Scene::spans( array( 'scroll_length' => 5, 'scroll_length_tablet' => '', 'scroll_length_mobile' => 2 ) );
ok( 5.0 === $s['desktop'] && 5.0 === $s['tablet'] && 2.0 === $s['mobile'], 'mobile has its own length, tablet inherits' );
$s = Elementor_Scene::spans( array( 'scroll_length' => 99, 'scroll_length_mobile' => -4 ) );
ok( 8.0 === $s['desktop'] && 1.5 === $s['mobile'], 'spans clamped to the schema range' );
$s = Elementor_Scene::spans( array( 'scroll_length' => 'abc' ) );
ok( 3.0 === $s['desktop'], 'garbage falls back to 3 screens' );

// Colours.
$r = sc_el( array( 'layers' => array( array( 'layer_type' => 'text', 'layer_text' => 'x' ) ), 'color_canvas' => '#FFF', 'color_ink' => '#112233cc', 'color_accent' => 'rgb(1,2,3)' ), 'colours' );
ok( array( 'canvas' => '#ffffff', 'ink' => '#112233' ) === $r['scene']['palette'], 'colours normalised; non-hex ignored', wp_json_encode( $r['scene']['palette'] ?? null ) );

// Backgrounds come from the Media Library by attachment ID only.
$base = array( 'layers' => array( array( 'layer_type' => 'text', 'layer_text' => 'x' ) ) );
$r    = sc_el( $base + array( 'bg_type' => 'image', 'bg_image' => array( 'id' => 42, 'url' => 'https://x.test/a.jpg' ), 'bg_overlay' => $pct( 50 ) ), 'image bg' );
ok( 'image' === $r['scene']['background']['type'] && 42 === $r['scene']['background']['image'] && 0.5 === $r['scene']['background']['overlay'], 'image background by attachment id' );
$r = sc_el( $base + array( 'bg_type' => 'image', 'bg_image' => array( 'id' => '', 'url' => 'https://x.test/a.jpg' ) ), 'image without id' );
ok( ! isset( $r['scene']['background'] ) && 1 === count( $r['notes'] ), 'a bare URL is not accepted; user is told to choose from the library' );
$r = sc_el( $base + array( 'bg_type' => 'video', 'bg_video' => array( 'id' => 7 ), 'bg_poster' => array( 'id' => 8 ) ), 'video bg' );
ok( 7 === $r['scene']['background']['video'] && 8 === $r['scene']['background']['poster'] && array() === $r['notes'], 'video with cover image' );
$r = sc_el( $base + array( 'bg_type' => 'video', 'bg_video' => array( 'id' => 7 ) ), 'video no poster' );
ok( ! isset( $r['scene']['background']['poster'] ) && 1 === count( $r['notes'] ), 'missing cover image is a tip, not an error' );
$r = sc_el( $base + array( 'bg_type' => 'color', 'bg_image' => array( 'id' => 42 ) ), 'stale image ignored on colour' );
ok( ! isset( $r['scene']['background'] ), 'a leftover image is ignored when the background is a colour' );
$r = sc_el( $base + array( 'bg_type' => 'image', 'bg_image' => array( 'id' => 42 ), 'bg_overlay' => $pct( 100 ) ), 'overlay clamp' );
ok( 0.85 === $r['scene']['background']['overlay'], 'overlay clamped to the schema maximum' );

// Position and label.
$r = sc_el( $base + array( 'text_position' => 'center', 'section_label' => "  Our\nstory <i>x</i> " ), 'position and label' );
ok( 'center' === $r['scene']['align'] && 'Our story x' === $r['scene']['title'], 'alignment and screen-reader name' );
$r = sc_el( $base + array( 'text_position' => 'diagonal' ), 'bad position' );
ok( 'left' === $r['scene']['align'], 'unknown position falls back to left' );

// Nothing the widget can emit may carry keys the validator forbids.
$r = sc_el( $defaults + array( 'html' => '<script>', 'css' => 'x', 'class' => 'y' ), 'unknown settings ignored' );
ok( array() === array_diff( array_keys( $r['scene'] ), array( 'version', 'span', 'spans', 'align', 'layers', 'title', 'palette', 'background' ) ), 'only schema keys are emitted' );

// Names, hidden state and device lengths flow from the widget into the scene.
$r = sc_el( array(
	'scroll_length'        => 4,
	'scroll_length_mobile' => 2,
	'layers'               => array(
		array( 'layer_type' => 'heading', 'layer_text' => 'Hello', 'layer_name' => '  Main <b>line</b> ', 'effect_heading' => 'rise' ),
		array( 'layer_type' => 'text', 'layer_text' => 'Draft', 'layer_hidden' => 'yes' ),
	),
), 'names and hidden' );
ok( 'Main line' === $r['scene']['layers'][0]['name'] && true === $r['scene']['layers'][1]['hidden'], 'layer name (tags stripped) and hidden flag reach the scene' );
ok( 2.0 === $r['scene']['spans']['mobile'] && 4.0 === $r['scene']['spans']['tablet'], 'device scroll lengths reach the scene' );

// Reverse mapping: every built-in preset loads into the widget and comes back identical.
require_once dirname( __DIR__, 2 ) . '/includes/class-scene-exchange.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-presets.php';
foreach ( \ScrollCraftWP\Presets::builtin() as $preset ) {
	$scene    = Scene::validate( $preset['scene'] )['scene'];
	$settings = \ScrollCraftWP\Elementor_Scene::to_settings( $scene );
	$back     = \ScrollCraftWP\Elementor_Scene::from_settings( $settings );
	$again    = Scene::validate( $back['scene'] );
	ok( $again['ok'] && $again['scene'] === $scene && array() === array_filter( $back['notes'], static fn( $n ) => ! str_contains( $n, 'picture with no image chosen yet' ) ), 'preset ' . $preset['id'] . ' survives scene -> widget settings -> scene unchanged', json_encode( $again['errors'] ) . json_encode( $back['notes'] ) );
}
$hid = Scene::validate( array( 'version' => 2, 'spans' => array( 'mobile' => 2 ), 'layers' => array( array( 'type' => 'text', 'text' => 'x', 'name' => 'N', 'hidden' => true ) ) ) )['scene'];
$bk  = Scene::validate( \ScrollCraftWP\Elementor_Scene::from_settings( \ScrollCraftWP\Elementor_Scene::to_settings( $hid ) )['scene'] );
$want = $hid['spans'];
$want['tablet'] = (float) $hid['span'];
$want['mobile'] = (float) $want['mobile'];
ok( $bk['ok'] && $bk['scene']['layers'] === $hid['layers'] && $bk['scene']['spans'] === $want, 'hidden, names and device lengths survive the widget round trip (an unset tablet length resolves to the desktop one)' );

// Global colours: a chosen global is replaced by its current plain colour; anything else is left alone.
$pal = array( 'primary' => '#6EC1E4', 'accent' => '#61CE70', 'faded' => '#112233AA', 'evil' => 'red' );
$g   = Elementor_Scene::resolve_global_colors(
	array( 'color_canvas' => '#000000', 'color_ink' => '#ffffff', 'color_accent' => '#123456', '__globals__' => array( 'color_canvas' => 'globals/colors?id=primary', 'color_accent' => 'globals/colors?id=accent' ) ),
	$pal
);
ok( '#6ec1e4' === $g['color_canvas'] && '#61ce70' === $g['color_accent'] && '#ffffff' === $g['color_ink'], 'global colours resolve to the kit colour; other controls keep their value' );
$g = Elementor_Scene::resolve_global_colors( array( 'color_canvas' => '#000000', '__globals__' => array( 'color_canvas' => 'globals/colors?id=faded', 'color_ink' => 'globals/colors?id=evil', 'color_accent' => 'globals/colors?id=missing' ) ), $pal );
ok( '#000000' === $g['color_canvas'], 'a global with transparency is not used; the control value stays' );
$g = Elementor_Scene::resolve_global_colors( array( 'color_ink' => '#abcdef', '__globals__' => array( 'color_ink' => 'globals/colors?id=evil', 'color_accent' => 'globals/colors?id=missing' ) ), $pal );
ok( '#abcdef' === $g['color_ink'] && ! isset( $g['color_accent'] ), 'a non-hex or unknown global is ignored' );
$g = Elementor_Scene::resolve_global_colors( array( 'color_canvas' => '#111111', '__globals__' => array( 'color_canvas' => 'globals/colors?id=primary"><script>', 'title' => 'globals/colors?id=primary' ) ), $pal );
ok( '#111111' === $g['color_canvas'], 'a malformed reference is ignored (no injection path)' );
$g = Elementor_Scene::resolve_global_colors( array( 'color_canvas' => '#111111' ), $pal );
ok( '#111111' === $g['color_canvas'], 'no globals chosen: nothing changes' );
