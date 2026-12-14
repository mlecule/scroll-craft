<?php
/**
 * The settings screen: nonces, capability, escaping, no secret, privacy statement.
 */

use ScrollCraftAI\Admin;
use ScrollCraftAI\Capabilities;
use ScrollCraftAI\Settings;

$canary = 'sk-CANARY-admin-0123456789abcdef';
putenv( 'SCROLL_CRAFT_AI_API_KEY=' . $canary );
sc_login( 1, sc_admin_caps() );

// Menu.
Admin::init();
do_action( 'admin_menu' );
ok( 1 === count( $GLOBALS['sc_menu'] ) && Capabilities::MANAGE === $GLOBALS['sc_menu'][0][2] && 'scroll-craft-ai' === $GLOBALS['sc_menu'][0][3], 'the settings page needs the manage capability' );

// Plain visit.
$html = Admin::render( array() );
ok( str_contains( $html, 'Nothing is sent when it is activated' ) && str_contains( $html, 'press Send on a preview' ) || str_contains( $html, 'only after you press Send' ), 'the privacy statement is shown' );
ok( str_contains( $html, 'Never sent: your site address' ), 'the privacy statement says what is never sent' );
ok( str_contains( $html, 'name="_wpnonce"' ) && str_contains( $html, 'sc_ai_action' ), 'forms carry a nonce' );
ok( ! str_contains( $html, $canary ) && str_contains( $html, 'Found in environment: yes' ) && str_contains( $html, 'Found in constant: no' ), 'credential status is yes/no only' );
ok( ! str_contains( $html, ' checked>' ) && str_contains( $html, 'Turn on AI features above' ), 'a fresh site shows the switch off and no try-it form' );

// Saving without a nonce changes nothing.
$out = Admin::render( array( 'sc_ai_action' => 'save', 'enabled' => '1', 'provider' => 'http' ) );
ok( str_contains( $out, 'form expired' ) && false === Settings::enabled() && false === get_option( Settings::OPTION ), 'saving without a valid nonce does nothing' );
$out = Admin::render( array( 'sc_ai_action' => 'save', '_wpnonce' => 'forged', 'enabled' => '1' ) );
ok( false === Settings::enabled(), 'saving with a forged nonce does nothing' );

// Saving as someone without the capability changes nothing.
$nonce = wp_create_nonce( Admin::NONCE );
sc_login( 1, array( 'scroll_craft_ai_use' => true ) );
$out = Admin::render( array( 'sc_ai_action' => 'save', '_wpnonce' => $nonce, 'enabled' => '1' ) );
ok( false === Settings::enabled() && str_contains( $out, 'not allowed' ), 'saving without the manage capability does nothing' );
$threw = false;
try {
	Admin::page();
} catch ( RuntimeException $e ) {
	$threw = true;
}
ok( true === $threw, 'the page itself refuses people without the manage capability' );

// Saving as an administrator, with hostile values.
sc_login( 1, sc_admin_caps() );
$evil = '"><script>alert(1)</script>';
$out  = Admin::render(
	array(
		'sc_ai_action'  => 'save',
		'_wpnonce'      => $nonce,
		'enabled'       => '1',
		'provider'      => $evil,
		'endpoint'      => 'http://insecure.provider-example.com/' . $evil,
		'model'         => $evil,
		'api_style'     => $evil,
		'allowed_hosts' => "api.provider-example.com\nlocalhost\n127.0.0.1\n" . $evil,
		'api_key'       => $canary,
		'user_hour'     => '9999999',
	)
);
$s = Settings::all();
ok( true === Settings::enabled() && str_contains( $out, 'Settings saved' ), 'an administrator can switch it on' );
ok( 'mock' !== $s['provider'] ? 1 === preg_match( '/^[a-z0-9_\-]+$/', $s['provider'] ) : true, 'provider id is reduced to safe characters', $s['provider'] );
ok( '' === $s['endpoint'] && 'openai' === $s['api_style'] && array( 'api.provider-example.com' ) === $s['allowed_hosts'] && 200 === $s['user_hour'], 'hostile settings are sanitised and clamped', json_encode( $s ) );
ok( ! str_contains( (string) json_encode( get_option( Settings::OPTION ) ), $canary ) && ! str_contains( (string) json_encode( get_option( Settings::OPTION ) ), '<' ), 'the stored option has no key and no markup' );
ok( ! str_contains( $out, '<script>alert' ), 'the page never echoes raw markup from saved settings' );

