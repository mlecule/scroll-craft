<?php
/**
 * Host allowlist, SSRF cases, redirects, size cap, response handling (fake transport only: no network).
 */

use ScrollCraftAI\Http_Provider;
use ScrollCraftAI\Settings;
use ScrollCraftAI\Url_Guard;

$allowed = array( 'api.provider-example.com' );
$public  = static fn( $h ) => array( '93.184.216.34' );
$good    = 'https://api.provider-example.com/v1/chat/completions';

$r = Url_Guard::check( $good, $allowed, $public );
ok( true === $r['ok'] && 'api.provider-example.com' === $r['host'], 'allowlisted https host with public address is accepted' );
$r = Url_Guard::check( 'https://Api.Provider-Example.com./v1', $allowed, $public );
ok( true === $r['ok'], 'host comparison ignores case and a trailing dot' );

$bad = array(
	'plain http'                       => 'http://api.provider-example.com/v1',
	'localhost'                        => 'https://localhost/v1',
	'localhost subdomain'              => 'https://x.localhost/v1',
	'127.0.0.1'                        => 'https://127.0.0.1/v1',
	'169.254.169.254 metadata'         => 'https://169.254.169.254/latest/meta-data/',
	'[::1]'                            => 'https://[::1]/v1',
	'[::ffff:127.0.0.1]'               => 'https://[::ffff:127.0.0.1]/v1',
	'decimal IP'                       => 'https://2130706433/v1',
	'hex IP'                           => 'https://0x7f000001/v1',
	'octal IP'                         => 'https://0177.0.0.1/v1',
	'short IP'                         => 'https://127.1/v1',
	'userinfo'                         => 'https://user:pass@api.provider-example.com/v1',
	'userinfo trick'                   => 'https://api.provider-example.com@evil.com/v1',
	'userinfo only name'               => 'https://api.provider-example.com:x@evil.com/v1',
	'backslash trick'                  => 'https://api.provider-example.com\\@evil.com/v1',
	'other port'                       => 'https://api.provider-example.com:8443/v1',
	'host not on list'                 => 'https://evil.com/v1',
	'suffix trick'                     => 'https://api.provider-example.com.evil.com/v1',
	'prefix trick'                     => 'https://evilapi.provider-example.com/v1',
	'internal suffix'                  => 'https://metadata.google.internal/v1',
	'local suffix'                     => 'https://printer.local/v1',
	'CRLF injection'                   => "https://api.provider-example.com/v1\r\nHost: evil.com",
	'space'                            => 'https://api.provider-example.com/v 1',
	'ftp'                              => 'ftp://api.provider-example.com/v1',
	'file'                             => 'file:///etc/passwd',
	'javascript'                       => 'javascript:alert(1)',
	'scheme relative'                  => '//api.provider-example.com/v1',
	'percent-encoded host'             => 'https://%31%32%37.0.0.1/v1',
	'empty'                            => '',
);
foreach ( $bad as $label => $url ) {
	$r = Url_Guard::check( $url, array( 'api.provider-example.com', 'localhost', '127.0.0.1', '169.254.169.254', '*.local', 'evil.com.' ), $public );
	// evil.com is deliberately not in the list above except as an invalid entry, so it must stay refused.
	ok( false === $r['ok'], 'refused: ' . $label, json_encode( $r ) );
}
ok( false === Url_Guard::check( 'https://evil.com/v1', array( 'api.provider-example.com' ), $public )['ok'], 'refused: any host not on the allowlist' );
ok( true === Url_Guard::check( 'https://eu.api.provider-example.com/', array( '*.provider-example.com' ), $public )['ok'], 'wildcard entry allows subdomains' );
ok( false === Url_Guard::check( 'https://provider-example.com/', array( '*.provider-example.com' ), $public )['ok'], 'wildcard entry does not allow the apex' );
ok( Settings::sanitise( array( 'allowed_hosts' => "localhost\n127.0.0.1\n169.254.169.254\napi.provider-example.com\n[::1]\nhttps://x.com" ) )['allowed_hosts'] === array( 'api.provider-example.com' ), 'settings drop IPs, local names and URLs from the allowlist' );

