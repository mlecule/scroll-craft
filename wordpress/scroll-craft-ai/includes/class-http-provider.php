<?php
/**
 * Generic JSON-over-HTTPS provider (OpenAI-compatible or Anthropic-style endpoints).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * A skeleton, never exercised against a real service by this repository's tests (they inject a fake Transport).
 * Safety rails: https only; host must be on the administrator's allowlist and resolve to public addresses; no user info,
 * no odd ports; redirects are refused unless a 307/308 points to another allowlisted https host (at most two hops);
 * response size is capped; timeout is bounded; the key comes only from Secrets and goes only into the one header.
 */
final class Http_Provider implements Provider {

	public const ID = 'http';

	private const MAX_HOPS = 2;

	/**
	 * Settings snapshot.
	 *
	 * @var array<string,mixed>
	 */
	private array $s;

	/**
	 * Transport.
	 *
	 * @var Transport
	 */
	private Transport $transport;

	/**
	 * Host resolver (injectable for tests).
	 *
	 * @var callable|null
	 */
	private $resolver;

	/**
	 * Constructor performs no I/O.
	 *
	 * @param array<string,mixed> $settings  Settings (endpoint, api_style, model, allowed_hosts, timeout, max_response_bytes, cost_per_request).
	 * @param Transport           $transport Transport.
	 * @param callable|null       $resolver  Host resolver.
	 */
	public function __construct( array $settings, Transport $transport, ?callable $resolver = null ) {
		$this->s         = $settings;
		$this->transport = $transport;
		$this->resolver  = $resolver;
	}

	/**
	 * Id.
	 */
	public function id(): string {
		return self::ID;
	}

	/**
	 * Label.
	 */
	public function label(): string {
		return __( 'Your own HTTPS endpoint (OpenAI-compatible or Anthropic-style)', 'scroll-craft-ai' );
	}

	/**
	 * Needs a key.
	 */
	public function requires_credentials(): bool {
		return true;
	}

	/**
	 * Is a key available (constant or environment)?
	 */
	public function has_credentials(): bool {
		return Secrets::status()['found'];
	}

	/**
	 * Host the request would go to, or an empty string when the endpoint is missing, not https, or off the allowlist
	 * (the service refuses to continue with an empty destination).
	 */
	public function destination(): string {
		return $this->host();
	}

	/**
	 * Configured cost estimate.
	 */
	public function estimated_cost(): float {
		return (float) ( $this->s['cost_per_request'] ?? 0 );
	}

	/**
	 * Host of the configured endpoint if it passes the static checks (no DNS here, so previews never resolve names).
	 */
	private function host(): string {
		$url = (string) ( $this->s['endpoint'] ?? '' );
		$p   = parse_url( $url ); // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- pure string work.
		$h   = is_array( $p ) && isset( $p['host'] ) ? strtolower( rtrim( (string) $p['host'], '.' ) ) : '';
		return ( '' !== $h && Url_Guard::valid_hostname( $h ) && Url_Guard::host_allowed( $h, (array) ( $this->s['allowed_hosts'] ?? array() ) ) && 1 === preg_match( '#^https://#i', $url ) ) ? $h : '';
	}

