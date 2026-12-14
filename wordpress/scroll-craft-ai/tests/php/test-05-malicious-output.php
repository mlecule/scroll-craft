<?php
/**
 * Untrusted model output: every hostile or malformed answer is rejected and NOTHING is saved.
 * The provider is a scripted double registered through the real `scroll_craft_ai_providers` filter.
 */

use ScrollCraftAI\Content_Guard;
use ScrollCraftAI\Patch;

add_filter(
	'scroll_craft_ai_providers',
	static function ( $list ) {
		$list[] = new Scripted_Provider();
		return $list;
	}
);
sc_settings( array( 'provider' => 'scripted', 'max_scene_chars' => 5000 ) );
$store = new Memory_Store();
$sid   = $store->add(
	'Existing',
	sc_scene(
		array(
			'layers' => array(
				array(
					'type'   => 'heading',
					'text'   => 'Head',
					'effect' => 'rise',
				),
				array(
					'type' => 'text',
					'text' => 'Body',
				),
			),
		)
	)
);
sc_login( 1, sc_admin_caps( array( $sid ) ) );
$svc = sc_service( $store );

$layer = static fn( array $over = array() ) => array_merge(
	array(
		'type' => 'text',
		'text' => 'ok',
	),
	$over
);
$wrap  = static fn( array $layers, array $root = array() ) => array(
	'name'  => 'x',
	'scene' => sc_scene( array_merge( array( 'layers' => $layers ), $root ) ),
);

