<?php
/**
 * One-hour auth cookies for the existing administrator, made by WP-CLI (no password typed, no account created).
 *   wp eval-file showcase/tools/make-auth-cookies.php > cookies.json     (keep the file outside the repository; delete it afterwards)
 */
if ( ! defined( 'ABSPATH' ) || 'local' !== wp_get_environment_type() ) {
	exit( 1 );
}
$user = get_users( array( 'role' => 'administrator', 'number' => 1, 'orderby' => 'ID', 'order' => 'ASC' ) )[0];
$exp  = time() + HOUR_IN_SECONDS;
echo wp_json_encode( array(
	array( 'name' => AUTH_COOKIE, 'value' => wp_generate_auth_cookie( $user->ID, $exp, 'auth' ) ),
	array( 'name' => LOGGED_IN_COOKIE, 'value' => wp_generate_auth_cookie( $user->ID, $exp, 'logged_in' ) ),
) );