	/**
	 * Send the request and return the decoded JSON answer.
	 *
	 * @param array<string,mixed> $request Prepared request.
	 * @return array<string,mixed>
	 */
	public function generate( array $request ): array {
		$key = Secrets::api_key();
		if ( '' === $key ) {
			return $this->fail( 'no_credentials', 'No API key was found in a constant or environment variable.' );
		}
		$url     = (string) ( $this->s['endpoint'] ?? '' );
		$allowed = (array) ( $this->s['allowed_hosts'] ?? array() );
		$timeout = (int) ( $this->s['timeout'] ?? 20 );
		$max     = (int) ( $this->s['max_response_bytes'] ?? 200000 );
		$style   = (string) ( $this->s['api_style'] ?? 'openai' );
		$model   = (string) ( $this->s['model'] ?? '' );
		$tokens  = (int) ( $request['max_output_tokens'] ?? 1000 );
		$system  = (string) ( $request['system'] ?? '' );
		$user    = (string) ( $request['user'] ?? '' );

		if ( 'anthropic' === $style ) {
			$body    = array(
				'model'       => $model,
				'max_tokens'  => $tokens,
				'temperature' => 0,
				'system'      => $system,
				'messages'    => array(
					array(
						'role'    => 'user',
						'content' => $user,
					),
				),
			);
			$headers = array(
				'content-type'      => 'application/json',
				'x-api-key'         => $key,
				'anthropic-version' => '2023-06-01',
			);
		} else {
			$body    = array(
				'model'       => $model,
				'max_tokens'  => $tokens,
				'temperature' => 0,
				'messages'    => array(
					array(
						'role'    => 'system',
						'content' => $system,
					),
					array(
						'role'    => 'user',
						'content' => $user,
					),
				),
			);
			$headers = array(
				'content-type'  => 'application/json',
				'authorization' => 'Bearer ' . $key,
			);
		}
		$json = wp_json_encode( $body );
		if ( ! is_string( $json ) ) {
			return $this->fail( 'encode_failed', 'The request could not be encoded.' );
		}

		$res    = array();
		$status = 0;
		$sent   = false;
		for ( $hop = 0; $hop <= self::MAX_HOPS; $hop++ ) {
			$g = Url_Guard::check( $url, $allowed, $this->resolver );
			if ( ! $g['ok'] ) {
				return $this->fail( $g['code'], $g['message'], $sent );
			}
			$res = $this->transport->request( 'POST', $url, $headers, $json, $timeout, $max );
			if ( ! empty( $res['sent'] ) || ! isset( $res['error'] ) ) {
				$sent = true;
			}
			if ( isset( $res['error'] ) ) {
				$why = is_string( $res['error'] ) && in_array( $res['error'], array( 'pinning_unavailable', 'private_ip', 'dns_failed', 'bad_url' ), true ) ? $res['error'] : 'transport_error';
				return $this->fail( $why, 'The provider could not be reached.', $sent );
			}
			$status = (int) ( $res['status'] ?? 0 );
			if ( in_array( $status, array( 307, 308 ), true ) ) {
				$loc = (string) ( $res['headers']['location'] ?? '' );
				if ( 1 !== preg_match( '#^https://#i', $loc ) ) {
					return $this->fail( 'redirect_refused', 'The provider redirected somewhere that is not allowed.', $sent );
				}
				$url = $loc; // Re-checked at the top of the loop: allowlist, https, public addresses.
				continue;
			}
			if ( $status >= 300 && $status < 400 ) {
				return $this->fail( 'redirect_refused', 'The provider redirected and the request was not repeated.', $sent );
			}
			break;
		}
		if ( in_array( $status, array( 307, 308 ), true ) ) {
			return $this->fail( 'redirect_refused', 'Too many redirects.', $sent );
		}
		if ( $status < 200 || $status > 299 ) {
			return $this->fail( 'http_error', 'The provider answered with HTTP status ' . $status . '.', $sent );
		}
		$text = (string) ( $res['body'] ?? '' );
		if ( strlen( $text ) > $max ) {
			return $this->fail( 'response_too_large', 'The provider\'s answer was larger than the limit.', $sent );
		}
		return $this->parse( $text, $style );
	}

	/**
	 * Pull the model's JSON answer out of a response body.
	 *
	 * @param string $text  Response body.
	 * @param string $style api style.
	 * @return array<string,mixed>
	 */
	private function parse( string $text, string $style ): array {
		$outer = json_decode( $text, true, 16 );
		if ( ! is_array( $outer ) ) {
			return $this->fail( 'bad_response', 'The provider\'s answer was not JSON.', true );
		}
		$content = 'anthropic' === $style ? ( $outer['content'][0]['text'] ?? null ) : ( $outer['choices'][0]['message']['content'] ?? null );
		if ( ! is_string( $content ) ) {
			return $this->fail( 'bad_response', 'The provider\'s answer had an unexpected shape.', true );
		}
		$content = trim( $content );
		if ( 1 === preg_match( '/^```(?:json)?\s*(.*?)\s*```$/s', $content, $m ) ) {
			$content = $m[1];
		}
		$data = json_decode( $content, true, 16 );
		if ( ! is_array( $data ) ) {
			return $this->fail( 'bad_response', 'The provider did not return a JSON object.', true );
		}
		return array(
			'ok'    => true,
			'data'  => $data,
			'raw'   => $content,
			'sent'  => true,
			'usage' => self::usage( $outer ),
		);
	}

	/**
	 * Usage the provider REPORTED (numbers only; the response text is not kept). A provider that does not report usage
	 * yields nulls, and the request stays priced at the administrator's per-request estimate.
	 *
	 * @param array<string,mixed> $outer Decoded response.
	 * @return array{input_tokens:int|null,output_tokens:int|null,cost:float|null}
	 */
	private static function usage( array $outer ): array {
		$u    = isset( $outer['usage'] ) && is_array( $outer['usage'] ) ? $outer['usage'] : array();
		$num  = static fn( $v ): ?int => ( is_int( $v ) || ( is_string( $v ) && ctype_digit( $v ) ) ) && (int) $v >= 0 && (int) $v <= 100000000 ? (int) $v : null;
		$in   = $num( $u['prompt_tokens'] ?? $u['input_tokens'] ?? null );
		$out  = $num( $u['completion_tokens'] ?? $u['output_tokens'] ?? null );
		$cost = isset( $u['cost'] ) && is_numeric( $u['cost'] ) && (float) $u['cost'] >= 0 && (float) $u['cost'] <= 1000 ? (float) $u['cost'] : null;
		return array(
			'input_tokens'  => $in,
			'output_tokens' => $out,
			'cost'          => $cost,
		);
	}

	/**
	 * Failure result. Messages here are fixed strings: no response body or header is ever echoed.
	 *
	 * @param string $code    Code.
	 * @param string $message Message.
	 * @param bool   $sent    Did a request leave this server before the failure?
	 * @return array<string,mixed>
	 */
	private function fail( string $code, string $message, bool $sent = false ): array {
		return array(
			'ok'      => false,
			'code'    => $code,
			'message' => $message,
			'sent'    => $sent,
		);
	}
}
