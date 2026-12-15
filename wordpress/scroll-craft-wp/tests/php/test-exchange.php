<?php
/**
 * Scene import/export tests (SIMULATED: no WordPress). The security-relevant ones are named "SEC:".
 */

use ScrollCraftWP\Scene;
use ScrollCraftWP\Scene_Exchange;

require_once dirname( __DIR__, 2 ) . '/includes/class-scene-exchange.php';

function sc_env( array $over = array() ): array {
	return array_replace_recursive(
		array(
			'format'           => 'scroll-craft-scene',
			'exchange_version' => 1,
			'name'             => 'Demo',
			'scene'            => array(
				'version' => 2,
				'layers'  => array( array( 'type' => 'heading', 'text' => 'Hi' ) ),
			),
			'media'            => array(),
		),
		$over
	);
}
function sc_parse( array $env ): array {
	return Scene_Exchange::parse( json_encode( $env ) );
}
function sc_codes( array $r ): array {
	return array_map( static fn( $e ) => $e['path'] . '|' . $e['code'], $r['errors'] );
}

// Round trip, with media IDs stripped and described instead.
$scene = Scene::validate( array(
	'version'    => 2,
	'title'      => 'Story',
	'span'       => 5,
	'spans'      => array( 'mobile' => 2.5 ),
	'background' => array( 'type' => 'video', 'video' => 77, 'poster' => 78, 'overlay' => 0.4 ),
	'palette'    => array( 'accent' => '#ff0000' ),
	'layers'     => array(
		array( 'type' => 'heading', 'text' => 'A', 'name' => 'Lead', 'from' => 0.1, 'to' => 0.6 ),
		array( 'type' => 'text', 'text' => 'Hidden one', 'hidden' => true ),
		array( 'type' => 'button', 'text' => 'Go', 'url' => '/contact' ),
	),
) )['scene'];
$env   = Scene_Exchange::export(
	$scene,
	'My story',
	'About it',
	static function ( int $id, string $kind ): array {
		return array( 'filename' => '/var/www/secret/uploads/clip-' . $id . '.mp4', 'mime' => 'video' === $kind ? 'video/mp4' : 'image/jpeg', 'width' => 1280, 'height' => 720, 'alt' => 'A clip' );
	},
	'scroll-craft-wp 0.3.0'
);
$json  = Scene_Exchange::to_json( $env );
ok( str_contains( $json, '"format": "scroll-craft-scene"' ), 'export carries the format marker' );
ok( ! preg_match( '/"(image|video|poster)"\s*:\s*\d/', $json ), 'SEC: export holds no attachment IDs' );
ok( ! str_contains( $json, '/var/www' ) && ! str_contains( $json, 'secret' ), 'SEC: export holds no server paths (file names are reduced to a base name)' );
ok( ! preg_match( '#https?://#', $json ), 'export holds no URLs of its own (only button links the author wrote)' );
foreach ( array( 'author', 'user', 'email', 'password', 'token', 'key', 'siteurl', 'home' ) as $leak ) {
	ok( ! preg_match( '/"' . $leak . '[a-z_]*"\s*:/i', $json ), 'SEC: export has no "' . $leak . '" field' );
}
$back = Scene_Exchange::parse( $json );
ok( $back['ok'], 'an exported file imports', json_encode( $back['errors'] ) );
ok( 'My story' === $back['name'] && 'About it' === $back['description'], 'name and description survive' );
ok( 'color' === $back['scene']['background']['type'] && 0.4 === $back['scene']['background']['overlay'], 'imported scene has a safe colour background until media is attached' );
ok( 2 === count( $back['needs'] ) && 'background.video' === $back['needs'][0]['role'] && 'clip-77.mp4' === $back['needs'][0]['filename'], 'import lists the media it needs by role and file name' );
ok( true === $back['scene']['layers'][1]['hidden'] && 'Lead' === $back['scene']['layers'][0]['name'], 'hidden state and layer names survive the round trip (nothing silently dropped)' );
ok( 2.5 === $back['scene']['spans']['mobile'] && 'Story' === $back['scene']['title'], 'device spans and title survive the round trip' );