$cases = array(
	'script tag in heading'        => array( 'create_scene', $wrap( array( $layer( array( 'type' => 'heading', 'text' => '<script>alert(1)</script>' ) ) ) ) ),
	'img onerror tag'              => array( 'create_scene', $wrap( array( $layer( array( 'text' => '<img src=x onerror=alert(1)>' ) ) ) ) ),
	'javascript: button url'       => array( 'create_scene', $wrap( array( $layer( array( 'type' => 'button', 'text' => 'Go', 'url' => 'javascript:alert(1)' ) ) ) ) ),
	'obfuscated javascript:'       => array( 'create_scene', $wrap( array( $layer( array( 'text' => "java\tscript:alert(1)" ) ) ) ) ),
	'entity javascript:'           => array( 'create_scene', $wrap( array( $layer( array( 'text' => '&#106;avascript:alert(1)' ) ) ) ) ),
	'data: url'                    => array( 'create_scene', $wrap( array( $layer( array( 'type' => 'button', 'text' => 'Go', 'url' => 'data:text/html;base64,PHNjcmlwdD4=' ) ) ) ) ),
	'event handler text'           => array( 'create_scene', $wrap( array( $layer( array( 'text' => 'x" onmouseover="alert(1)' ) ) ) ) ),
	'php tag'                      => array( 'create_scene', $wrap( array( $layer( array( 'text' => '<?php system($_GET[1]); ?>' ) ) ) ) ),
	'shortcode'                    => array( 'create_scene', $wrap( array( $layer( array( 'text' => '[embed]http://x[/embed]' ) ) ) ) ),
	'unknown root key'             => array( 'create_scene', $wrap( array( $layer() ), array( 'customcss' => 'body{}' ) ) ),
	'unknown layer key'            => array( 'create_scene', $wrap( array( $layer( array( 'html' => 'b' ) ) ) ) ),
	'__proto__ key'                => array( 'create_scene', json_decode( '{"name":"x","scene":{"__proto__":{"polluted":true},"version":2,"layers":[{"type":"text","text":"ok"}]}}', true ) ),
	'constructor key in layer'     => array( 'create_scene', json_decode( '{"name":"x","scene":{"version":2,"layers":[{"type":"text","text":"ok","constructor":{"prototype":{"x":1}}}]}}', true ) ),
	'heading too long'             => array( 'create_scene', $wrap( array( $layer( array( 'type' => 'heading', 'text' => str_repeat( 'h', 400 ) ) ) ) ) ),
	'too many layers'              => array( 'create_scene', $wrap( array_fill( 0, 13, $layer() ) ) ),
	'oversized scene'              => array( 'create_scene', $wrap( array_fill( 0, 12, $layer( array( 'text' => str_repeat( 'w', 599 ) ) ) ) ) ),
	'layers is a string'           => array( 'create_scene', array( 'name' => 'x', 'scene' => array( 'version' => 2, 'layers' => 'hello' ) ) ),
	'span is text'                 => array( 'create_scene', $wrap( array( $layer() ), array( 'span' => 'wide' ) ) ),
	'bad version'                  => array( 'create_scene', $wrap( array( $layer() ), array( 'version' => 99 ) ) ),
	'bad colour'                   => array( 'create_scene', $wrap( array( $layer() ), array( 'palette' => array( 'canvas' => 'red;background:url(x)' ) ) ) ),
	'scene is a list'              => array( 'create_scene', array( 'name' => 'x', 'scene' => array( 'a', 'b' ) ) ),
	'name is an array'             => array( 'create_scene', array( 'name' => array( 'x' ), 'scene' => sc_scene() ) ),
	'name missing'                 => array( 'create_scene', array( 'scene' => sc_scene() ) ),
	'extra top-level key'          => array( 'create_scene', array( 'name' => 'x', 'scene' => sc_scene(), 'exec' => 'ls' ) ),
	'external link'                => array( 'create_scene', $wrap( array( $layer( array( 'type' => 'button', 'text' => 'Go', 'url' => 'https://phish.example.org/login' ) ) ) ) ),
	'protocol-relative link'       => array( 'create_scene', $wrap( array( $layer( array( 'type' => 'button', 'text' => 'Go', 'url' => '//phish.example.org' ) ) ) ) ),
	'attachment id smuggled'       => array( 'create_scene', $wrap( array( $layer() ), array( 'background' => array( 'type' => 'image', 'image' => 5 ) ) ) ),
	'preset with markup in desc'   => array( 'generate_preset', array( 'name' => 'x', 'description' => 'd<b>', 'scene' => sc_scene() ) ),
	'preset with script scene'     => array( 'generate_preset', array( 'name' => 'x', 'description' => 'd', 'scene' => sc_scene( array( 'layers' => array( $layer( array( 'text' => '<svg onload=1>' ) ) ) ) ) ) ),
);
$expected = array( 'unsafe_output', 'invalid_output', 'invalid_scene', 'link_not_allowed', 'media_not_allowed', 'input_too_large' );
foreach ( $cases as $label => $c ) {
	Scripted_Provider::$answer = array(
		'ok'   => true,
		'data' => $c[1],
	);
	$calls                     = Scripted_Provider::$calls;
	$r = sc_flow(
		$svc,
		$c[0],
		array(
			'brief' => 'a hero',
			'apply' => true,
		)
	);
	ok( false === ( $r['ok'] ?? true ) && in_array( $r['code'] ?? '', $expected, true ) && Scripted_Provider::$calls === $calls + 1, 'rejected by the checks (not by a limit): ' . $label, json_encode( $r ) );
}
ok( array() === $store->writes && 1 === count( $store->scenes ), 'after every hostile answer nothing was saved' );

