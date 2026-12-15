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
ok( isset( $r['scene']['background'] ) && 'color' === $r['scene']['background']['type'] && empty( $r['scene']['background']['image'] ) && 1 === count( $r['notes'] ), 'a bare URL is not accepted; user is told to choose from the library' );
ok( 'image' === ( $r['scene']['background']['want'] ?? '' ), 'rc.2: the intended background type is kept (want) so the missing picture is a visible requirement, not a silent loss' );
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


// ------------------------------------------------------------------ rc.2: layout, typography and grouping (scene version 4)
$base = array( 'layers' => array( array( 'layer_type' => 'heading', 'layer_text' => 'H' ), array( 'layer_type' => 'stat', 'layer_text' => 'Raised', 'stat_value' => 5, 'stat_prefix' => '$', 'stat_suffix' => 'M' ) ) );
$r    = sc_el( $base + array(
	'text_vpos' => 'middle', 'text_vpos_tablet' => 'top', 'text_vpos_mobile' => 'bottom', 'text_position_tablet' => 'center', 'text_position_mobile' => 'left',
	'stats_layout' => 'grid', 'stats_cols' => 3, 'type_scale' => $pct( 90 ), 'scene_layout' => 'split', 'split_picture' => $pct( 60 ),
	'media_ratio' => '4:3', 'media_fit' => 'contain', 'media_height' => $pct( 70 ), 'text_width' => array( 'unit' => 'px', 'size' => 576 ),
), 'design' );
$d = $r['scene']['design'] ?? array();
ok( 'middle' === ( $d['vpos'] ?? '' ) && 'top' === ( $d['vposTablet'] ?? '' ) && 'bottom' === ( $d['vposMobile'] ?? '' ), 'vertical position per device is exported' );
ok( 'center' === ( $d['alignTablet'] ?? '' ) && 'left' === ( $d['alignMobile'] ?? '' ), 'alignment per device is exported' );
ok( 'grid' === ( $d['stats'] ?? '' ) && 3 === ( $d['statCols'] ?? 0 ) && 0.9 === ( $d['scale'] ?? 0 ) && 60.0 === (float) ( $d['split'] ?? 0 ), 'stats layout, columns, scale and split are exported' );
ok( '4:3' === ( $d['ratio'] ?? '' ) && 'contain' === ( $d['fit'] ?? '' ) && 70.0 === (float) ( $d['mediaHeight'] ?? 0 ) && 36.0 === (float) ( $d['measure'] ?? 0 ), 'ratio, fit, height and text width (px to rem) are exported' );
ok( '$' === $r['scene']['layers'][1]['prefix'], 'stat prefix is exported' );
ok( Scene::validate( $r['scene'] )['ok'], 'the design the widget produces validates', wp_json_encode( Scene::validate( $r['scene'] )['errors'] ) );

$r  = sc_el( $base + array(
	'typo_heading_typography' => 'custom', 'typo_heading_font_family' => 'Playfair Display', 'typo_heading_font_weight' => '700',
	'typo_heading_font_size' => array( 'unit' => 'px', 'size' => 72 ), 'typo_heading_font_size_tablet' => array( 'unit' => 'px', 'size' => 48 ), 'typo_heading_font_size_mobile' => array( 'unit' => 'px', 'size' => 32 ),
	'typo_heading_line_height' => array( 'unit' => 'em', 'size' => 1.05 ), 'typo_heading_letter_spacing' => array( 'unit' => 'px', 'size' => -1.44 ), 'typo_heading_text_transform' => 'uppercase',
	'typo_text_font_family' => 'Inter', 'typo_text_font_size' => array( 'unit' => 'vw', 'size' => 1.2 ), 'typo_text_font_weight' => 'normal',
), 'typography' );
$h = $r['scene']['design']['heading'] ?? array();
ok( 'Playfair Display' === ( $h['font'] ?? '' ) && 700 === ( $h['weight'] ?? 0 ) && 'rem' === ( $h['unit'] ?? '' ) && 4.5 === ( $h['size'] ?? 0 ) && 3.0 === ( $h['sizeTablet'] ?? 0 ) && 2.0 === ( $h['sizeMobile'] ?? 0 ), 'heading font, weight and responsive sizes (px to rem) are exported', wp_json_encode( $h ) );
ok( 1.05 === ( $h['lh'] ?? 0 ) && -0.02 === ( $h['ls'] ?? 0 ) && 'uppercase' === ( $h['transform'] ?? '' ), 'line height, letter spacing (px to em) and transform are exported', wp_json_encode( $h ) );
$b = $r['scene']['design']['body'] ?? array();
ok( 'Inter' === ( $b['font'] ?? '' ) && 'vw' === ( $b['unit'] ?? '' ) && 1.2 === ( $b['size'] ?? 0 ) && 400 === ( $b['weight'] ?? 0 ), 'body typography in vw keeps its unit', wp_json_encode( $b ) );
ok( Scene::validate( $r['scene'] )['ok'], 'exported typography validates' );

