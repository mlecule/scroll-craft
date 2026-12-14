<?php
/**
 * Shared stand-ins for the WordPress functions and classes the plugin's pure PHP classes call. NOT WordPress:
 * the bare minimum needed to execute authorization and validation code. SIMULATED; see the callers.
 */
declare( strict_types=1 );

define( 'ABSPATH', __DIR__ . '/' );
define( 'SCROLL_CRAFT_WP_VERSION', '0.0.0-test' );

/** Capabilities the "current user" has: 'cap' (any object) or 'cap:ID' (that object only). */
$GLOBALS['caps']    = array();
$GLOBALS['deleted'] = array();
$GLOBALS['inserted'] = 0;
$GLOBALS['posts']   = array();   // id => WP_Post
$GLOBALS['routes']  = array();

class WP_Error {
	public function __construct( public string $code = '', public string $message = '', public $data = array() ) {}
}
class WP_Post {
	public function __construct( public int $ID, public string $post_type, public string $post_title = '', public string $post_content = '', public string $post_status = 'publish' ) {}
}
class WP_REST_Response {
	public function __construct( public $data = null, public int $status = 200 ) {}
}
class WP_REST_Request implements ArrayAccess {
	public function __construct( private array $params = array() ) {}
	public function offsetExists( mixed $o ): bool { return isset( $this->params[ $o ] ); }
	public function offsetGet( mixed $o ): mixed { return $this->params[ $o ] ?? null; }
	public function offsetSet( mixed $o, mixed $v ): void { $this->params[ $o ] = $v; }
	public function offsetUnset( mixed $o ): void { unset( $this->params[ $o ] ); }
	public function get_json_params() { return $this->params['__json'] ?? null; }
}
function current_user_can( $cap, $id = null ) {
	return in_array( $cap, $GLOBALS['caps'], true ) || ( null !== $id && in_array( $cap . ':' . $id, $GLOBALS['caps'], true ) );
}
function rest_authorization_required_code() { return 403; }
function __( $t, $d = 'default' ) { return $t; }
function esc_html( $s ): string { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $s ): string { return esc_html( $s ); }
function esc_url( $s ): string { return esc_html( $s ); }
/** Like WordPress: when json_encode() fails on invalid UTF-8, convert the bad strings and encode again (it does not fail). */
function sc_sanitize_utf8( $v ) {
	if ( is_string( $v ) ) {
		return mb_convert_encoding( $v, 'UTF-8', 'UTF-8' );
	}
	if ( is_array( $v ) ) {
		return array_map( 'sc_sanitize_utf8', $v );
	}
	return $v;
}
function wp_json_encode( $d, int $f = 0, int $depth = 512 ) {
	$r = json_encode( $d, $f, $depth );
	return false === $r ? json_encode( sc_sanitize_utf8( $d ), $f, $depth ) : $r;
}
function is_wp_error( $x ): bool { return $x instanceof WP_Error; }
function get_post( $id ) { return $GLOBALS['posts'][ $id ] ?? null; }
function get_post_type( $id ) { return isset( $GLOBALS['posts'][ $id ] ) ? $GLOBALS['posts'][ $id ]->post_type : false; }
function get_post_mime_type( $id ) { return $GLOBALS['mime'][ $id ] ?? false; }
function wp_delete_post( $id, $force = false ) { $GLOBALS['deleted'][] = $id; return true; }
function wp_insert_post( $a, $e = false ) { ++$GLOBALS['inserted']; return 123; }
function wp_slash( $x ) { return $x; }
function get_posts( $args = array() ) { return $GLOBALS['list'] ?? array(); }
function parse_blocks( $c ) { return array(); }
function add_action( ...$a ) {}
function add_filter( ...$a ) {}
function register_rest_route( $ns, $route, $args ) { $GLOBALS['routes'][ $route ] = $args; }


$failed = 0;
function check( bool $cond, string $name ): void {
	global $failed;
	echo ( $cond ? 'ok: ' : 'FAIL: ' ) . $name . "\n";
	if ( ! $cond ) {
		++$failed;
	}
}
function as_user( array $caps ): void {
	$GLOBALS['caps']     = $caps;
	$GLOBALS['deleted']  = array();
	$GLOBALS['inserted'] = 0;
}

