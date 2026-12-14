<?php
/**
 * Minimal stand-ins for the WordPress functions the add-on uses, so its logic can be unit tested without WordPress.
 * SIMULATED: this is not WordPress. The core plugin's own tests/php/stubs.php is not reused because its
 * current_user_can() is one global boolean, and these tests need per-user, per-capability, per-object answers.
 *
 * Every network function records the call and returns a WP_Error, so a test can prove "zero outbound calls".
 */

define( 'ABSPATH', __DIR__ . '/' );
define( 'DAY_IN_SECONDS', 86400 );
define( 'MINUTE_IN_SECONDS', 60 );

$GLOBALS['sc_options']    = array();
$GLOBALS['sc_transients'] = array(); // key => array( value, expires_at ).
$GLOBALS['sc_hooks']      = array(); // hook => list of callables.
$GLOBALS['sc_filters']    = array();
$GLOBALS['sc_net']        = array(); // every recorded network call.
$GLOBALS['sc_routes']     = array();
$GLOBALS['sc_abilities']  = array();
$GLOBALS['sc_categories'] = array();
$GLOBALS['sc_menu']       = array();
$GLOBALS['sc_user']       = array(
	'id'   => 0,
	'caps' => array(),
);
$GLOBALS['sc_nonces']     = array();

class WP_Error {
	public $code;
	public $message;
	public $data;
	public function __construct( $code = '', $message = '', $data = '' ) {
		$this->code    = $code;
		$this->message = $message;
		$this->data    = $data;
	}
	public function get_error_code() {
		return $this->code;
	}
	public function get_error_message() {
		return $this->message;
	}
	public function get_error_data() {
		return $this->data;
	}
}
class WP_REST_Response {
	public $data;
	public $status;
	public function __construct( $data = null, $status = 200 ) {
		$this->data   = $data;
		$this->status = $status;
	}
}
class WP_REST_Request implements ArrayAccess {
	public array $params  = array();
	public array $headers = array();
	public function __construct( array $params = array(), array $headers = array() ) {
		$this->params  = $params;
		$this->headers = $headers;
	}
	public function get_param( $k ) {
		return $this->params[ $k ] ?? null;
	}
	public function get_params() {
		return $this->params;
	}
	public function get_json_params() {
		return $this->params;
	}
	public function get_header( $k ) {
		return $this->headers[ $k ] ?? null;
	}
	public function offsetExists( $o ): bool {
		return isset( $this->params[ $o ] );
	}
	public function offsetGet( $o ): mixed {
		return $this->params[ $o ] ?? null;
	}
	public function offsetSet( $o, $v ): void {
		$this->params[ $o ] = $v;
	}
	public function offsetUnset( $o ): void {
		unset( $this->params[ $o ] );
	}
}

