<?php
/**
 * Minimal stand-ins for the WordPress functions the pure-logic classes use, so
 * they can be unit tested without WordPress. NOT WordPress: behaviour is the
 * bare minimum the tests need (and escaping mirrors WordPress's intent).
 */

define( 'ABSPATH', __DIR__ . '/' );

function wp_json_encode( $data, int $flags = 0, int $depth = 512 ) {
	return json_encode( $data, $flags, $depth );
}
function esc_html( $s ): string {
	return htmlspecialchars( (string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
}
function esc_attr( $s ): string {
	return htmlspecialchars( (string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
}
function esc_url( $s ): string {
	$s = (string) $s;
	if ( ! preg_match( '#^(https?:|mailto:|tel:|/|\#)#i', $s ) ) {
		return '';
	}
	return htmlspecialchars( $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
}
function __( $text, $domain = 'default' ) {
	return $text;
}
function esc_html__( $text, $domain = 'default' ) {
	return esc_html( $text );
}
function esc_attr__( $text, $domain = 'default' ) {
	return esc_attr( $text );
}
function current_user_can( $cap ) {
	return $GLOBALS['sc_can'] ?? false;
}
function _n( $single, $plural, $number, $domain = 'default' ) {
	return 1 === (int) $number ? $single : $plural;
}