// Attaching media on import.
$applied = Scene_Exchange::apply_media( $back['scene'], $back['needs'], array( 'background.video' => 5, 'background.poster' => 6 ), static fn( int $id, string $k ): bool => true );
ok( 'video' === $applied['scene']['background']['type'] && 5 === $applied['scene']['background']['video'] && 6 === $applied['scene']['background']['poster'] && ! $applied['missing'], 'mapped media becomes the background' );
ok( Scene::validate( Scene::to_input( $applied['scene'] ) )['ok'], 'the scene with media attached still validates in its stored form' );
$rt = Scene::validate( Scene::to_input( $scene ) );
ok( $rt['ok'] && $rt['scene'] === $scene, 'to_input then validate returns the identical scene' );
$denied = Scene_Exchange::apply_media( $back['scene'], $back['needs'], array( 'background.video' => 5 ), static fn( int $id, string $k ): bool => false );
ok( 'color' === $denied['scene']['background']['type'] && 2 === count( $denied['missing'] ), 'SEC: an attachment the user may not use is refused, the scene stays on a colour' );
$nomap = Scene_Exchange::apply_media( $back['scene'], $back['needs'], array(), static fn( int $id, string $k ): bool => true );
ok( 2 === count( $nomap['missing'] ), 'no mapping means every need is reported missing' );

// A v1 scene inside an envelope (older plugin content) imports and is normalised.
$old = sc_parse( sc_env( array( 'scene' => array( 'version' => 1, 'layers' => array( array( 'type' => 'text', 'text' => 'old' ) ) ) ) ) );
ok( $old['ok'] && 4 === $old['scene']['version'], 'a version 1 scene in an envelope is accepted and normalised to 4' );