// Resolution results.
foreach ( array(
	'private 10.x'          => array( '10.0.0.5' ),
	'private 192.168.x'     => array( '192.168.1.1' ),
	'private 172.16.x'      => array( '172.16.0.1' ),
	'loopback'              => array( '127.0.0.1' ),
	'link-local metadata'   => array( '169.254.169.254' ),
	'carrier-grade NAT'     => array( '100.64.0.1' ),
	'IPv6 loopback'         => array( '::1' ),
	'IPv6 link-local'       => array( 'fe80::1' ),
	'IPv6 unique local'     => array( 'fd00::1' ),
	'IPv4-mapped private'   => array( '::ffff:10.0.0.1' ),
	'one bad among good'    => array( '93.184.216.34', '10.0.0.1' ),
	'garbage'               => array( 'not-an-ip' ),
) as $label => $ips ) {
	$r = Url_Guard::check( $good, $allowed, static fn( $h ) => $ips );
	ok( false === $r['ok'] && 'private_ip' === $r['code'], 'resolves to ' . $label . ': refused', json_encode( $r ) );
}
$r = Url_Guard::check( $good, $allowed, static fn( $h ) => array() );
ok( false === $r['ok'] && 'dns_failed' === $r['code'], 'resolution failure fails closed' );
ok( true === Url_Guard::public_ip( '8.8.8.8' ) && true === Url_Guard::public_ip( '2606:4700:4700::1111' ), 'public addresses pass' );

// ---- Http_Provider with a fake transport -----------------------------------------------------------------------
$s = array(
	'endpoint'           => $good,
	'api_style'          => 'openai',
	'model'              => 'm',
	'allowed_hosts'      => array( 'api.provider-example.com', 'eu.provider-example.com' ),
	'timeout'            => 20,
	'max_response_bytes' => 5000,
	'cost_per_request'   => 0.01,
);
$req = array(
	'operation'         => 'create_scene',
	'system'            => 'SYS',
	'user'              => 'USER',
	'max_output_tokens' => 321,
);
$answer = array(
	'name'  => 'T',
	'scene' => sc_scene(),
);
putenv( 'SCROLL_CRAFT_AI_API_KEY=sk-canary-AAAABBBBCCCC1234' );

$t = new Fake_Transport();
$t->queue[] = sc_openai_response( $answer );
$p = new Http_Provider( $s, $t, $public );
$r = $p->generate( $req );
ok( true === $r['ok'] && $r['data'] === $answer, 'openai-style response is parsed' );
ok( 1 === count( $t->requests ) && $t->requests[0]['url'] === $good && 'POST' === $t->requests[0]['method'], 'one POST to the configured endpoint' );
ok( 'Bearer sk-canary-AAAABBBBCCCC1234' === $t->requests[0]['headers']['authorization'], 'key goes only into the authorization header' );
ok( ! str_contains( $t->requests[0]['body'], 'sk-canary' ), 'key is never in the request body' );
$body = json_decode( $t->requests[0]['body'], true );
ok( 321 === $body['max_tokens'] && 5000 === $t->requests[0]['max_bytes'] && 20 === $t->requests[0]['timeout'], 'token cap, size cap and timeout are passed to the transport' );

$t          = new Fake_Transport();
$t->queue[] = array(
	'status'  => 200,
	'headers' => array(),
	'body'    => json_encode( array( 'content' => array( array( 'text' => "```json\n" . json_encode( $answer ) . "\n```" ) ) ) ),
);
$r          = ( new Http_Provider( array_merge( $s, array( 'api_style' => 'anthropic' ) ), $t, $public ) )->generate( $req );
ok( true === $r['ok'] && $r['data'] === $answer && 'sk-canary-AAAABBBBCCCC1234' === $t->requests[0]['headers']['x-api-key'], 'anthropic-style request and fenced reply are handled' );