// Edits: hostile patches and replacement scenes.
$op    = static fn( array $o ) => array(
	'summary' => 's',
	'patch'   => array( $o ),
);
$edits = array(
	'unknown op'                  => $op( array( 'op' => 'run_php', 'code' => 'x' ) ),
	'patch is not a list'         => array( 'summary' => 's', 'patch' => array( 'op' => 'set_scene' ) ),
	'too many ops'                => array( 'summary' => 's', 'patch' => array_fill( 0, 21, array( 'op' => 'set_scene', 'set' => array( 'span' => 3 ) ) ) ),
	'unknown layer key'           => $op( array( 'op' => 'set_layer', 'index' => 0, 'set' => array( 'html' => 'x' ) ) ),
	'index out of range'          => $op( array( 'op' => 'set_layer', 'index' => 9, 'set' => array( 'text' => 'x' ) ) ),
	'negative index'              => $op( array( 'op' => 'remove_layer', 'index' => -1 ) ),
	'string index'                => $op( array( 'op' => 'remove_layer', 'index' => '0' ) ),
	'extra op key'                => $op( array( 'op' => 'remove_layer', 'index' => 0, 'also' => 1 ) ),
	'attach media via background' => $op( array( 'op' => 'set_scene', 'set' => array( 'background' => array( 'image' => 3 ) ) ) ),
	'set forbidden scene key'     => $op( array( 'op' => 'set_scene', 'set' => array( 'layers' => array() ) ) ),
	'script in set_layer'         => $op( array( 'op' => 'set_layer', 'index' => 0, 'set' => array( 'text' => '<script>1</script>' ) ) ),
	'clear required key'          => $op( array( 'op' => 'set_layer', 'index' => 0, 'set' => array( 'text' => null ) ) ),
	'patch and scene both'        => array( 'summary' => 's', 'patch' => array(), 'scene' => sc_scene() ),
	'neither patch nor scene'     => array( 'summary' => 's' ),
	'invalid result of patch'     => $op( array( 'op' => 'set_layer', 'index' => 0, 'set' => array( 'effect' => 'explode' ) ) ),
	'removing every layer'        => array( 'summary' => 's', 'patch' => array( array( 'op' => 'remove_layer', 'index' => 0 ), array( 'op' => 'remove_layer', 'index' => 0 ) ) ),
	'summary too long'            => array( 'summary' => str_repeat( 's', 400 ), 'patch' => array() ),
	'external link via add'       => $op( array( 'op' => 'add_layer', 'layer' => array( 'type' => 'button', 'text' => 'Go', 'url' => 'https://phish.example.org' ) ) ),
);
foreach ( $edits as $label => $data ) {
	Scripted_Provider::$answer = array(
		'ok'   => true,
		'data' => $data,
	);
	$calls                     = Scripted_Provider::$calls;
	$r = sc_flow(
		$svc,
		'edit_scene',
		array(
			'scene_id'    => $sid,
			'instruction' => 'tweak',
			'apply'       => true,
		)
	);
	ok( false === ( $r['ok'] ?? true ) && in_array( $r['code'] ?? '', $expected, true ) && Scripted_Provider::$calls === $calls + 1, 'edit rejected by the checks: ' . $label, json_encode( $r ) );
}
ok( array() === $store->writes, 'after every hostile edit the scene is unchanged' );

// Raw text check and provider failure.
$apply = array(
	'brief' => 'x',
	'apply' => true,
);
Scripted_Provider::$answer = array(
	'ok'   => true,
	'data' => array( 'name' => 'x', 'scene' => sc_scene() ),
	'raw'  => '{"a":"<script>"}',
);
$r = sc_flow( $svc, 'create_scene', $apply );
ok( 'unsafe_output' === ( $r['code'] ?? '' ) && array() === $store->writes, 'raw model text containing "<" is rejected' );
Scripted_Provider::$answer = array(
	'ok'      => false,
	'code'    => 'boom',
	'message' => 'with secret sk-live-abcdefgh12345678',
);
$r = sc_flow( $svc, 'create_scene', $apply );
ok( 'provider_error' === ( $r['code'] ?? '' ) && ! sc_contains( $r, 'sk-live' ) && array() === $store->writes, 'provider failure: fixed message, nothing saved' );
Scripted_Provider::$answer = array(
	'ok'   => true,
	'data' => 'a string',
);
$r = sc_flow( $svc, 'create_scene', $apply );
ok( false === ( $r['ok'] ?? true ) && array() === $store->writes, 'non-object provider data is rejected' );
Scripted_Provider::$answer = array(
	'ok'   => true,
	'data' => array( 'name' => 'x', 'scene' => sc_scene( array( 'layers' => array( array( 'type' => 'text', 'text' => 'my key is sk-abcdefghijklmnop1234' ) ) ) ) ),
);
$r = sc_flow( $svc, 'create_scene', $apply );
ok( 'unsafe_output' === ( $r['code'] ?? '' ) && array() === $store->writes, 'output that looks like a credential is rejected' );

