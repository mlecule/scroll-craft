<?php
/**
 * Single-use, short-lived authorisation for one specific outbound request.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Step 1 (preview) shows the person exactly what would be sent and issues a token bound to their user ID, the SHA-256 of
 * that exact payload and an expiry. Step 2 (send) must present the token. It is accepted once, within TTL seconds, for the
 * same user and the same payload; any other outcome (unknown, expired, reused, other user, changed payload, store
 * unavailable) fails closed.
 *
 * Concurrency: the record lives in the durable ledger and redemption is Ledger_Backend::take(), one atomic DELETE whose
 * affected-row count decides the winner. Two simultaneous requests with the same token cannot both receive the record.
 * A token that exists is consumed whatever the outcome, so a wrong guess or a mismatch cannot be retried.
 * Only a hash of the token is stored; the token is never logged and never appears in an export.
 */
final class Authorisation {

	public const TTL     = 300;
	private const PREFIX = 'a_';

	/**
	 * Ledger key for a token (hash only).
	 *
	 * @param string $token Token.
	 */
	private static function key( string $token ): string {
		return self::PREFIX . substr( hash( 'sha256', $token ), 0, 40 );
	}

	/**
	 * Issue a token. Returns an empty string, and no token exists, when the ledger cannot persist the record.
	 *
	 * @param int    $user_id      User.
	 * @param string $payload_hash SHA-256 hex of the exact payload.
	 */
	public static function issue( int $user_id, string $payload_hash ): string {
		$ledger = Ledger::backend();
		if ( ! $ledger->ready() ) {
			return '';
		}
		$now   = Clock::now();
		$token = bin2hex( random_bytes( 24 ) );
		$value = (string) wp_json_encode(
			array(
				'user' => $user_id,
				'hash' => $payload_hash,
				'exp'  => $now + self::TTL,
			)
		);
		if ( ! $ledger->put_once( self::key( $token ), $value, $now + self::TTL + 30 ) ) {
			return '';
		}
		// Expired records are removed here, now and then, so the table cannot grow without bound.
		if ( 1 === random_int( 1, 25 ) ) {
			Limits::purge();
		}
		return $token;
	}

	/**
	 * Redeem a token.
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
		$ledger = Ledger::backend();
		if ( ! $ledger->ready() ) {
			return $fail( 'ledger_unavailable', __( 'The add-on\'s database tables are not available, so nothing was sent. Deactivate and reactivate the add-on, or ask your host about database permissions.', 'scroll-craft-ai' ) );
		}
		$raw  = $ledger->take( self::key( $token ) );
		$data = is_string( $raw ) ? json_decode( $raw, true ) : null;
		if ( ! is_array( $data ) ) {
			return $fail( 'authorisation_invalid', __( 'That authorisation has expired or was already used. Nothing was sent. Preview the request again.', 'scroll-craft-ai' ) );
		}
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
