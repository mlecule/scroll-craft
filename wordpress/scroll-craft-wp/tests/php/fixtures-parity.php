<?php
/**
 * Runs the SHARED scene fixtures (packages/scene-schema/fixtures) through the
 * PHP validator. The JS reference validator is tested against the same files,
 * so the two implementations cannot silently diverge.
 */

use ScrollCraftWP\Scene;

$base = dirname( __DIR__, 4 ) . '/packages/scene-schema/fixtures';

/**
 * Read a "layers[1].url"-style path from a normalised scene.
 */
function sc_at( array $scene, string $path ) {
	$cur = $scene;
	foreach ( explode( '.', $path ) as $seg ) {
		if ( preg_match( '/^([A-Za-z_]+)\[(\d+)\]$/', $seg, $m ) ) {
			$cur = $cur[ $m[1] ][ (int) $m[2] ] ?? null;
		} else {
			$cur = is_array( $cur ) ? ( $cur[ $seg ] ?? null ) : null;
		}
	}
	return $cur;
}

function sc_same( $a, $b ): bool {
	if ( ( is_int( $a ) || is_float( $a ) ) && ( is_int( $b ) || is_float( $b ) ) ) {
		return abs( $a - $b ) < 1e-9;
	}
	return $a === $b;
}

foreach ( glob( $base . '/valid/*.json' ) as $file ) {
	$fx = json_decode( (string) file_get_contents( $file ), true );
	$r  = Scene::validate( $fx['input'] );
	$n  = 'valid/' . basename( $file );
	ok( true === $r['ok'], $n . ' accepted', wp_json_encode( $r['errors'] ) );
	if ( ! $r['ok'] ) {
		continue;
	}
	foreach ( $fx['expect']['values'] as $path => $want ) {
		$got = sc_at( $r['scene'], $path );
		ok( sc_same( $got, $want ), $n . ' ' . $path, var_export( $got, true ) . ' != ' . var_export( $want, true ) );
	}
}

foreach ( glob( $base . '/invalid/*.json' ) as $file ) {
	$fx = json_decode( (string) file_get_contents( $file ), true );
	$r  = Scene::validate( $fx['input'] );
	$n  = 'invalid/' . basename( $file );
	ok( false === $r['ok'] && null === $r['scene'], $n . ' rejected' );
	$got  = array_map( static fn( $e ) => $e['path'] . '|' . $e['code'], $r['errors'] );
	$want = array_map( static fn( $e ) => $e['path'] . '|' . $e['code'], $fx['expect']['errors'] );
	sort( $got );
	sort( $want );
	ok( $got === $want, $n . ' error set', wp_json_encode( $got ) . ' != ' . wp_json_encode( $want ) );
}