// Try-it: preview and send, escaped.
sc_settings();
$post = array(
	'sc_ai_action' => 'preview',
	'_wpnonce'     => $nonce,
	'operation'    => 'create_scene',
	'text'         => '<script>alert(1)</script> & "quotes"',
);
$prev = Admin::render( $post );
ok( ! str_contains( $prev, '<script>alert' ) && str_contains( $prev, '&lt;script&gt;alert(1)&lt;/script&gt;' ), 'the preview escapes the person\'s text' );
ok( str_contains( $prev, 'Review before anything is sent' ) && str_contains( $prev, 'Instructions that will be sent' ) && str_contains( $prev, 'Your content that will be sent' ), 'the preview shows exactly what would be sent' );
ok( str_contains( $prev, 'This server only' ) && str_contains( $prev, '>Send<' ), 'the preview names the destination and has a Send button' );
ok( 0 === sc_net_calls(), 'previewing sent nothing' );
preg_match( '/name="token" value="([a-f0-9]{48})"/', $prev, $m );
ok( ! empty( $m[1] ), 'the preview carries a single-use token in a hidden field' );
$no_nonce = Admin::render( array_merge( $post, array( 'sc_ai_action' => 'send', '_wpnonce' => '', 'token' => $m[1] ?? '' ) ) );
ok( str_contains( $no_nonce, 'form expired' ), 'sending without a nonce does nothing' );
// A full preview then send through the screen (the create operation without saving never touches the store).
$prev2 = Admin::render( array_merge( $post, array( 'text' => 'Hero for a bakery' ) ) );
preg_match( '/name="token" value="([a-f0-9]{48})"/', $prev2, $m2 );
$sent = Admin::render(
	array(
		'sc_ai_action' => 'send',
		'_wpnonce'     => $nonce,
		'operation'    => 'create_scene',
		'text'         => 'Hero for a bakery',
		'scene_id'     => '',
		'apply'        => '',
		'token'        => $m2[1] ?? '',
	)
);
ok( str_contains( $sent, 'Nothing was saved. This is the checked proposal' ) && str_contains( $sent, 'Hero for a bakery' ), 'send with the token shows the checked proposal and saves nothing', substr( $sent, 0, 300 ) );
$again = Admin::render(
	array(
		'sc_ai_action' => 'send',
		'_wpnonce'     => $nonce,
		'operation'    => 'create_scene',
		'text'         => 'Hero for a bakery',
		'token'        => $m2[1] ?? '',
	)
);
ok( str_contains( $again, 'already used' ) && ! str_contains( $again, 'checked proposal' ), 'the same token cannot be sent twice' );
$hostile = Admin::render( array_merge( $post, array( 'sc_ai_action' => 'send', 'token' => '' ) ) );
ok( str_contains( $hostile, 'press Send to authorise' ) && ! str_contains( $hostile, '<script>alert' ), 'send without a token is refused and escaped' );

// Usage view: counters only, escaped, never secrets.
$GLOBALS['sc_none'] = 0;
\ScrollCraftAI\Ledger::backend()->audit_add( array( 'ts' => 1700000000, 'user_id' => 7, 'op' => '<b>create_scene</b>', 'provider' => 'http', 'month' => '202311', 'est_micro' => 20000, 'source' => 'usage_priced', 'status' => 'ok' ) );
$use = Admin::render( array() );
ok( str_contains( $use, 'Usage and spending safeguards' ) && str_contains( $use, 'usage_priced' ) && str_contains( $use, '0.0200' ), 'the usage view lists counted requests with their basis' );
ok( ! str_contains( $use, '<b>create_scene</b>' ) && str_contains( $use, '&lt;b&gt;create_scene' ), 'audit text is escaped in the usage view' );
ok( ! str_contains( $use, $canary ), 'the usage view never shows credentials' );

// Kill switch is announced.
putenv( 'SCROLL_CRAFT_AI_DISABLED=true' );
ok( str_contains( Admin::render( array() ), 'switched off by the SCROLL_CRAFT_AI_DISABLED' ), 'the kill switch is shown on the settings page' );
