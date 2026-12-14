<?php
/**
 * Single-use, short-lived authorisation for one specific outbound request.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Step 1 (preview) shows the person exactly what would be sent and issues a token bound to their user ID and the SHA-256 of
 * that exact payload. Step 2 (send) must present the token. It is accepted once, within TTL seconds, for the same user and
 * the same payload; any other outcome (unknown, expired, reused, other user, changed payload) fails closed. Only a hash of
 * the token is stored. The token is not a provider credential and is useless without a logged-in session of that user.
 */
final class Authorisation {

	public const TTL     = 300;
	private const PREFIX = 'scroll_craft_ai_auth_';

	/**
	 * Issue a token.
	 *
	 * @param int    $user_id      User.
	 * @param string $payload_hash SHA-256 hex of the exact payload.
	 */
	public static function issue( int $user_id, string $payload_hash ): string {
		$token = bin2hex( random_bytes( 24 ) );
		set_transient(
			self::PREFIX . substr( hash( 'sha256', $token ), 0, 40 ),
			array(
				'user' => $user_id,
				'hash' => $payload_hash,
				'exp'  => Clock::now() + self::TTL,
			),
			self::TTL + 30
		);
		return $token;
	}

	/**
	 * Redeem a token. A token that exists is consumed whatever the outcome, so a wrong guess cannot be retried.
	 *
	 * @param string $token        Presented token.
	 * @param int    $user_id      Current user.
	 * @param string $payload_hash SHA-256 hex of the payload about to be sent.
	 * @return array{ok:bool,code:string,message:string}
	 */
	public static function redeem( string $token, int $user_id, string $payload_hash ): array {
		$fail = static fn( string $code, string $msg ): array => array(
			'ok'      => false,
			'code'    => $code,
			'message' => $msg,
		);
		if ( 1 !== preg_match( '/^[a-f0-9]{48}$/D', $token ) ) {
			return $fail( 'authorisation_required', __( 'Nothing was sent. Review the preview and press Send to authorise this request.', 'scroll-craft-ai' ) );
		}
		$key  = self::PREFIX . substr( hash( 'sha256', $token ), 0, 40 );
		$data = get_transient( $key );
		if ( ! is_array( $data ) ) {
			return $fail( 'authorisation_invalid', __( 'That authorisation has expired or was already used. Nothing was sent. Preview the request again.', 'scroll-craft-ai' ) );
		}
		delete_transient( $key );
		if ( ! isset( $data['exp'], $data['user'], $data['hash'] ) || Clock::now() > (int) $data['exp'] ) {
			return $fail( 'authorisation_invalid', __( 'That authorisation has expired or was already used. Nothing was sent. Preview the request again.', 'scroll-craft-ai' ) );
		}
		if ( (int) $data['user'] !== $user_id || ! hash_equals( (string) $data['hash'], $payload_hash ) ) {
			return $fail( 'authorisation_mismatch', __( 'That authorisation was for a different request. Nothing was sent. Preview the request again.', 'scroll-craft-ai' ) );
		}
		return array(
			'ok'      => true,
			'code'    => 'ok',
			'message' => '',
		);
	}
}
