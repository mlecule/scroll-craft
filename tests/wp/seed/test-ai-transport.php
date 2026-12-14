<?php
/**
 * Real-WordPress tests for the Scroll Craft AI transport (pinned connections) against a CONTROLLED LOCAL TLS FIXTURE.
 *
 *   wp eval-file tests/wp/seed/test-ai-transport.php
 *
 * The fixture is a tiny TLS server started by this script on 127.0.0.1 with a throw-away self-signed certificate. No
 * request leaves the machine, nothing is billed, no provider is contacted. The fake provider host name (it has no DNS
 * record at all) proves the connection is made to the pinned, validated address and not to a second DNS answer.
 * Prints "AI-TRANSPORT:{json}"; exits 1 on a failure.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( ! class_exists( 'ScrollCraftAI\\Wp_Transport' ) ) {
	echo 'AI-TRANSPORT:{"passed":0,"failed":1,"failures":["Scroll Craft AI must be active"]}' . "\n";
	exit( 1 );
}
use ScrollCraftAI\Wp_Transport;

$results = array();
$check   = static function ( string $name, bool $pass, string $detail = '' ) use ( &$results ): void {
	$results[] = array( 'name' => $name, 'pass' => $pass, 'detail' => $detail );
};

$host  = 'api.pinned-fixture.example';
$dir   = sys_get_temp_dir() . '/sc-ai-fixture-' . bin2hex( random_bytes( 4 ) );
mkdir( $dir ); // phpcs:ignore WordPress.WP.AlternativeFunctions
$port  = random_int( 24000, 38000 );
$pem   = $dir . '/server.pem';
$log   = $dir . '/log.txt';
$wrong = $dir . '/wrong.pem';

$make_cert = static function ( string $cn, string $file ): void {
	$key = openssl_pkey_new( array( 'private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA ) );
	$csr = openssl_csr_new( array( 'commonName' => $cn ), $key, array( 'digest_alg' => 'sha256' ) );
	$crt = openssl_csr_sign( $csr, null, $key, 2, array( 'digest_alg' => 'sha256' ) );
	openssl_x509_export( $crt, $c );
	openssl_pkey_export( $key, $k );
	file_put_contents( $file, $c . $k );
	file_put_contents( $file . '.crt', $c );
};
// subjectAltName is required by modern TLS clients: build it through a config file.
$conf = $dir . '/openssl.cnf';
file_put_contents( $conf, "[req]\ndistinguished_name=dn\nx509_extensions=v3\nprompt=no\n[dn]\nCN=$host\n[v3]\nsubjectAltName=DNS:$host\n" );
$key = openssl_pkey_new( array( 'private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA, 'config' => $conf ) );
$csr = openssl_csr_new( array( 'commonName' => $host ), $key, array( 'digest_alg' => 'sha256', 'config' => $conf, 'req_extensions' => 'v3' ) );
$crt = openssl_csr_sign( $csr, null, $key, 2, array( 'digest_alg' => 'sha256', 'config' => $conf, 'x509_extensions' => 'v3' ) );
openssl_x509_export( $crt, $c );
openssl_pkey_export( $key, $k, null, array( 'config' => $conf ) );
file_put_contents( $pem, $c . $k );
file_put_contents( $pem . '.crt', $c );

$server = $dir . '/server.php';
file_put_contents(
	$server,
	'<?php
$ctx = stream_context_create( array( "ssl" => array( "local_cert" => $argv[1], "verify_peer" => false ) ) );
$s = stream_socket_server( "tls://127.0.0.1:" . $argv[2], $en, $es, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, $ctx );
file_put_contents( $argv[3] . ".ready", "1" );
$until = time() + 60;
while ( time() < $until ) {
	$c = @stream_socket_accept( $s, 1 );
	if ( ! $c ) { continue; }
	file_put_contents( $argv[3], "CONN\n", FILE_APPEND );
	$req = "";
	while ( false === strpos( $req, "\r\n\r\n" ) ) { $d = @fread( $c, 8192 ); if ( "" === $d || false === $d ) { break; } $req .= $d; }
	if ( "" === $req ) { fclose( $c ); continue; }
	preg_match( "#^POST (\S+)#", $req, $m );
	$path = $m[1] ?? "/";
	file_put_contents( $argv[3], "REQ " . $path . "\n", FILE_APPEND );
	if ( "/slow" === $path ) { sleep( 4 ); }
	if ( "/redir" === $path ) { fwrite( $c, "HTTP/1.1 307 Temporary Redirect\r\nLocation: https://elsewhere.example/x\r\nContent-Length: 0\r\nConnection: close\r\n\r\n" ); fclose( $c ); continue; }
	$body = "/big" === $path ? str_repeat( "A", 5000 ) : "pinned-ok";
	fwrite( $c, "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: " . strlen( $body ) . "\r\nConnection: close\r\n\r\n" . $body );
	fclose( $c );
}
'
);
$proc = proc_open( array_merge( array( PHP_BINARY ), array_filter( explode( ' ', (string) getenv( 'SC_PHP_ARGS' ) ) ), array( $server, $pem, (string) $port, $log ) ), array( 1 => array( 'pipe', 'w' ), 2 => array( 'pipe', 'w' ) ), $pipes );
for ( $i = 0; $i < 50 && ! file_exists( $log . '.ready' ); $i++ ) {
	usleep( 100000 );
}
$check( 'fixture TLS server is up on 127.0.0.1', file_exists( $log . '.ready' ) );
$conns = static fn(): int => file_exists( $log ) ? substr_count( (string) file_get_contents( $log ), 'CONN' ) : 0;
$reqs  = static fn(): int => file_exists( $log ) ? substr_count( (string) file_get_contents( $log ), 'REQ' ) : 0;

// The fixture's certificate is trusted for this test only (WordPress's own 'sslcertificates' argument).
add_filter( 'http_request_args', static function ( $a ) use ( $pem ) { $a['sslcertificates'] = $pem . '.crt'; return $a; }, 10 );
$allow_local = static fn( string $ip ): bool => '127.0.0.1' === $ip;
$url         = static fn( string $path ): string => 'https://' . $host . ':' . $port . $path;

// Control: WITHOUT the pin the name cannot be reached at all (it has no DNS record).
$plain = wp_remote_post( $url( '/' ), array( 'timeout' => 5, 'sslcertificates' => $pem . '.crt' ) );
$check( 'control: an unpinned request to the fixture name fails (no DNS record exists)', is_wp_error( $plain ) && 0 === $reqs() );

// 1. Pinned: the validated address is used, the certificate is verified against the host name.
$tr = new Wp_Transport( static fn( $h ) => array( '127.0.0.1' ), $allow_local, false );
$r  = $tr->request( 'POST', $url( '/' ), array( 'content-type' => 'application/json' ), '{}', 10, 100000 );
$check( 'pinned: the request reaches the fixture although DNS knows nothing of the name', 200 === ( $r['status'] ?? 0 ) && 'pinned-ok' === ( $r['body'] ?? '' ) && true === ( $r['sent'] ?? false ), json_encode( $r ) );

// 2. One private address among the answers refuses the request: no new connection at all.
$before = $conns();
$tr     = new Wp_Transport( static fn( $h ) => array( '127.0.0.1', '10.9.9.9' ), $allow_local, false );
$r      = $tr->request( 'POST', $url( '/' ), array(), '{}', 10, 100000 );
$check( 'a rejected address among the answers: refused before any connection', 'private_ip' === ( $r['error'] ?? '' ) && $conns() === $before );

// 3. The default policy refuses a loopback answer outright (production behaviour).
$tr = new Wp_Transport( static fn( $h ) => array( '127.0.0.1' ) );
$r  = $tr->request( 'POST', $url( '/' ), array(), '{}', 10, 100000 );
$check( 'default policy: a loopback/private resolution is refused (no connection)', 'private_ip' === ( $r['error'] ?? '' ) && $conns() === $before );

// 4. Rebinding: the resolver is asked exactly once per request, and the second answer (which a re-resolving client would see) is never used.
$asked = 0;
$tr    = new Wp_Transport( static function ( $h ) use ( &$asked ) { ++$asked; return 1 === $asked ? array( '127.0.0.1' ) : array( '10.9.9.9' ); }, $allow_local, false );
$r     = $tr->request( 'POST', $url( '/' ), array(), '{}', 10, 100000 );
$check( 'rebinding: one resolution per request; the connection used the first, validated answer', 1 === $asked && 200 === ( $r['status'] ?? 0 ), json_encode( array( $asked, $r['status'] ?? null ) ) );

// 5. Certificate must match the host name (a server presenting another name is refused even at a validated address).
$wrong_host = 'other.pinned-fixture.example';
$tr         = new Wp_Transport( static fn( $h ) => array( '127.0.0.1' ), $allow_local, false );
$r          = $tr->request( 'POST', 'https://' . $wrong_host . ':' . $port . '/', array(), '{}', 10, 100000 );
$check( 'TLS: a certificate for a different name is rejected', isset( $r['error'] ) && 'transport_error' === $r['error'], json_encode( $r ) );

// 6. Redirects are never followed by the transport.
$before_req = $reqs();
$r          = $tr->request( 'POST', $url( '/redir' ), array(), '{}', 10, 100000 );
$check( 'redirect: reported as 307 and not followed', 307 === ( $r['status'] ?? 0 ) && $reqs() === $before_req + 1 && 'https://elsewhere.example/x' === ( $r['headers']['location'] ?? '' ), json_encode( $r ) );

// 7. Response size limit.
$r = $tr->request( 'POST', $url( '/big' ), array(), '{}', 10, 100 );
$check( 'size cap: a 5000-byte answer is cut at the limit (+1 so the caller can see it was too big)', isset( $r['body'] ) && strlen( $r['body'] ) <= 101, (string) strlen( (string) ( $r['body'] ?? '' ) ) );

// 8. Timeout.
$t0 = microtime( true );
$r  = $tr->request( 'POST', $url( '/slow' ), array(), '{}', 1, 100000 );
$check( 'timeout: a slow server is abandoned after the timeout', isset( $r['error'] ) && ( microtime( true ) - $t0 ) < 3.5, json_encode( array( $r['error'] ?? null, round( microtime( true ) - $t0, 2 ) ) ) );

// 9. A configured HTTP proxy would make the pin meaningless: refuse. (Constants cannot be undone, so this runs last.)
if ( ! defined( 'WP_PROXY_HOST' ) ) {
	define( 'WP_PROXY_HOST', '127.0.0.1' );
	define( 'WP_PROXY_PORT', '9' );
}
$before = $conns();
$r      = ( new Wp_Transport( static fn( $h ) => array( '127.0.0.1' ), $allow_local ) )->request( 'POST', $url( '/' ), array(), '{}', 10, 100000 );
$check( 'proxy: when the request would go through a proxy the transport refuses (cannot pin)', 'pinning_unavailable' === ( $r['error'] ?? '' ) && false === ( $r['sent'] ?? true ) && $conns() === $before, json_encode( $r ) );

proc_terminate( $proc );
proc_close( $proc );
foreach ( glob( $dir . '/*' ) ?: array() as $f ) {
	unlink( $f ); // phpcs:ignore WordPress.WP.AlternativeFunctions
}
rmdir( $dir ); // phpcs:ignore WordPress.WP.AlternativeFunctions

$failed = array_values( array_filter( $results, static fn( $r ) => ! $r['pass'] ) );
echo 'AI-TRANSPORT:' . wp_json_encode( array( 'passed' => count( $results ) - count( $failed ), 'failed' => count( $failed ), 'failures' => $failed ) ) . "\n";
exit( $failed ? 1 : 0 );