$r = sc_el( $base + array( 'typo_heading_font_family' => 'Arial;}body{display:none', 'typo_heading_font_size' => array( 'unit' => 'px', 'size' => 40 ) ), 'bad font' );
ok( ! isset( $r['scene']['design']['heading']['font'] ) && Scene::validate( $r['scene'] )['ok'] && count( $r['notes'] ) >= 1, 'SEC: an unsafe font family name is refused with a note, never exported' );
$r = sc_el( $base + array( 'text_width' => array( 'unit' => '%', 'size' => 60 ), '__globals__' => array( 'typo_heading_typography' => 'globals/typography?id=primary' ) ), 'approx' );
ok( count( $r['notes'] ) >= 2, 'approximate width and global typography are each reported', wp_json_encode( $r['notes'] ) );

// Pieces: grouping, size, alignment and picture placement count only while the advanced switch is on.
$r = sc_el( array( 'scene_layout' => 'sequence', 'layers' => array(
	array( 'layer_type' => 'heading', 'layer_text' => 'One' ),
	array( 'layer_type' => 'text', 'layer_text' => 'Two', 'layer_advanced' => 'yes', 'layer_together' => 'yes', 'layer_size' => $pct( 120 ), 'layer_align' => 'center' ),
	array( 'layer_type' => 'text', 'layer_text' => 'Three', 'layer_together' => 'yes', 'layer_size' => $pct( 200 ), 'layer_align' => 'right' ),
	array( 'layer_type' => 'image', 'layer_picture' => array( 'id' => 9 ), 'layer_alt' => 'A', 'layer_advanced' => 'yes', 'layer_x' => $pct( 10 ), 'layer_y' => $pct( 20 ), 'layer_w' => $pct( 40 ) ),
) ), 'pieces' );
$ly = $r['scene']['layers'];
ok( true === ( $ly[1]['together'] ?? false ) && 1.2 === ( $ly[1]['textSize'] ?? 0 ) && 'center' === ( $ly[1]['align'] ?? '' ), 'advanced piece options are exported' );
ok( ! isset( $ly[2]['together'] ) && ! isset( $ly[2]['textSize'] ) && ! isset( $ly[2]['align'] ), 'values left behind with the advanced switch off are ignored' );
ok( 10.0 === (float) ( $ly[3]['x'] ?? 0 ) && 20.0 === (float) ( $ly[3]['y'] ?? 0 ) && 40.0 === (float) ( $ly[3]['w'] ?? 0 ), 'picture placement is exported' );
ok( Scene::validate( $r['scene'] )['ok'], 'pieces validate' );

// Round trip: scene -> widget settings -> scene keeps the design.
$scene = array( 'version' => 4, 'layout' => 'split', 'span' => 3, 'design' => array( 'vpos' => 'middle', 'alignMobile' => 'center', 'stats' => 'row', 'split' => 40, 'ratio' => '3:2', 'scale' => 1.1,
	'heading' => array( 'font' => 'Georgia', 'weight' => 600, 'size' => 4, 'sizeTablet' => 3, 'sizeMobile' => 2, 'unit' => 'rem', 'lh' => 1.1, 'ls' => -0.02, 'transform' => 'uppercase' ) ),
	'layers' => array( array( 'type' => 'heading', 'text' => 'H' ), array( 'type' => 'stat', 'text' => 'S', 'value' => 3, 'prefix' => '$', 'together' => true, 'textSize' => 1.3, 'align' => 'center' ) ) );
$v     = Scene::validate( $scene );
ok( $v['ok'], 'round-trip source validates', wp_json_encode( $v['errors'] ) );
$set   = Elementor_Scene::to_settings( $v['scene'] );
$back  = Elementor_Scene::from_settings( $set );
$v2    = Scene::validate( $back['scene'] );
ok( $v2['ok'], 'round-tripped scene validates', wp_json_encode( $v2['errors'] ) );
ok( Scene::design_input( $v['scene']['design'] ) === Scene::design_input( $v2['scene']['design'] ), 'scene -> Elementor settings -> scene keeps the whole design', wp_json_encode( array( Scene::design_input( $v['scene']['design'] ), Scene::design_input( $v2['scene']['design'] ?? array() ) ) ) );
ok( 'center' === $v2['scene']['layers'][1]['align'] && true === $v2['scene']['layers'][1]['together'] && 1.3 === $v2['scene']['layers'][1]['textSize'] && '$' === $v2['scene']['layers'][1]['prefix'], 'piece options survive the round trip' );