// Hostile and malformed input. Each must be rejected with a code, never stored.
$bad = array(
	'not json'                     => array( '{nope', '|type' ),
	'array root'                   => array( '[1,2]', '|type' ),
	'empty object'                 => array( '{}', '|type' ),
	'wrong format'                 => array( json_encode( sc_env( array( 'format' => 'elementor-template' ) ) ), 'format|enum' ),
	'newer exchange version'       => array( json_encode( sc_env( array( 'exchange_version' => 2 ) ) ), 'exchange_version|enum' ),
	'plain scene (no envelope)'    => array( json_encode( array( 'version' => 1, 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) ), 'format|enum' ),
);
foreach ( $bad as $label => $case ) {
	$r = Scene_Exchange::parse( $case[0] );
	ok( ! $r['ok'] && null === $r['scene'] && in_array( $case[1], sc_codes( $r ), true ), 'SEC: rejected: ' . $label, json_encode( sc_codes( $r ) ) );
}
$cases = array(
	'unknown envelope key'         => array( sc_env() + array( 'onload' => 'alert(1)' ), 'onload|unknown_key' ),
	'markup in name'               => array( sc_env( array( 'name' => '<script>alert(1)</script>' ) ), 'name|markup_not_allowed' ),
	'control chars in name'        => array( sc_env( array( 'name' => "a\x00b" ) ), 'name|format' ),
	'name too long'                => array( sc_env( array( 'name' => str_repeat( 'a', 121 ) ) ), 'name|length' ),
	'attachment id in scene'       => array( sc_env( array( 'scene' => array( 'background' => array( 'type' => 'image', 'image' => 5 ) ) ) ), 'scene.background.image|not_allowed' ),
	'script key in scene'          => array( sc_env( array( 'scene' => array( 'script' => 'x' ) ) ), 'scene.script|unsupported_feature' ),
	'javascript: link'             => array( sc_env( array( 'scene' => array( 'layers' => array( array( 'type' => 'button', 'text' => 'x', 'url' => 'javascript:alert(1)' ) ) ) ) ), 'scene.layers[0].url|format' ),
	'html in layer text'           => array( sc_env( array( 'scene' => array( 'layers' => array( array( 'type' => 'text', 'text' => '<img src=x onerror=1>' ) ) ) ) ), 'scene.layers[0].text|markup_not_allowed' ),
	'url inside a media entry'     => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.jpg', 'mime' => 'image/jpeg', 'url' => 'https://evil.example/a.jpg' ) ) ) ), 'media[0].url|unknown_key' ),
	'path in media file name'      => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => '../../wp-config.php', 'mime' => 'image/jpeg' ) ) ) ), 'media[0].filename|format' ),
	'hidden file name'             => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => '.htaccess', 'mime' => 'image/jpeg' ) ) ) ), 'media[0].filename|format' ),
	'php extension with an image mime' => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'shell.php', 'mime' => 'image/png' ) ) ) ), 'media[0].filename|format' ),
	'executable extension hidden in the middle' => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'shell.php.png', 'mime' => 'image/png' ) ) ) ), 'media[0].filename|format' ),
	'html extension with a video mime' => array( sc_env( array( 'media' => array( array( 'role' => 'background.video', 'kind' => 'video', 'filename' => 'page.html.mp4', 'mime' => 'video/mp4' ) ) ) ), 'media[0].filename|format' ),
	'file name without an extension' => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'photo', 'mime' => 'image/png' ) ) ) ), 'media[0].filename|format' ),
	'image extension on a video entry' => array( sc_env( array( 'media' => array( array( 'role' => 'background.video', 'kind' => 'video', 'filename' => 'a.png', 'mime' => 'video/mp4' ) ) ) ), 'media[0].filename|format' ),
	'executable mime'              => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.php', 'mime' => 'application/x-php' ) ) ) ), 'media[0].mime|enum' ),
	'svg is not an allowed image'  => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.svg', 'mime' => 'image/svg+xml' ) ) ) ), 'media[0].mime|enum' ),
	'unknown media role'           => array( sc_env( array( 'media' => array( array( 'role' => 'logo', 'kind' => 'image', 'filename' => 'a.png', 'mime' => 'image/png' ) ) ) ), 'media[0].role|enum' ),
	'kind does not match role'     => array( sc_env( array( 'media' => array( array( 'role' => 'background.video', 'kind' => 'image', 'filename' => 'a.mp4', 'mime' => 'video/mp4' ) ) ) ), 'media[0].kind|enum' ),
	'huge dimensions'              => array( sc_env( array( 'media' => array( array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.jpg', 'mime' => 'image/jpeg', 'width' => 99999 ) ) ) ), 'media[0].width|range' ),
);
foreach ( $cases as $label => $case ) {
	$r = sc_parse( $case[0] );
	ok( ! $r['ok'] && null === $r['scene'] && in_array( $case[1], sc_codes( $r ), true ), 'SEC: rejected: ' . $label, json_encode( sc_codes( $r ) ) );
}
$dup = sc_env( array( 'media' => array(
	array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.jpg', 'mime' => 'image/jpeg' ),
	array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'b.jpg', 'mime' => 'image/jpeg' ),
) ) );
ok( ! sc_parse( $dup )['ok'], 'SEC: the same media role twice is rejected' );
$many = sc_env( array( 'media' => array_fill( 0, 16, array( 'role' => 'background.image', 'kind' => 'image', 'filename' => 'a.jpg', 'mime' => 'image/jpeg' ) ) ) );
ok( in_array( 'media|too_many', sc_codes( sc_parse( $many ) ), true ), 'SEC: too many media entries are rejected' );

$big = sc_env();
$big['scene']['layers'][0]['text'] = str_repeat( 'a', Scene_Exchange::MAX_BYTES );
ok( 'too_large' === ( Scene_Exchange::parse( json_encode( $big ) )['errors'][0]['code'] ?? '' ), 'SEC: an oversize file is rejected before it is decoded' );
$deep = str_repeat( '[', 40 ) . str_repeat( ']', 40 );
ok( ! Scene_Exchange::parse( '{"format":"scroll-craft-scene","exchange_version":1,"scene":' . $deep . '}' )['ok'], 'SEC: deeply nested input is rejected' );
ok( ! Scene_Exchange::parse( "\xFF\xFE{}" )['ok'], 'SEC: invalid UTF-8 is rejected' );
ok( Scene_Exchange::parse( "\xEF\xBB\xBF" . json_encode( sc_env() ) )['ok'], 'a UTF-8 byte-order mark (some editors add one) is tolerated' );
ok( ! Scene_Exchange::parse( 123 )['ok'] && ! Scene_Exchange::parse( null )['ok'], 'non-string input is rejected' );
$proto = Scene_Exchange::parse( '{"format":"scroll-craft-scene","exchange_version":1,"__proto__":{"x":1},"scene":{"version":2,"layers":[{"type":"text","text":"x"}]}}' );
ok( ! $proto['ok'], 'SEC: __proto__ / constructor style keys are rejected as unknown keys' );
ok( 'media' === Scene_Exchange::safe_filename( '../..\\' ) && 'a.jpg' === Scene_Exchange::safe_filename( '/x/y/a.jpg' ) && 'a.jpg' === Scene_Exchange::safe_filename( '.a.jpg' ), 'safe_filename reduces paths to a plain base name' );

// An odd attachment name still exports as a name the importer accepts (round trip never trips over its own output).
foreach ( array( 'noext', 'weird name!!.PHP', 'a.php.jpg', '...', 'Ünïcode föto.JPG' ) as $odd ) {
	$env = Scene_Exchange::export(
		Scene::validate( array( 'version' => 2, 'background' => array( 'type' => 'image', 'image' => 5 ), 'layers' => array( array( 'type' => 'heading', 'text' => 'x' ) ) ) )['scene'],
		'n',
		'',
		static fn( int $id, string $kind ): array => array( 'filename' => $odd, 'mime' => 'image/jpeg' )
	);
	$back = Scene_Exchange::parse( Scene_Exchange::to_json( $env ) );
	ok( $back['ok'], 'export of attachment named "' . $odd . '" re-imports' . ( $back['ok'] ? '' : ': ' . wp_json_encode( $back['errors'] ) ) );
}

// ------------------------------------------------------------------ rc.2: fidelity (typography, design, media intent)
$rich = Scene::validate( array( 'version' => 4, 'layout' => 'split', 'span' => 4, 'align' => 'center',
	'background' => array( 'type' => 'video', 'video' => 5, 'poster' => 6, 'overlay' => 0.5 ),
	'palette' => array( 'canvas' => '#101820', 'ink' => '#ffffff', 'accent' => '#ff5a36' ),
	'design' => array( 'vpos' => 'middle', 'vposMobile' => 'top', 'alignMobile' => 'center', 'measure' => 40, 'scale' => 0.9, 'stats' => 'row', 'split' => 60, 'ratio' => '4:3', 'mediaHeight' => 65,
		'heading' => array( 'font' => 'Playfair Display', 'weight' => 700, 'size' => 4, 'sizeTablet' => 3, 'sizeMobile' => 2, 'unit' => 'rem', 'lh' => 1.1, 'ls' => -0.02, 'transform' => 'uppercase' ),
		'body' => array( 'font' => 'Inter', 'weight' => 400 ) ),
	'layers' => array( array( 'type' => 'heading', 'text' => 'H', 'textSize' => 1.2, 'align' => 'center' ), array( 'type' => 'stat', 'text' => 'S', 'value' => 9, 'prefix' => '$', 'together' => true ), array( 'type' => 'image', 'image' => 7, 'alt' => 'P', 'x' => 10, 'y' => 20, 'w' => 35 ) ) ) );
ok( $rich['ok'], 'rich scene validates', wp_json_encode( $rich['errors'] ) );
$env  = Scene_Exchange::export( $rich['scene'], 'Rich', '', static fn( int $id, string $k ): ?array => array( 'filename' => $k . '-' . $id . ( 'video' === $k ? '.mp4' : '.jpg' ), 'mime' => 'video' === $k ? 'video/mp4' : 'image/jpeg' ) );
$json = Scene_Exchange::to_json( $env );
$back = Scene_Exchange::parse( $json );
ok( $back['ok'], 'rich export imports', wp_json_encode( $back['errors'] ) );
ok( Scene::design_input( $rich['scene']['design'] ) === Scene::design_input( $back['scene']['design'] ), 'FIDELITY: the whole design (typography, sizes, alignment, proportions) survives export and import' );
ok( $back['scene']['layers'][0]['textSize'] === 1.2 && true === $back['scene']['layers'][1]['together'] && '$' === $back['scene']['layers'][1]['prefix'] && 35.0 === (float) $back['scene']['layers'][2]['w'], 'FIDELITY: piece options and picture placement survive' );
ok( $back['scene']['palette'] === $rich['scene']['palette'] && 0.5 === $back['scene']['background']['overlay'] && 'center' === $back['scene']['align'] && 'split' === $back['scene']['layout'], 'FIDELITY: colours, overlay, alignment and layout survive' );
ok( 'color' === $back['scene']['background']['type'] && 'video' === $back['scene']['background']['want'], 'REMAP: a video background comes back as a colour that WANTS a video, so the intent is not lost' );
$roles = array_column( $back['needs'], 'role' );
ok( in_array( 'background.video', $roles, true ) && in_array( 'background.poster', $roles, true ) && in_array( 'layer.image.2', $roles, true ), 'REMAP: every missing file is listed by role', wp_json_encode( $roles ) );
ok( array( 'Playfair Display', 'Inter' ) === $back['fonts'], 'fonts the scene names are listed (never downloaded)' );
$ap = Scene_Exchange::apply_media( $back['scene'], $back['needs'], array( 'background.video' => 11, 'background.poster' => 12, 'layer.image.2' => 13 ), static fn( int $id, string $k ): bool => true );
ok( 'video' === $ap['scene']['background']['type'] && empty( $ap['scene']['background']['want'] ) && Scene::validate( Scene::to_input( $ap['scene'] ) )['ok'], 'mapping the media completes the background and clears the requirement' );
$bare = $env; unset( $bare['media'] ); $bare['media'] = array();
$nb = Scene_Exchange::parse( Scene_Exchange::to_json( $bare ) );
ok( $nb['ok'] && in_array( 'background.video', array_column( $nb['needs'], 'role' ), true ), 'REMAP: even a file with no media list still asks for the background video' );
$evil = json_decode( $json, true ); $evil['scene']['design']['heading']['font'] = 'x;}*{display:none';
ok( ! Scene_Exchange::parse( wp_json_encode( $evil ) )['ok'], 'SEC: an import with an unsafe font name is refused' );
$evil = json_decode( $json, true ); $evil['scene']['design']['heading']['font'] = 'url(//evil.test/f.woff)';
ok( ! Scene_Exchange::parse( wp_json_encode( $evil ) )['ok'], 'SEC: a font URL is refused (nothing is ever fetched)' );
// A scene that is still waiting for its media keeps asking after being exported again (site A to B to C): the requirement must not be lost on the second hop.
$hop1 = Scene::validate( array( 'version' => 4, 'title' => 'hop', 'span' => 3, 'background' => array( 'type' => 'color', 'want' => 'video' ), 'layers' => array( array( 'type' => 'heading', 'text' => 'S' ) ) ) );
$hop2 = Scene_Exchange::parse( wp_json_encode( Scene_Exchange::export( $hop1['scene'], 'hop' ) ) );
ok( $hop2['ok'] && 'video' === ( $hop2['scene']['background']['want'] ?? '' ), 'REMAP: a scene already waiting for a video still wants it after another export and import' );
ok( in_array( 'background.video', array_column( $hop2['needs'], 'role' ), true ), 'REMAP: and the second import lists the video as required' );
