<?php
/**
 * Applies a model's structured patch to a scene (closed set of operations, no code).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * The result is only ever a proposal: it still goes through the core validator before it can be saved.
 */
final class Patch {

	public const MAX_OPS = 20;

	private const SCENE_SET = array( 'title', 'span', 'align', 'palette', 'background' );
	private const LAYER_SET = array( 'type', 'text', 'effect', 'from', 'to', 'level', 'url', 'name', 'hidden' );
	private const NULLABLE  = array( 'to', 'name' );
	private const PALETTE   = array( 'canvas', 'ink', 'accent' );

	/**
	 * Apply operations to a scene in compact input form.
	 *
	 * @param array<string,mixed> $scene Scene.
	 * @param mixed               $ops   Operations from the model.
	 * @return array{ok:bool,scene:array<string,mixed>,error:string}
	 */
	public static function apply( array $scene, $ops ): array {
		$fail = static fn( string $m ): array => array(
			'ok'    => false,
			'scene' => $scene,
			'error' => $m,
		);
		if ( ! is_array( $ops ) || ( array() !== $ops && ! array_is_list( $ops ) ) ) {
			return $fail( 'The patch must be a list.' );
		}
		if ( count( $ops ) > self::MAX_OPS ) {
			return $fail( 'The patch has too many operations.' );
		}
		$out = $scene;
		foreach ( $ops as $n => $op ) {
			if ( ! is_array( $op ) || ! isset( $op['op'] ) || ! is_string( $op['op'] ) ) {
				return $fail( 'Operation ' . $n . ' is not valid.' );
			}
			$layers = array_values( (array) ( $out['layers'] ?? array() ) );
			switch ( $op['op'] ) {
				case 'set_scene':
					if ( self::extra_keys( $op, array( 'op', 'set' ) ) || ! is_array( $op['set'] ?? null ) ) {
						return $fail( 'Operation ' . $n . ' has unexpected content.' );
					}
					foreach ( $op['set'] as $k => $v ) {
						if ( ! in_array( $k, self::SCENE_SET, true ) ) {
							return $fail( 'Operation ' . $n . ' may not set "' . (string) $k . '".' );
						}
						if ( 'palette' === $k ) {
							if ( ! is_array( $v ) || array() !== array_diff( array_keys( $v ), self::PALETTE ) ) {
								return $fail( 'Operation ' . $n . ' has an invalid palette.' );
							}
							$out['palette'] = array_merge( (array) ( $out['palette'] ?? array() ), $v );
						} elseif ( 'background' === $k ) {
							// Models may only change the overlay strength: never attach media.
							if ( ! is_array( $v ) || array() !== array_diff( array_keys( $v ), array( 'overlay' ) ) ) {
								return $fail( 'Operation ' . $n . ' may only change the background overlay.' );
							}
							$out['background'] = array_merge( (array) ( $out['background'] ?? array() ), $v );
						} else {
							$out[ $k ] = $v;
						}
					}
					break;
				case 'set_layer':
					if ( self::extra_keys( $op, array( 'op', 'index', 'set' ) ) || ! self::index( $op['index'] ?? null, count( $layers ) ) || ! is_array( $op['set'] ?? null ) ) {
						return $fail( 'Operation ' . $n . ' has an invalid layer index or content.' );
					}
					$i = (int) $op['index'];
					foreach ( $op['set'] as $k => $v ) {
						if ( ! in_array( $k, self::LAYER_SET, true ) ) {
							return $fail( 'Operation ' . $n . ' may not set layer key "' . (string) $k . '".' );
						}
						if ( null === $v ) {
							if ( ! in_array( $k, self::NULLABLE, true ) ) {
								return $fail( 'Operation ' . $n . ' cannot clear "' . $k . '".' );
							}
							unset( $layers[ $i ][ $k ] );
						} else {
							$layers[ $i ][ $k ] = $v;
						}
					}
					$out['layers'] = $layers;
					break;
				case 'add_layer':
					if ( self::extra_keys( $op, array( 'op', 'layer', 'index' ) ) || ! is_array( $op['layer'] ?? null ) || array() !== array_diff( array_keys( $op['layer'] ), self::LAYER_SET ) ) {
						return $fail( 'Operation ' . $n . ' has an invalid layer.' );
					}
					$at = isset( $op['index'] ) ? $op['index'] : count( $layers );
					if ( ! is_int( $at ) || $at < 0 || $at > count( $layers ) ) {
						return $fail( 'Operation ' . $n . ' has an invalid position.' );
					}
					array_splice( $layers, $at, 0, array( $op['layer'] ) );
					$out['layers'] = $layers;
					break;
				case 'remove_layer':
					if ( self::extra_keys( $op, array( 'op', 'index' ) ) || ! self::index( $op['index'] ?? null, count( $layers ) ) ) {
						return $fail( 'Operation ' . $n . ' has an invalid layer index.' );
					}
					array_splice( $layers, (int) $op['index'], 1 );
					$out['layers'] = $layers;
					break;
				default:
					return $fail( 'Operation ' . $n . ' is not a known operation.' );
			}
		}
		return array(
			'ok'    => true,
			'scene' => $out,
			'error' => '',
		);
	}

	/**
	 * Does the operation carry keys other than the allowed ones?
	 *
	 * @param array<mixed>      $op      Operation.
	 * @param array<int,string> $allowed Allowed keys.
	 */
	private static function extra_keys( array $op, array $allowed ): bool {
		return array() !== array_diff( array_keys( $op ), $allowed );
	}

	/**
	 * Is this a valid existing layer index?
	 *
	 * @param mixed $i     Index.
	 * @param int   $count Number of layers.
	 */
	private static function index( $i, int $count ): bool {
		return is_int( $i ) && $i >= 0 && $i < $count;
	}
}
