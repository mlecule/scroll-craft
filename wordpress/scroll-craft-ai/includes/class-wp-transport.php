<?php
/**
 * The only class that talks to the network (through the WordPress HTTP API).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Documented transport: a single wp_remote_request() call, reached only from Http_Provider::generate() after every gate has
 * passed. Redirects are never followed here; Http_Provider decides whether to re-check and re-send.
 */
final class Wp_Transport implements Transport {

	/**
	 * Send one request.
	 *
	 * @param string               $method    HTTP method.
	 * @param string               $url       URL.
	 * @param array<string,string> $headers   Headers.
	 * @param string               $body      Body.
	 * @param int                  $timeout   Seconds.
	 * @param int                  $max_bytes Size cap.
	 * @return array{error?:string,status?:int,headers?:array<string,string>,body?:string}
	 */
	public function request( string $method, string $url, array $headers, string $body, int $timeout, int $max_bytes ): array {
		$res = wp_remote_request(
			$url,
			array(
				'method'              => $method,
				'headers'             => $headers,
				'body'                => $body,
				'timeout'             => $timeout,
				'redirection'         => 0,
				'reject_unsafe_urls'  => true,
				'limit_response_size' => $max_bytes + 1,
				'sslverify'           => true,
				'user-agent'          => 'ScrollCraftAI/' . ( defined( 'SCROLL_CRAFT_AI_VERSION' ) ? SCROLL_CRAFT_AI_VERSION : '0' ),
			)
		);
		if ( is_wp_error( $res ) ) {
			return array( 'error' => 'transport_error' );
		}
		return array(
			'status'  => (int) wp_remote_retrieve_response_code( $res ),
			'headers' => array( 'location' => (string) wp_remote_retrieve_header( $res, 'location' ) ),
			'body'    => (string) wp_remote_retrieve_body( $res ),
		);
	}
}
