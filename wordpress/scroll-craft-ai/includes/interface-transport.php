<?php
/**
 * HTTP transport used by Http_Provider (injectable so tests never touch a network).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * One method. The production implementation (Wp_Transport) wraps wp_remote_request(); tests inject a fake.
 */
interface Transport {

	/**
	 * Perform ONE request. Must not follow redirects.
	 *
	 * @param string               $method    HTTP method.
	 * @param string               $url       Already-checked https URL.
	 * @param array<string,string> $headers   Request headers.
	 * @param string               $body      Request body.
	 * @param int                  $timeout   Seconds.
	 * @param int                  $max_bytes Response size cap.
	 * @return array{error?:string,status?:int,headers?:array<string,string>,body?:string,sent?:bool}
	 */
	public function request( string $method, string $url, array $headers, string $body, int $timeout, int $max_bytes ): array;
}