// Redirects.
$run = static function ( array $queue, array $settings = array() ) use ( $s, $public, $req ) {
	$t        = new Fake_Transport();
	$t->queue = $queue;
	$r        = ( new Http_Provider( array_merge( $s, $settings ), $t, $public ) )->generate( $req );
	return array( $r, $t );
};
list( $r, $t ) = $run( array( array( 'status' => 302, 'headers' => array( 'location' => 'https://api.provider-example.com/other' ), 'body' => '' ) ) );
ok( false === $r['ok'] && 'redirect_refused' === $r['code'] && 1 === count( $t->requests ), '302 is refused and not followed' );
list( $r, $t ) = $run( array( array( 'status' => 307, 'headers' => array( 'location' => 'https://evil.com/steal' ), 'body' => '' ) ) );
ok( false === $r['ok'] && 'host_not_allowed' === $r['code'] && 1 === count( $t->requests ), 'redirect to a host off the allowlist: refused, second request never made' );
list( $r, $t ) = $run( array( array( 'status' => 307, 'headers' => array( 'location' => 'https://127.0.0.1/' ), 'body' => '' ) ) );
ok( false === $r['ok'] && 1 === count( $t->requests ), 'redirect to loopback: refused' );
list( $r, $t ) = $run( array( array( 'status' => 307, 'headers' => array( 'location' => 'http://api.provider-example.com/x' ), 'body' => '' ) ) );
ok( false === $r['ok'] && 'redirect_refused' === $r['code'] && 1 === count( $t->requests ), 'redirect to plain http: refused' );
list( $r, $t ) = $run( array( array( 'status' => 307, 'headers' => array( 'location' => '/relative' ), 'body' => '' ) ) );
ok( false === $r['ok'] && 1 === count( $t->requests ), 'relative redirect: refused' );
list( $r, $t ) = $run( array( array( 'status' => 307, 'headers' => array( 'location' => 'https://eu.provider-example.com/v1' ), 'body' => '' ), sc_openai_response( $answer ) ) );
ok( true === $r['ok'] && 2 === count( $t->requests ) && 'https://eu.provider-example.com/v1' === $t->requests[1]['url'], 'redirect to another allowlisted host is followed once and re-checked' );
$hop = array( 'status' => 307, 'headers' => array( 'location' => 'https://eu.provider-example.com/v1' ), 'body' => '' );
list( $r, $t ) = $run( array( $hop, $hop, $hop, $hop ) );
ok( false === $r['ok'] && count( $t->requests ) <= 3, 'redirect chains are cut off' );

// Responses.
list( $r, $t ) = $run( array( array( 'status' => 200, 'headers' => array(), 'body' => str_repeat( 'x', 6000 ) ) ) );
ok( false === $r['ok'] && 'response_too_large' === $r['code'], 'response over the size cap: refused' );
list( $r, $t ) = $run( array( array( 'status' => 500, 'headers' => array(), 'body' => 'secret-body sk-canary-AAAABBBBCCCC1234' ) ) );
ok( false === $r['ok'] && 'http_error' === $r['code'] && ! sc_contains( $r, 'secret-body' ) && ! sc_contains( $r, 'sk-canary' ), 'HTTP error: status only, the body is never echoed' );
list( $r, $t ) = $run( array( array( 'status' => 200, 'headers' => array(), 'body' => 'not json' ) ) );
ok( false === $r['ok'] && 'bad_response' === $r['code'], 'non-JSON reply: refused' );
list( $r, $t ) = $run( array( array( 'error' => 'transport_error' ) ) );
ok( false === $r['ok'] && 'transport_error' === $r['code'], 'transport failure: refused' );
list( $r, $t ) = $run( array(), array( 'endpoint' => 'https://evil.com/v1' ) );
ok( false === $r['ok'] && 0 === count( $t->requests ), 'endpoint off the allowlist: no request made' );
list( $r, $t ) = $run( array(), array( 'endpoint' => 'https://169.254.169.254/latest' ) );
ok( false === $r['ok'] && 0 === count( $t->requests ), 'metadata address: no request made' );
putenv( 'SCROLL_CRAFT_AI_API_KEY' );
list( $r, $t ) = $run( array( sc_openai_response( $answer ) ) );
ok( false === $r['ok'] && 'no_credentials' === $r['code'] && 0 === count( $t->requests ), 'no key: no request made' );
ok( 0 === sc_net_calls(), 'fake transport tests never reach the network layer' );
$ctor = new Fake_Transport();
new Http_Provider( $s, $ctor, $public );
ok( 0 === count( $ctor->requests ), 'constructing a provider performs no request' );
