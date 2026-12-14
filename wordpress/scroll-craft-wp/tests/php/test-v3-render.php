<?php
/**
 * Scene schema v3 rendering: layouts, picture and number layers, inline marks, rollback safety.
 *
 * @package ScrollCraftWP
 */

use ScrollCraftWP\Renderer;
use ScrollCraftWP\Scene;

require_once dirname( __DIR__, 2 ) . '/includes/interface-media-source.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-renderer.php';
require_once __DIR__ . '/media-stub.php';

$m         = new Stub_Media();
$m->images = array( 7 => 'https://example.org/a.jpg', 8 => 'https://example.org/b.jpg' );

$render = static function ( array $in ) use ( $m ): string {
	$r = Scene::validate( $in );
	return $r['ok'] ? Renderer::render( $r['scene'], $m ) : 'INVALID ' . wp_json_encode( $r['errors'] );
};

// Inline marks: only <strong> and <em>, only when the scene opts in, never any other markup.
$on  = $render( array( 'version' => 3, 'inlineFormat' => true, 'layers' => array( array( 'type' => 'text', 'text' => 'A **bold** and *italic* word' ) ) ) );
$off = $render( array( 'version' => 3, 'layers' => array( array( 'type' => 'text', 'text' => 'A **bold** and *italic* word' ) ) ) );
ok( str_contains( $on, 'A <strong>bold</strong> and <em>italic</em> word' ), 'inline marks render when the scene opts in' );
ok( str_contains( $off, 'A **bold** and *italic* word' ) && ! str_contains( $off, '<strong>' ), 'without the opt-in the asterisks stay literal (old scenes never change)' );
$odd = $render( array( 'version' => 3, 'inlineFormat' => true, 'layers' => array( array( 'type' => 'text', 'text' => "5 * 3 * 2 and ** alone and *a*b and 2*3\n**second** line" ) ) ) );
ok( ! str_contains( $odd, '<em>5' ) && str_contains( $odd, '<br><strong>second</strong> line' ), 'stray asterisks and arithmetic are left alone; line breaks keep working' );
$attack = $render( array( 'version' => 3, 'inlineFormat' => true, 'layers' => array( array( 'type' => 'text', 'text' => '**"><img src=x onerror=alert(1)>**' ) ) ) );
ok( str_starts_with( $attack, 'INVALID' ), 'markup inside bold text is still refused by the validator' );
$amp = $render( array( 'version' => 3, 'inlineFormat' => true, 'layers' => array( array( 'type' => 'heading', 'text' => '**Tom & "Jerry"**' ) ) ) );
ok( str_contains( $amp, '<strong>Tom &amp; &quot;Jerry&quot;</strong>' ) || str_contains( $amp, '<strong>Tom &amp; &#039;' ) || str_contains( $amp, '<strong>Tom &amp;' ), 'marked text is escaped before the tags are added' );
$words = $render( array( 'version' => 3, 'inlineFormat' => true, 'layers' => array( array( 'type' => 'heading', 'text' => 'Make **it** loud', 'effect' => 'kinetic' ) ) ) );
ok( ! str_contains( $words, '<strong>' ), 'word-by-word headings never carry inline marks (the engine splits their words)' );
ok( 1 === Scene::minimal_version( Scene::validate( array( 'version' => 3, 'inlineFormat' => true, 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) )['scene'] ) - 2, 'inline marks need version 3' );

// Pictures: a described image carries its alt, a decorative one an empty alt, a placeholder renders nothing.
$pic = $render( array( 'version' => 3, 'layout' => 'split', 'layers' => array( array( 'type' => 'image', 'image' => 7, 'alt' => 'A red door', 'text' => 'The door' ), array( 'type' => 'heading', 'text' => 'Hi' ) ) ) );
ok( str_contains( $pic, 'alt="A red door"' ) && str_contains( $pic, 'The door' ) && str_contains( $pic, 'scroll-craft--layout-split' ), 'split layout renders the described picture, its caption and the layout class' );
$decor = $render( array( 'version' => 3, 'layers' => array( array( 'type' => 'image', 'image' => 8, 'decorative' => true ), array( 'type' => 'text', 'text' => 'x' ) ) ) );
ok( str_contains( $decor, 'alt=""' ), 'a decorative picture has an empty alt' );
$noalt = Scene::validate( array( 'version' => 3, 'layers' => array( array( 'type' => 'image', 'image' => 7 ), array( 'type' => 'text', 'text' => 'x' ) ) ) );
ok( ! $noalt['ok'], 'a visible picture without a description or the decorative flag is refused' );
$wait = $render( array( 'version' => 3, 'layers' => array( array( 'type' => 'image', 'hidden' => true, 'name' => 'Photo' ), array( 'type' => 'text', 'text' => 'x' ) ) ) );
ok( ! str_contains( $wait, '<img' ) && str_contains( $wait, 'x' ), 'a hidden placeholder picture renders nothing and does not stop the scene' );
$gone = Renderer::render( Scene::validate( array( 'version' => 3, 'layout' => 'gallery', 'layers' => array( array( 'type' => 'image', 'image' => 999, 'alt' => 'Missing file' ) ) ) )['scene'], $m );
ok( ! str_contains( $gone, '<img' ), 'a picture whose file is gone renders no broken image' );

