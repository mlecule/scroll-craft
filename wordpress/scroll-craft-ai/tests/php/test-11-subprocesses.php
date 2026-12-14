<?php
/**
 * Runs the tests that need their own PHP process (a constant or the absence of the core plugin cannot be undone in-process).
 */

foreach ( array(
	'core absent'   => array( 'core.php', 'absent' ),
	'core too old'  => array( 'core.php', 'old' ),
	'kill switch'   => array( 'killswitch.php' ),
	'key constant'  => array( 'const-secret.php' ),
) as $label => $spec ) {
	$cmd = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/proc/' . $spec[0] ) . ( isset( $spec[1] ) ? ' ' . escapeshellarg( $spec[1] ) : '' ) . ' 2>&1';
	$out = array();
	$rc  = 0;
	exec( $cmd, $out, $rc );
	$text = implode( "\n", $out );
	ok( 0 === $rc && 1 === preg_match( '/(\d+) passed, 0 failed/', $text, $m ), 'subprocess: ' . $label, $text );
	if ( ! empty( $m[1] ) ) {
		$GLOBALS['sc_pass'] += (int) $m[1] - 1; // The wrapper's own ok() above already counted one.
	}
}
