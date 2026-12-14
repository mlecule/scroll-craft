<?php
/**
 * Add-on settings (one option) and the kill switch.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Settings never include a credential. The API key comes from a constant or an environment variable (see Secrets).
 */
final class Settings {

	public const OPTION   = 'scroll_craft_ai_settings';
	public const KILL     = 'SCROLL_CRAFT_AI_DISABLED';
	public const MAX_HOST = 20;

	/**
	 * Defaults: everything off, conservative limits.
	 *
	 * @return array<string,mixed>
	 */
	public static function defaults(): array {
		return array(
			'enabled'            => false,
			'provider'           => 'mock',
			'endpoint'           => '',
			'api_style'          => 'openai',
			'model'              => '',
			'allowed_hosts'      => array(),
			'max_prompt_chars'   => 1500,
			'max_scene_chars'    => 12000,
			'max_output_tokens'  => 1500,
			'user_hour'          => 10,
			'user_day'           => 40,
			'site_hour'          => 30,
			'site_day'           => 150,
			'write_hour'         => 60,
			'monthly_cost_cap'   => 0.0,
			'cost_per_request'   => 0.0,
			'price_in_per_mtok'  => 0.0,
			'price_out_per_mtok' => 0.0,
			'timeout'            => 20,
			'max_response_bytes' => 200000,
		);
	}

	/**
	 * Hard ceilings no setting can exceed.
	 *
	 * @return array<string,array{0:int|float,1:int|float}>
	 */
	public static function bounds(): array {
		return array(
			'max_prompt_chars'   => array( 50, 4000 ),
			'max_scene_chars'    => array( 500, 20000 ),
			'max_output_tokens'  => array( 100, 4000 ),
			'user_hour'          => array( 1, 200 ),
			'user_day'           => array( 1, 1000 ),
			'site_hour'          => array( 1, 1000 ),
			'site_day'           => array( 1, 5000 ),
			'write_hour'         => array( 1, 1000 ),
			'monthly_cost_cap'   => array( 0, 100000 ),
			'cost_per_request'   => array( 0, 100 ),
			'price_in_per_mtok'  => array( 0, 1000 ),
			'price_out_per_mtok' => array( 0, 1000 ),
			'timeout'            => array( 3, 60 ),
			'max_response_bytes' => array( 10000, 1000000 ),
		);
	}

	/**
	 * Is the hard kill switch on (constant or environment variable)?
	 */
	public static function kill_switch(): bool {
		if ( defined( self::KILL ) && filter_var( constant( self::KILL ), FILTER_VALIDATE_BOOLEAN ) ) {
			return true;
		}
		$env = getenv( self::KILL );
		return is_string( $env ) && filter_var( $env, FILTER_VALIDATE_BOOLEAN );
	}

	/**
	 * Is the feature on? Off unless an administrator switched it on AND the kill switch is not set.
	 */
	public static function enabled(): bool {
		if ( self::kill_switch() ) {
			return false;
		}
		$s = get_option( self::OPTION, array() );
		return is_array( $s ) && ! empty( $s['enabled'] );
	}

	/**
	 * All settings, merged over the defaults and re-sanitised (an edited database row cannot exceed the bounds).
	 *
	 * @return array<string,mixed>
	 */
	public static function all(): array {
		$stored = get_option( self::OPTION, array() );
		return self::sanitise( is_array( $stored ) ? $stored : array() );
	}

	/**
	 * Clean untrusted settings input.
	 *
	 * @param array<string,mixed> $in Raw input.
	 * @return array<string,mixed>
	 */
	public static function sanitise( array $in ): array {
		$out            = self::defaults();
		$out['enabled'] = ! empty( $in['enabled'] );

		$provider        = isset( $in['provider'] ) && is_string( $in['provider'] ) ? strtolower( $in['provider'] ) : 'mock';
		$provider        = preg_replace( '/[^a-z0-9_\-]/', '', $provider ) ?? '';
		$out['provider'] = '' !== $provider ? substr( $provider, 0, 40 ) : 'mock';

		$endpoint        = isset( $in['endpoint'] ) && is_string( $in['endpoint'] ) ? trim( $in['endpoint'] ) : '';
		$out['endpoint'] = ( strlen( $endpoint ) <= 2048 && 1 === preg_match( '#^https://[\x21-\x7E]+$#D', $endpoint ) ) ? $endpoint : '';

		$style            = isset( $in['api_style'] ) && is_string( $in['api_style'] ) ? $in['api_style'] : 'openai';
		$out['api_style'] = in_array( $style, array( 'openai', 'anthropic' ), true ) ? $style : 'openai';

		$model        = isset( $in['model'] ) && is_string( $in['model'] ) ? $in['model'] : '';
		$out['model'] = substr( preg_replace( '/[^A-Za-z0-9._:\/\-]/', '', $model ) ?? '', 0, 100 );

		$hosts = $in['allowed_hosts'] ?? array();
		if ( is_string( $hosts ) ) {
			$split = preg_split( '/[\s,]+/', $hosts );
			$hosts = is_array( $split ) ? $split : array();
		}
		$clean = array();
		foreach ( is_array( $hosts ) ? $hosts : array() as $h ) {
			$h = is_string( $h ) ? strtolower( trim( $h ) ) : '';
			if ( '' !== $h && Url_Guard::valid_pattern( $h ) ) {
				$clean[ $h ] = $h;
			}
		}
		$out['allowed_hosts'] = array_slice( array_values( $clean ), 0, self::MAX_HOST );

		foreach ( self::bounds() as $k => $range ) {
			$def = $out[ $k ];
			$raw = $in[ $k ] ?? $def;
			if ( is_float( $def ) ) {
				$n         = is_numeric( $raw ) ? (float) $raw : $def;
				$n         = max( (float) $range[0], min( (float) $range[1], $n ) );
				$out[ $k ] = round( $n, 4 );
			} else {
				$n         = is_numeric( $raw ) ? (int) $raw : $def;
				$out[ $k ] = max( (int) $range[0], min( (int) $range[1], $n ) );
			}
		}
		return $out;
	}
}