// The same hostile scenes are also refused on the direct (ability / REST) path.
$before = count( $store->writes );
foreach ( array( '<script>1</script>', 'javascript:1', 'x onclick=1' ) as $evil ) {
	$bad = sc_scene( array( 'layers' => array( $layer( array( 'text' => $evil ) ) ) ) );
	ok( false === $svc->create_scene( 't', $bad )['ok'], 'direct create rejects: ' . $evil );
	ok( false === $svc->update_scene( $sid, $bad )['ok'], 'direct update rejects: ' . $evil );
	ok( false === $svc->save_preset( 'p', 'd', $bad )['ok'], 'direct preset save rejects: ' . $evil );
}
ok( count( $store->writes ) === $before, 'direct hostile writes saved nothing' );
$r = $svc->create_scene( 't', 'not an object' );
ok( 'invalid_input' === $r['code'], 'a non-object scene is refused' );

// Control: a clean answer is accepted and saved as a DRAFT.
Scripted_Provider::$answer = array(
	'ok'   => true,
	'data' => array( 'name' => 'Clean', 'scene' => sc_scene( array( 'layers' => array( array( 'type' => 'button', 'text' => 'Go', 'url' => '#contact' ) ) ) ) ),
);
$r = sc_flow( $svc, 'create_scene', $apply );
ok( true === ( $r['ok'] ?? false ) && 'draft' === ( $r['saved']['status'] ?? '' ) && 'draft' === $store->scenes[ $r['saved']['id'] ]['status'], 'control: a clean answer is saved as a draft', json_encode( $r ) );

// Content guard unit cases.
foreach ( array( 'a<b', 'a>b', "ctl\x01", 'JaVaScRiPt:x', 'vbscript:x', 'x onerror=1', "bad\xC3\x28utf" ) as $bad ) {
	ok( null !== Content_Guard::check( array( 'k' => $bad ) ), 'content guard refuses: ' . json_encode( $bad ) );
}
ok( null !== Content_Guard::check( array( '__proto__' => 1 ) ) && null !== Content_Guard::check( array( 'a' => array( 'Constructor' => 1 ) ) ), 'content guard refuses prototype-pollution keys at any depth' );
ok( null !== Content_Guard::check( array( 'a<b' => 1 ) ), 'content guard checks keys too' );
$deep = array();
$cur  = &$deep;
for ( $i = 0; $i < 20; $i++ ) {
	$cur['x'] = array();
	$cur      = &$cur['x'];
}
unset( $cur );
ok( null !== Content_Guard::check( $deep ), 'content guard refuses deep nesting' );
ok( null !== Content_Guard::check( array( str_repeat( 'a', 70000 ) ) ), 'content guard refuses huge content' );
ok( null !== Content_Guard::check( array( new stdClass() ) ) && null !== Content_Guard::check( array( NAN ) ), 'content guard refuses objects and NaN' );
ok( null === Content_Guard::check( array( 'text' => "Caf\u{e9} \u{2013} 100% pure, no tricks.", 'n' => 1.5, 'b' => true, 'z' => null ) ), 'content guard accepts ordinary content' );
ok( null === Content_Guard::check( array( 'text' => 'Fast & friendly. Call us on 555-1234 or visit our metadata page' ) ), 'ordinary words containing "data" or "on" are not flagged' );

// Patch unit case.
$base = sc_scene();
$r    = Patch::apply(
	$base,
	array(
		array( 'op' => 'set_layer', 'index' => 1, 'set' => array( 'text' => 'New', 'to' => null ) ),
		array( 'op' => 'add_layer', 'index' => 0, 'layer' => array( 'type' => 'text', 'text' => 'First' ) ),
	)
);
ok( true === $r['ok'] && 'First' === $r['scene']['layers'][0]['text'] && 'New' === $r['scene']['layers'][2]['text'] && 'Some body text.' === $base['layers'][1]['text'], 'patch applies in order and does not mutate its input' );