function is_wp_error( $v ) {
	return $v instanceof WP_Error;
}
function wp_json_encode( $data, int $flags = 0, int $depth = 512 ) {
	return json_encode( $data, $flags, $depth );
}
function esc_sql( $s ) {
	return addslashes( (string) $s );
}
function esc_html( $s ): string {
	return htmlspecialchars( (string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
}
function esc_attr( $s ): string {
	return htmlspecialchars( (string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
}
function esc_textarea( $s ): string {
	return htmlspecialchars( (string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
}
function __( $text, $domain = 'default' ) {
	$GLOBALS['sc_i18n_calls'] = ( $GLOBALS['sc_i18n_calls'] ?? 0 ) + 1; // lets tests prove nothing is translated before `init`.
	return $text;
}
function esc_html__( $text, $domain = 'default' ) {
	return esc_html( $text );
}
function wp_unslash( $v ) {
	return $v;
}
function plugin_dir_path( $f ) {
	return rtrim( dirname( $f ), '/\\' ) . '/';
}
function plugin_basename( $f ) {
	return basename( dirname( $f ) ) . '/' . basename( $f );
}
function register_activation_hook( $f, $cb ) {
	$GLOBALS['sc_activation'][] = array( $f, $cb );
}
function deactivate_plugins( $p ) {
	$GLOBALS['sc_deactivated'][] = $p;
}
function wp_die( $m = '' ) {
	throw new RuntimeException( 'wp_die: ' . ( is_string( $m ) ? $m : '' ) );
}

// ---- hooks -------------------------------------------------------------------------------------------------------
function add_action( $hook, $cb, $prio = 10, $args = 1 ) {
	$GLOBALS['sc_hooks'][ $hook ][] = $cb;
	return true;
}
function remove_action( $hook, $cb, $prio = 10 ) {
	foreach ( $GLOBALS['sc_hooks'][ $hook ] ?? array() as $i => $c ) {
		if ( $c === $cb ) {
			unset( $GLOBALS['sc_hooks'][ $hook ][ $i ] );
		}
	}
	return true;
}
function add_filter( $hook, $cb, $prio = 10, $args = 1 ) {
	$GLOBALS['sc_filters'][ $hook ][] = $cb;
	return true;
}
function do_action( $hook, ...$args ) {
	foreach ( $GLOBALS['sc_hooks'][ $hook ] ?? array() as $cb ) {
		call_user_func_array( $cb, $args );
	}
}
function apply_filters( $hook, $value, ...$args ) {
	foreach ( $GLOBALS['sc_filters'][ $hook ] ?? array() as $cb ) {
		$value = call_user_func_array( $cb, array_merge( array( $value ), $args ) );
	}
	return $value;
}
function add_options_page( $title, $menu, $cap, $slug, $cb ) {
	$GLOBALS['sc_menu'][] = array( $title, $menu, $cap, $slug, $cb );
	return 'settings_page_' . $slug;
}
function register_rest_route( $ns, $route, $args ) {
	$GLOBALS['sc_routes'][] = array( $ns, $route, $args );
	return true;
}
function wp_register_ability( $name, $args ) {
	$GLOBALS['sc_abilities'][ $name ] = $args;
	return true;
}
function wp_register_ability_category( $slug, $args ) {
	$GLOBALS['sc_categories'][ $slug ] = $args;
	return true;
}

// ---- options and transients --------------------------------------------------------------------------------------
function get_option( $k, $default = false ) {
	return array_key_exists( $k, $GLOBALS['sc_options'] ) ? $GLOBALS['sc_options'][ $k ] : $default;
}
function update_option( $k, $v, $autoload = null ) {
	$GLOBALS['sc_options'][ $k ] = $v;
	return true;
}
function delete_option( $k ) {
	unset( $GLOBALS['sc_options'][ $k ] );
	return true;
}
function set_transient( $k, $v, $ttl = 0 ) {
	$GLOBALS['sc_transients'][ $k ] = array( $v, $ttl > 0 ? ScrollCraftAI\Clock::now() + $ttl : 0 );
	return true;
}
function get_transient( $k ) {
	$t = $GLOBALS['sc_transients'][ $k ] ?? null;
	if ( null === $t ) {
		return false;
	}
	if ( $t[1] > 0 && ScrollCraftAI\Clock::now() > $t[1] ) {
		unset( $GLOBALS['sc_transients'][ $k ] );
		return false;
	}
	return $t[0];
}
function delete_transient( $k ) {
	unset( $GLOBALS['sc_transients'][ $k ] );
	return true;
}

// ---- users, capabilities, nonces ---------------------------------------------------------------------------------
function get_current_user_id() {
	return (int) $GLOBALS['sc_user']['id'];
}
function current_user_can( $cap, ...$args ) {
	$caps = $GLOBALS['sc_user']['caps'];
	if ( isset( $args[0] ) ) {
		return ! empty( $caps[ $cap . ':' . (int) $args[0] ] );
	}
	return ! empty( $caps[ $cap ] );
}
function wp_create_nonce( $action ) {
	return 'nonce-' . $action . '-' . get_current_user_id();
}
function wp_verify_nonce( $nonce, $action ) {
	return $nonce === wp_create_nonce( $action ) ? 1 : false;
}
function get_role( $r ) {
	return $GLOBALS['sc_roles'][ $r ] ?? null;
}
function wp_roles() {
	$o             = new stdClass();
	$o->role_objects = $GLOBALS['sc_roles'] ?? array();
	return $o;
}
class Fake_Role {
	public array $caps = array();
	public function add_cap( $c ) {
		$this->caps[ $c ] = true;
	}
	public function remove_cap( $c ) {
		unset( $this->caps[ $c ] );
	}
}

// ---- network (all recorded, none performed) ---------------------------------------------------------------------
function sc_record_net( string $fn, array $args ) {
	$GLOBALS['sc_net'][] = array( $fn, $args );
	return new WP_Error( 'blocked', 'network is blocked in tests' );
}
function wp_remote_request( ...$a ) {
	return sc_record_net( __FUNCTION__, $a );
}
function wp_remote_get( ...$a ) {
	return sc_record_net( __FUNCTION__, $a );
}
function wp_remote_post( ...$a ) {
	return sc_record_net( __FUNCTION__, $a );
}
function wp_remote_head( ...$a ) {
	return sc_record_net( __FUNCTION__, $a );
}
function wp_safe_remote_request( ...$a ) {
	return sc_record_net( __FUNCTION__, $a );
}
function wp_safe_remote_get( ...$a ) {
	return sc_record_net( __FUNCTION__, $a );
}
function wp_safe_remote_post( ...$a ) {
	return sc_record_net( __FUNCTION__, $a );
}
function wp_remote_retrieve_response_code( $r ) {
	return 0;
}
function wp_remote_retrieve_header( $r, $h ) {
	return '';
}
function wp_remote_retrieve_body( $r ) {
	return '';
}

if ( ! function_exists( 'number_format_i18n' ) ) {
	function number_format_i18n( $n, $d = 0 ) { // phpcs:ignore
		return number_format( (float) $n, (int) $d );
	}
}
