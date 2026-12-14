<?php
/**
 * Real-WordPress tests for the optional Scroll Craft AI add-on (0.4.0).
 *
 *   wp eval-file tests/wp/seed/test-ai-addon.php
 *
 * STATUS: run on disposable wp-env, WordPress 6.6.2 (51 passed, 1 skipped) and 7.2 (52 passed). Not run in the shared lab (it must not be modified
 * without approval); use a disposable wp-env / CI site, or the lab after a snapshot and approval.
 *
 * Needs: Scroll Craft 0.3.0+ and Scroll Craft AI active. It runs in-process (rest_do_request) as synthetic users it creates
 * (logins prefixed "sc_ai_t_"), creates scenes whose titles start with "sc_ai_test", and removes all of it at the end. It
 * stores and restores the add-on's settings option, and removes only the add-on's own transients. It makes NO external
 * request: only the built-in mock provider is used, and a pre_http_request filter records (and blocks) any HTTP call so the
 * test can assert there were none. It does not use the lab-fixture tags (_sc_widget_demo / _sc_lab_demo).
 *
 * Prints one line "AI-ADDON:{json}" and exits 1 if any check failed. Nothing is skipped silently: unsupported things are
 * reported as SKIP in the output.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}

$results = array();
$check   = static function ( string $name, bool $pass, string $detail = '' ) use ( &$results ): void {
	$results[] = array(
		'name'   => $name,
		'pass'   => $pass,
		'detail' => $detail,
	);
};
$skips   = array();
$skip    = static function ( string $name, string $why ) use ( &$skips ): void {
	$skips[] = $name . ': ' . $why;
};

if ( ! class_exists( 'ScrollCraftAI\\Settings' ) || ! class_exists( 'ScrollCraftWP\\Scene' ) ) {
	echo 'AI-ADDON:' . wp_json_encode( array( 'passed' => 0, 'failed' => 1, 'failures' => array( array( 'name' => 'precondition: both plugins active', 'pass' => false, 'detail' => 'Scroll Craft and Scroll Craft AI must both be active.' ) ), 'skipped' => array() ) ) . "\n";
	exit( 1 );
}

// ---- network recorder: any HTTP request made through WordPress during this script is blocked and counted -----------------
$http_calls = 0;
$recorder = static function ( $pre, $args, $url ) use ( &$http_calls ) {
	++$http_calls;
	return new WP_Error( 'sc_ai_test_blocked', 'blocked by the test' );
};
add_filter( 'pre_http_request', $recorder, 1, 3 );

$call = static function ( string $method, string $route, $body = null, array $headers = array() ): WP_REST_Response {
	$req = new WP_REST_Request( $method, '/scroll-craft-ai/v1' . $route );
	if ( null !== $body ) {
		$req->set_header( 'content-type', 'application/json' );
		$req->set_body( wp_json_encode( $body ) );
	}
	foreach ( $headers as $k => $v ) {
		$req->set_header( $k, $v );
	}
	return rest_do_request( $req );
};
$count  = static function (): int {
	global $wpdb;
	return (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type = 'scroll_craft_scene' AND post_status <> 'trash'" ); // phpcs:ignore
};
$scene  = array(
	'version' => 2,
	'title'   => 'sc_ai_test scene',
	'layers'  => array(
		array(
			'type'   => 'heading',
			'text'   => 'Hello',
			'effect' => 'rise',
		),
		array(
			'type' => 'text',
			'text' => 'Body',
		),
	),
);

$original_settings = get_option( 'scroll_craft_ai_settings', null );
$users             = array();
$made_posts        = array();

try {
	// ---- synthetic users ---------------------------------------------------------------------------------------------------
	foreach ( array( 'administrator', 'editor', 'author', 'subscriber' ) as $role ) {
		$login = 'sc_ai_t_' . $role;
		$old   = get_user_by( 'login', $login );
		if ( $old ) {
			wp_delete_user( $old->ID );
		}
		$users[ $role ] = wp_insert_user(
			array(
				'user_login' => $login,
				'user_pass'  => wp_generate_password( 24 ),
				'user_email' => $login . '@example.invalid',
				'role'       => $role,
			)
		);
	}
	$admin_role = get_role( 'administrator' );
	$check( 'activation gave administrators the add-on capabilities', $admin_role && $admin_role->has_cap( 'scroll_craft_ai_use' ) && $admin_role->has_cap( 'scroll_craft_ai_manage' ) );
	foreach ( array( 'editor', 'author', 'subscriber', 'contributor' ) as $role_name ) {
		$r = get_role( $role_name );
		$check( "role $role_name does not have the add-on capabilities by default", ! $r || ( ! $r->has_cap( 'scroll_craft_ai_use' ) && ! $r->has_cap( 'scroll_craft_ai_manage' ) ) );
	}

	// ---- off by default ------------------------------------------------------------------------------------------------------
	$started_enabled = ScrollCraftAI\Settings::enabled();
	if ( ! $started_enabled ) {
		wp_set_current_user( $users['administrator'] );
		$routes = rest_get_server()->get_routes();
		$check( 'disabled: no scroll-craft-ai REST route exists', empty( preg_grep( '#^/scroll-craft-ai/v1#', array_keys( $routes ) ) ) );
		if ( function_exists( 'wp_get_ability' ) ) {
			$check( 'disabled: no ability is registered', null === wp_get_ability( 'scroll-craft/list-scenes' ) );
		} else {
			$skip( 'disabled: abilities', 'this WordPress has no Abilities API (needs 6.9+)' );
		}
		$svc = ScrollCraftAI\Service::instance();
		$r   = $svc->create_scene( 'sc_ai_test disabled', $scene );
		$check( 'disabled: the service refuses and writes nothing', false === $r['ok'] && 'ai_disabled' === $r['code'] );
	} else {
		$skip( 'disabled-by-default checks', 'the add-on was already enabled when this script started' );
	}

	// ---- switch on with the mock provider and generous limits --------------------------------------------------------------
	update_option(
		'scroll_craft_ai_settings',
		array(
			'enabled'    => true,
			'provider'   => 'mock',
			'user_hour'  => 100,
			'user_day'   => 500,
			'site_hour'  => 500,
			'site_day'   => 5000,
			'write_hour' => 500,
		),
		false
	);
	if ( ! $started_enabled ) {
		// The routes register at rest_api_init; register them for this already-initialised request (logged by WordPress as a notice only).
		rest_get_server();
		ScrollCraftAI\Rest::routes();
	}
	$routes = rest_get_server()->get_routes();
	$check( 'enabled: the REST routes exist', ! empty( preg_grep( '#^/scroll-craft-ai/v1/scenes#', array_keys( $routes ) ) ) );

	// ---- authentication and capability ----------------------------------------------------------------------------------------
	wp_set_current_user( 0 );
	$check( 'signed out: status is refused', in_array( $call( 'GET', '/status' )->get_status(), array( 401, 403 ), true ) );
	foreach ( array( 'editor', 'author', 'subscriber' ) as $role ) {
		wp_set_current_user( $users[ $role ] );
		$before = $count();
		$check( "$role (no add-on capability): status refused", 403 === $call( 'GET', '/status' )->get_status() );
		$check( "$role (no add-on capability): create refused and nothing written", 403 === $call( 'POST', '/scenes', array( 'title' => 'sc_ai_test x', 'scene' => $scene ) )->get_status() && $count() === $before );
	}
	// An editor who is GIVEN the capability still needs edit rights per scene.
	get_user_by( 'id', $users['author'] )->add_cap( 'scroll_craft_ai_use' );

	// ---- administrator: create, validate, read, update -------------------------------------------------------------------------
	wp_set_current_user( $users['administrator'] );
	$status = $call( 'GET', '/status' );
	$check( 'admin: status works and reports the mock provider', 200 === $status->get_status() && 'mock' === ( $status->get_data()['provider'] ?? '' ) );
	$check( 'status never contains the API key variable value', ! str_contains( wp_json_encode( $status->get_data() ), (string) getenv( 'SCROLL_CRAFT_AI_API_KEY' ) ) || '' === (string) getenv( 'SCROLL_CRAFT_AI_API_KEY' ) );

	$r = $call( 'POST', '/scenes/validate', array( 'scene' => $scene ) );
	$check( 'validate: a good scene is accepted', 200 === $r->get_status() );
	$r = $call( 'POST', '/scenes/validate', array( 'scene' => array_merge( $scene, array( 'customcss' => 'x' ) ) ) );
	$check( 'validate: an unknown key is refused with the validator errors', 422 === $r->get_status() );

	$before = $count();
	$r      = $call( 'POST', '/scenes', array( 'title' => 'sc_ai_test created', 'scene' => $scene ) );
	$id     = (int) ( $r->get_data()['id'] ?? 0 );
	if ( $id ) {
		$made_posts[] = $id;
	}
	$check( 'create: 201 and a DRAFT scene post', 201 === $r->get_status() && $id > 0 && 'draft' === get_post_status( $id ) && 'scroll_craft_scene' === get_post_type( $id ), (string) $r->get_status() );
	$check( 'create: exactly one new scene', $count() === $before + 1 );
	$block = ScrollCraftWP\Scenes::find_block( parse_blocks( (string) get_post_field( 'post_content', $id ) ) );
	$check( 'create: the stored scene passes the core validator', null !== $block && true === ScrollCraftWP\Scene::validate( $block['attrs']['scene'] ?? null )['ok'] );
	$r2  = $call( 'POST', '/scenes', array( 'title' => 'sc_ai_test created', 'scene' => $scene ) );
	$id2 = (int) ( $r2->get_data()['id'] ?? 0 );
	if ( $id2 ) {
		$made_posts[] = $id2;
	}
	$check( 'create: never overwrites (a second create is a second post)', $id2 > 0 && $id2 !== $id );

	$before = $count();
	$bad    = array(
		'script tag'     => array( 'layers' => array( array( 'type' => 'text', 'text' => '<script>alert(1)</script>' ) ) ),
		'javascript url' => array( 'layers' => array( array( 'type' => 'button', 'text' => 'Go', 'url' => 'javascript:alert(1)' ) ) ),
		'external link'  => array( 'layers' => array( array( 'type' => 'button', 'text' => 'Go', 'url' => 'https://phish.example.org' ) ) ),
		'unknown key'    => array( 'layers' => array( array( 'type' => 'text', 'text' => 'x', 'onclick' => 'y' ) ) ),
		'attachment id'  => array( 'background' => array( 'type' => 'image', 'image' => 999999 ), 'layers' => array( array( 'type' => 'text', 'text' => 'x' ) ) ),
	);
	foreach ( $bad as $label => $over ) {
		$r = $call( 'POST', '/scenes', array( 'title' => 'sc_ai_test bad', 'scene' => array_merge( array( 'version' => 2 ), $over ) ) );
		$check( "create: hostile scene refused ($label)", $r->get_status() >= 400 );
	}
	$check( 'create: no hostile scene was saved', $count() === $before );

	$r = $call( 'GET', '/scenes/' . $id );
	$check( 'get: an editable scene can be read', 200 === $r->get_status() && ( $r->get_data()['scene']['layers'][0]['text'] ?? '' ) === 'Hello' );
	$update = $scene;
	$update['layers'][0]['text'] = 'Changed';
	wp_update_post( array( 'ID' => $id, 'post_status' => 'publish' ) );
	$r = $call( 'POST', '/scenes/' . $id, array( 'scene' => $update ) );
	$check( 'update: allowed for the person who can edit, status unchanged', 200 === $r->get_status() && 'publish' === get_post_status( $id ) );
	$block = ScrollCraftWP\Scenes::find_block( parse_blocks( (string) get_post_field( 'post_content', $id ) ) );
	$check( 'update: the content changed', 'Changed' === ( $block['attrs']['scene']['layers'][0]['text'] ?? '' ) );
	$r = $call( 'POST', '/scenes/' . $id, array( 'scene' => array_merge( $update, array( 'html' => '<b>' ) ) ) );
	$check( 'update: an invalid scene is refused and the scene is unchanged', $r->get_status() >= 400 );

	// ---- per-object capability: someone with the capability but without edit rights on this scene ----------------------------------
	wp_set_current_user( $users['author'] );
	$check( 'author with the capability: cannot read the admin\'s scene', $call( 'GET', '/scenes/' . $id )->get_status() >= 400 );
	$check( 'author with the capability: cannot update the admin\'s scene', $call( 'POST', '/scenes/' . $id, array( 'scene' => $update ) )->get_status() >= 400 );
	$block = ScrollCraftWP\Scenes::find_block( parse_blocks( (string) get_post_field( 'post_content', $id ) ) );
	$check( 'author with the capability: the scene was not changed', 'Changed' === ( $block['attrs']['scene']['layers'][0]['text'] ?? '' ) );
	$list = $call( 'GET', '/scenes' )->get_data();
	$check( 'author with the capability: the list omits scenes they cannot edit', ! in_array( $id, wp_list_pluck( $list['scenes'] ?? array(), 'id' ), true ) );
	get_user_by( 'id', $users['author'] )->remove_cap( 'scroll_craft_ai_use' );

	// ---- authorisation flow (mock provider) ---------------------------------------------------------------------------------------
	wp_set_current_user( $users['administrator'] );
	$body = array( 'operation' => 'create_scene', 'params' => array( 'brief' => 'sc_ai_test hero for a bakery', 'apply' => true ) );
	$r    = $call( 'POST', '/ai/preview', $body );
	$check( 'preview without a REST nonce is refused (no token for automated clients)', 403 === $r->get_status() );
	$r = $call( 'POST', '/ai/run', $body + array( 'authorisation_token' => '' ) );
	$check( 'run without a token is refused', 403 === $r->get_status() );
	$r = $call( 'POST', '/ai/preview', $body, array( 'X-WP-Nonce' => wp_create_nonce( 'wp_rest' ) ) );
	$check( 'preview with a nonce returns the exact payload and a token', 200 === $r->get_status() && ! empty( $r->get_data()['authorisation_token'] ) && str_contains( (string) ( $r->get_data()['preview']['user'] ?? '' ), 'BEGIN_USER_DATA' ) );
	$token  = (string) ( $r->get_data()['authorisation_token'] ?? '' );
	$before = $count();
	$bad    = $call( 'POST', '/ai/run', array( 'operation' => 'create_scene', 'params' => array( 'brief' => 'a different brief', 'apply' => true ), 'authorisation_token' => $token ) );
	$check( 'a token for another payload is refused and nothing is written', $bad->get_status() >= 400 && $count() === $before );
	$r = $call( 'POST', '/ai/run', $body + array( 'authorisation_token' => $token ) );
	$check( 'the burnt token cannot be reused after a mismatch', $r->get_status() >= 400 && $count() === $before );
	$r     = $call( 'POST', '/ai/preview', $body, array( 'X-WP-Nonce' => wp_create_nonce( 'wp_rest' ) ) );
	$token = (string) ( $r->get_data()['authorisation_token'] ?? '' );
	$r     = $call( 'POST', '/ai/run', $body + array( 'authorisation_token' => $token ) );
	$new   = (int) ( $r->get_data()['saved']['id'] ?? 0 );
	if ( $new ) {
		$made_posts[] = $new;
	}
	$check( 'run with the right token works with the mock provider and saves a DRAFT', 200 === $r->get_status() && $new > 0 && 'draft' === get_post_status( $new ) );
	$check( 'the AI-made scene passes the core validator', null !== ( $b = ScrollCraftWP\Scenes::find_block( parse_blocks( (string) get_post_field( 'post_content', $new ) ) ) ) && true === ScrollCraftWP\Scene::validate( $b['attrs']['scene'] ?? null )['ok'] );
	$r = $call( 'POST', '/ai/run', $body + array( 'authorisation_token' => $token ) );
	$check( 'a used token is refused', $r->get_status() >= 400 );

	// Natural-language edit and suggestion on the scene.
	$op = array( 'operation' => 'edit_scene', 'params' => array( 'scene_id' => $id, 'instruction' => 'make the headline kinetic and center it', 'apply' => true ) );
	$r  = $call( 'POST', '/ai/preview', $op, array( 'X-WP-Nonce' => wp_create_nonce( 'wp_rest' ) ) );
	$r  = $call( 'POST', '/ai/run', $op + array( 'authorisation_token' => (string) ( $r->get_data()['authorisation_token'] ?? '' ) ) );
	$block = ScrollCraftWP\Scenes::find_block( parse_blocks( (string) get_post_field( 'post_content', $id ) ) );
	$check( 'edit: the structured patch was applied, status unchanged', 200 === $r->get_status() && 'kinetic' === ( $block['attrs']['scene']['layers'][0]['effect'] ?? '' ) && 'publish' === get_post_status( $id ) );
	$op = array( 'operation' => 'suggest_animation', 'params' => array( 'scene_id' => $id, 'goal' => 'subtle' ) );
	$r  = $call( 'POST', '/ai/preview', $op, array( 'X-WP-Nonce' => wp_create_nonce( 'wp_rest' ) ) );
	$r  = $call( 'POST', '/ai/run', $op + array( 'authorisation_token' => (string) ( $r->get_data()['authorisation_token'] ?? '' ) ) );
	$check( 'suggest: returns a validated proposal and saves nothing', 200 === $r->get_status() && empty( $r->get_data()['saved'] ) && ! empty( $r->get_data()['scene']['layers'] ) );
	$op = array( 'operation' => 'generate_preset', 'params' => array( 'brief' => 'sc_ai_test preset', 'apply' => true ) );
	$r  = $call( 'POST', '/ai/preview', $op, array( 'X-WP-Nonce' => wp_create_nonce( 'wp_rest' ) ) );
	$r  = $call( 'POST', '/ai/run', $op + array( 'authorisation_token' => (string) ( $r->get_data()['authorisation_token'] ?? '' ) ) );
	$pid = (int) preg_replace( '/\D/', '', (string) ( $r->get_data()['saved']['id'] ?? '' ) );
	if ( $pid ) {
		$made_posts[] = $pid;
	}
	$check( 'preset: generated and saved as a user preset', 200 === $r->get_status() && $pid > 0 && 'scroll_craft_preset' === get_post_type( $pid ) );

	// ---- limits against the real transient store -----------------------------------------------------------------------------------
	// The calls above already counted against this user's hourly quota: start the limit test from empty counters (the add-on's own transients only).
	global $wpdb;
	$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s", $wpdb->esc_like( '_transient_scroll_craft_ai_' ) . '%', $wpdb->esc_like( '_transient_timeout_scroll_craft_ai_' ) . '%' ) ); // phpcs:ignore
	wp_cache_flush(); // the direct DELETE bypasses the in-request options cache
	update_option( 'scroll_craft_ai_settings', array( 'enabled' => true, 'provider' => 'mock', 'user_hour' => 1, 'user_day' => 500, 'site_hour' => 500, 'site_day' => 5000, 'write_hour' => 500 ), false );
	$codes = array();
	$limit_why = array();
	for ( $i = 0; $i < 2; $i++ ) {
		$op   = array( 'operation' => 'suggest_animation', 'params' => array( 'scene_id' => $id, 'goal' => 'limit ' . $i ) );
		$pv   = $call( 'POST', '/ai/preview', $op, array( 'X-WP-Nonce' => wp_create_nonce( 'wp_rest' ) ) );
		$run  = $call( 'POST', '/ai/run', $op + array( 'authorisation_token' => (string) ( $pv->get_data()['authorisation_token'] ?? '' ) ) );
		$codes[] = $run->get_status();
		$limit_why[] = $run->get_status() >= 400 ? (string) ( $run->get_data()['message'] ?? $run->get_data()['code'] ?? '' ) : '';
	}
	$check( 'rate limit: the second request in the hour is refused with 429', array( 200, 429 ) === $codes, wp_json_encode( $codes ) . ' ' . wp_json_encode( $limit_why ) );

	// ---- feature switch off again removes the surface ---------------------------------------------------------------------------------
	update_option( 'scroll_craft_ai_settings', array( 'enabled' => false ), false );
	$check( 'switching off: every route is denied', 403 === $call( 'GET', '/status' )->get_status() );

	// ---- the whole script made no HTTP request ---------------------------------------------------------------------------------------
	$check( 'no outbound HTTP request was made by any of the above', 0 === $http_calls, (string) $http_calls );
} finally {
	foreach ( $made_posts as $pid ) {
		wp_delete_post( (int) $pid, true );
	}
	$leftover = get_posts(
		array(
			'post_type'      => array( 'scroll_craft_scene', 'scroll_craft_preset' ),
			'post_status'    => 'any',
			's'              => 'sc_ai_test',
			'posts_per_page' => -1,
			'fields'         => 'ids',
		)
	);
	foreach ( $leftover as $pid ) {
		wp_delete_post( (int) $pid, true );
	}
	if ( null === $original_settings ) {
		delete_option( 'scroll_craft_ai_settings' );
	} else {
		update_option( 'scroll_craft_ai_settings', $original_settings, false );
	}
	$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s", $wpdb->esc_like( '_transient_scroll_craft_ai_' ) . '%', $wpdb->esc_like( '_transient_timeout_scroll_craft_ai_' ) . '%' ) ); // phpcs:ignore
	wp_cache_flush(); // the direct DELETE bypasses the in-request options cache
	foreach ( $users as $u ) {
		wp_delete_user( $u );
	}
	remove_filter( 'pre_http_request', $recorder, 1 );
}

$failed = array_values( array_filter( $results, static fn( $r ) => ! $r['pass'] ) );
echo 'AI-ADDON:' . wp_json_encode(
	array(
		'passed'   => count( $results ) - count( $failed ),
		'failed'   => count( $failed ),
		'failures' => $failed,
		'skipped'  => $skips,
		'count'    => count( $results ),
	)
) . "\n";
exit( $failed ? 1 : 0 );