// Numbers: the real final value is in the HTML for search engines and visitors without JavaScript.
$stat = $render( array( 'version' => 3, 'layers' => array( array( 'type' => 'stat', 'text' => 'Meals', 'value' => 48000, 'suffix' => '+' ) ) ) );
ok( str_contains( $stat, '>48,000</span>+' ) && str_contains( $stat, 'Meals' ), 'a counting number carries its final value in the HTML' );

// Layouts: every layout name renders, and the default stage keeps the exact original root class.
foreach ( array( 'hero', 'cta', 'split', 'gallery', 'horizontal', 'sequence', 'typographic', 'parallax', 'product', 'reveal' ) as $lay ) {
	$h = $render( array( 'version' => 3, 'layout' => $lay, 'layers' => array( array( 'type' => 'image', 'image' => 7, 'alt' => 'Pic' ), array( 'type' => 'heading', 'text' => 'Hello' ) ) ) );
	ok( str_contains( $h, 'scroll-craft--layout-' . $lay ) && str_contains( $h, 'Hello' ) && ! str_contains( $h, '<script' ), 'layout ' . $lay . ' renders' );
}
$stage = $render( array( 'version' => 2, 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) );
ok( str_contains( $stage, 'class="sc-root scroll-craft"' ) || str_contains( $stage, 'class="sc-root scroll-craft ' ) , 'the default stage layout keeps the original root classes' );

// Rollback safety: a scene that uses nothing new is saved as version 2, so 0.3.x can still read it.
$plain = Scene::validate( array( 'version' => 3, 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) )['scene'];
ok( 2 === Scene::to_input( $plain )['version'], 'a version 3 scene that uses no version 3 feature is saved as version 2' );
$uses = Scene::validate( array( 'version' => 3, 'layout' => 'hero', 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) )['scene'];
ok( 3 === Scene::to_input( $uses )['version'], 'a scene that uses a layout is saved as version 3' );
foreach ( array( 'layout' => 'hero', 'motionControl' => true, 'inlineFormat' => true ) as $k => $v ) {
	ok( ! Scene::validate( array( 'version' => 2, $k => $v, 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ) )['ok'], 'version 2 scenes refuse the version 3 key ' . $k );
}

// Round trip: to_input -> validate gives the same scene (nothing is lost or invented).
foreach ( array( $plain, $uses, Scene::validate( array( 'version' => 3, 'layout' => 'gallery', 'inlineFormat' => true, 'motionControl' => true, 'layers' => array( array( 'type' => 'image', 'image' => 7, 'alt' => 'A', 'depth' => 0.3, 'scaleTo' => 1.5, 'rotateTo' => -5, 'ease' => 'expo', 'fx' => 'zoom' ), array( 'type' => 'stat', 'text' => 'N', 'value' => 5, 'ease' => 'back' ) ) ) )['scene'] ) as $i => $sc ) {
	$again = Scene::validate( Scene::to_input( $sc ) );
	ok( $again['ok'] && wp_json_encode( $again['scene'] ) === wp_json_encode( $sc ), 'scene ' . $i . ' survives to_input -> validate unchanged', wp_json_encode( $again['errors'] ) );
}

// Exchange: pictures in layers travel as roles (never IDs), and importing with a mapping puts them back.
require_once dirname( __DIR__, 2 ) . '/includes/class-scene-exchange.php';
use ScrollCraftWP\Scene_Exchange;
$sc  = Scene::validate( array( 'version' => 3, 'layout' => 'gallery', 'layers' => array( array( 'type' => 'image', 'image' => 7, 'alt' => 'A red door' ), array( 'type' => 'heading', 'text' => 'Doors' ), array( 'type' => 'image', 'image' => 8, 'alt' => 'Blue' ) ) ) )['scene'];
$env = Scene_Exchange::export( $sc, 'Doors', '', static fn( int $id, string $k ): array => array( 'filename' => 'door-' . $id . '.jpg', 'mime' => 'image/jpeg' ) );
$js  = Scene_Exchange::to_json( $env );
ok( ! preg_match( '/"image":\s*\d/', $js ) && ! str_contains( $js, '"image": 7' ), 'an export never carries an attachment ID' );
ok( array( 'layer.image.0', 'layer.image.2' ) === array_column( $env['media'], 'role' ), 'each picture layer is listed as a layer.image.N need' );
$parsed = Scene_Exchange::parse( $js );
ok( $parsed['ok'] && 2 === count( $parsed['needs'] ), 'the export parses back with two needs', wp_json_encode( $parsed['errors'] ) );
$applied = Scene_Exchange::apply_media( $parsed['scene'], $parsed['needs'], array( 'layer.image.0' => 7 ), static fn( int $id, string $k ): bool => 7 === $id );
ok( 7 === $applied['scene']['layers'][0]['image'] && false === $applied['scene']['layers'][0]['hidden'] && 1 === count( $applied['missing'] ), 'a mapped picture goes into its layer and shows itself; the unmapped one is still missing' );
ok( true === $applied['scene']['layers'][2]['hidden'] && null === $applied['scene']['layers'][2]['image'], 'an unmapped picture stays a hidden placeholder' );
$bad = str_replace( 'layer.image.0', 'layer.image.99', $js );
ok( ! Scene_Exchange::parse( $bad )['ok'], 'a layer role beyond the layer limit is refused' );
$bad2 = str_replace( '"filename": "door-7.jpg"', '"filename": "shell.php.png"', $js );
ok( ! Scene_Exchange::parse( $bad2 )['ok'], 'executable names are refused for picture roles too' );
