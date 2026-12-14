<?php
/**
 * The only class that talks to the network (through the WordPress HTTP API, with the connection pinned).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * One wp_remote_request() call, reached only from Http_Provider::generate() after every gate has passed. Redirects are never
 * followed here; Http_Provider decides whether to re-check and re-send.
 *
 * Connection pinning (closes the DNS-rebinding window of the old check-then-connect design):
 * 1. The destination name is resolved exactly ONCE, here.
 * 2. Every address in that answer must be public (Url_Guard::public_ip); one private, reserved or special address refuses
 *    the request (an attacker cannot hide one among good ones).
 * 3. The validated addresses are handed to cURL through CURLOPT_RESOLVE for this one request, so the HTTP library does NOT
 *    resolve the name again. TLS still verifies the certificate against the original host name (SNI and Host unchanged).
 * 4. Fail closed whenever pinning cannot be guaranteed: no cURL, a cURL-less WordPress transport, or an HTTP proxy that
 *    would make the connection somewhere else.
 */
final class Wp_Transport implements Transport {

	/**
	 * Host to addresses (default: DNS).
	 *
	 * @var callable
	 */
	private $resolver;

	/**
	 * Address policy: may we connect to this address? Default: public addresses only. Only tests replace it.
	 *
	 * @var callable
	 */
	private $ip_ok;

	/**
	 * Also ask WordPress to validate the URL itself (reject_unsafe_urls). On in production; only the local-fixture tests turn
	 * it off, because that check resolves the name through the system resolver and the fixture's name has no DNS record.
	 *
	 * @var bool
	 */
	private bool $wp_url_check;

	/**
	 * Constructor.
	 *
	 * @param callable|null $resolver     Host to addresses.
	 * @param callable|null $ip_ok        Address policy.
	 * @param bool          $wp_url_check Keep WordPress's own URL check on (default).
	 */
	public function __construct( ?callable $resolver = null, ?callable $ip_ok = null, bool $wp_url_check = true ) {
		$this->resolver     = $resolver ?? array( Url_Guard::class, 'resolve' );
		$this->ip_ok        = $ip_ok ?? array( Url_Guard::class, 'public_ip' );
		$this->wp_url_check = $wp_url_check;
	}

	/**
	 * Can this server pin a connection? True only when WordPress will use cURL and no proxy is in the way.
	 *
	 * @param string $url URL about to be requested.
	 */
	public static function can_pin( string $url ): bool {
		if ( ! function_exists( 'curl_setopt' ) || ! defined( 'CURLOPT_RESOLVE' ) ) {
			return false;
		}
		if ( class_exists( '\WpOrg\Requests\Transport\Curl' ) && ! \WpOrg\Requests\Transport\Curl::test( array( 'ssl' => true ) ) ) {
			return false;
		}
		if ( class_exists( 'WP_HTTP_Proxy' ) ) {
			$proxy = new \WP_HTTP_Proxy();
			if ( $proxy->is_enabled() && $proxy->send_through_proxy( $url ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Send one request.
	 *
	 * @param string               $method    HTTP method.
	 * @param string               $url       URL.
	 * @param array<string,string> $headers   Headers.
	 * @param string               $body      Body.
	 * @param int                  $timeout   Seconds.
	 * @param int                  $max_bytes Size cap.
	 * @return array{error?:string,status?:int,headers?:array<string,string>,body?:string,sent?:bool}
	 */
	public function request( string $method, string $url, array $headers, string $body, int $timeout, int $max_bytes ): array {
		$p    = parse_url( $url ); // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- pure string work.
		$host = is_array( $p ) && isset( $p['host'] ) ? strtolower( rtrim( (string) $p['host'], '.' ) ) : '';
		$port = is_array( $p ) && isset( $p['port'] ) ? (int) $p['port'] : 443;
		if ( '' === $host || ( is_array( $p ) && 'https' !== strtolower( (string) ( $p['scheme'] ?? '' ) ) ) ) {
			return array(
				'error' => 'bad_url',
				'sent'  => false,
			);
		}
		if ( ! self::can_pin( $url ) ) {
			return array(
				'error' => 'pinning_unavailable',
				'sent'  => false,
			);
		}
		$ips = array_values( array_unique( array_map( 'strval', (array) ( $this->resolver )( $host ) ) ) );
		if ( array() === $ips ) {
			return array(
				'error' => 'dns_failed',
				'sent'  => false,
			);
		}
		foreach ( $ips as $ip ) {
			if ( ! (bool) ( $this->ip_ok )( $ip ) ) {
				return array(
					'error' => 'private_ip',
					'sent'  => false,
				);
			}
		}
		$entry   = $host . ':' . $port . ':' . implode(
			',',
			array_map( static fn( string $ip ): string => str_contains( $ip, ':' ) ? '[' . $ip . ']' : $ip, $ips )
		);
		$applied = false;
		$hook    = static function ( $handle, $args, $target ) use ( $entry, $host, &$applied ): void {
			$t = is_string( $target ) ? parse_url( $target, PHP_URL_HOST ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- pure string work.
			if ( ! is_string( $t ) || strtolower( rtrim( $t, '.' ) ) !== $host ) {
				return;
			}
			curl_setopt( $handle, CURLOPT_RESOLVE, array( $entry ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.curl_curl_setopt -- pins the validated address; there is no WordPress API for it.
			$applied = true;
		};
		add_action( 'http_api_curl', $hook, PHP_INT_MAX, 3 );
		try {
			$res = wp_remote_request(
				$url,
				array(
					'method'              => $method,
					'headers'             => $headers,
					'body'                => $body,
					'timeout'             => $timeout,
					'redirection'         => 0,
					'reject_unsafe_urls'  => $this->wp_url_check,
					'limit_response_size' => $max_bytes + 1,
					'sslverify'           => true,
					'user-agent'          => 'ScrollCraftAI/' . ( defined( 'SCROLL_CRAFT_AI_VERSION' ) ? SCROLL_CRAFT_AI_VERSION : '0' ),
				)
			);
		} finally {
			remove_action( 'http_api_curl', $hook, PHP_INT_MAX );
		}
		if ( ! $applied ) {
			// The pin was not applied (an unexpected WordPress transport). The answer is discarded unread.
			return array(
				'error' => 'pinning_unavailable',
				'sent'  => true,
			);
		}
		if ( is_wp_error( $res ) ) {
			return array(
				'error' => 'transport_error',
				'sent'  => true,
			);
		}
		return array(
			'status'  => (int) wp_remote_retrieve_response_code( $res ),
			'headers' => array( 'location' => (string) wp_remote_retrieve_header( $res, 'location' ) ),
			'body'    => (string) wp_remote_retrieve_body( $res ),
			'sent'    => true,
		);
	}
}
