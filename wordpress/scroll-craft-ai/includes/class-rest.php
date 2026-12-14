<?php
/**
 * REST namespace scroll-craft-ai/v1 (the same operations as the abilities, for MCP bridges and the admin screen).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Routes exist only while the add-on is switched on. Authentication is WordPress's own: a logged-in cookie session with the
 * X-WP-Nonce header, or an application password. Every route needs the scroll_craft_ai_use capability, and routes that
 * name a scene also need edit_post on that scene. The preview route additionally requires a valid REST nonce, which an
 * application-password client does not have: a person must authorise provider requests from a browser session.
 */
final class Rest {

	public const NAMESPACE = 'scroll-craft-ai/v1';

	/**
	 * Hook up.
	 */
	public static function init(): void {
		add_action( 'rest_api_init', array( self::class, 'routes' ) );
	}

	/**
	 * HTTP status for a service failure code.
	 *
	 * @param string $code Code.
	 */
	public static function status_for( string $code ): int {
		$map = array(
			'ai_disabled'            => 403,
			'forbidden'              => 403,
			'not_found'              => 404,
			'authorisation_required' => 403,
			'authorisation_invalid'  => 403,
			'authorisation_mismatch' => 403,
			'rate_limited'           => 429,
			'budget_exhausted'       => 429,
			'invalid_input'          => 400,
			'unknown_operation'      => 400,
			'input_too_large'        => 413,
			'invalid_scene'          => 422,
			'invalid_output'         => 422,
			'unsafe_output'          => 422,
			'media_not_allowed'      => 422,
			'link_not_allowed'       => 422,
			'no_credentials'         => 503,
			'budget_unconfigured'    => 503,
			'provider_missing'       => 503,
			'provider_error'         => 502,
			'core_missing'           => 503,
			'core_too_old'           => 503,
			'core_incomplete'        => 503,
		);
		return $map[ $code ] ?? 400;
	}

	/**
	 * Turn a service result into a REST response.
	 *
	 * @param array<string,mixed> $r       Result.
	 * @param int                 $success Status on success.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function respond( array $r, int $success = 200 ) {
		if ( ! empty( $r['ok'] ) ) {
			return new \WP_REST_Response( $r, $success );
		}
		$code = (string) ( $r['code'] ?? 'error' );
		return new \WP_Error(
			'scroll_craft_ai_' . $code,
			(string) ( $r['message'] ?? 'Error.' ),
			array(
				'status' => self::status_for( $code ),
				'code'   => $code,
				'errors' => $r['errors'] ?? array(),
			)
		);
	}

	/**
	 * Permission callback.
	 *
	 * @param \WP_REST_Request<array<string,mixed>> $request  Request.
	 * @param string                                $scene_in Where the scene ID is: "" (none), "id" (URL) or "scene_id" (body).
	 * @return true|\WP_Error
	 */
	public static function permission( $request, string $scene_in = '' ) {
		$deny = static fn( int $status, string $code ): \WP_Error => new \WP_Error( 'scroll_craft_ai_' . $code, __( 'Sorry, you are not allowed to do that.', 'scroll-craft-ai' ), array( 'status' => $status ) );
		if ( ! Settings::enabled() ) {
			return $deny( 403, 'ai_disabled' );
		}
		if ( get_current_user_id() < 1 ) {
			return $deny( 401, 'unauthenticated' );
		}
		if ( ! current_user_can( Capabilities::USE ) ) {
			return $deny( 403, 'forbidden' );
		}
		if ( '' !== $scene_in ) {
			$id = $request->get_param( $scene_in );
			if ( ! is_numeric( $id ) || (int) $id < 1 || ! current_user_can( 'edit_post', (int) $id ) ) {
				return $deny( 403, 'forbidden' );
			}
		}
		return true;
	}

	/**
	 * Register the routes.
	 */
	public static function routes(): void {
		$svc    = static fn() => Service::instance();
		$perm   = static fn( string $in = '' ) => static fn( $request ) => self::permission( $request, $in );
		$id_arg = array(
			'id' => array(
				'type'              => 'integer',
				'minimum'           => 1,
				'sanitize_callback' => 'absint',
			),
		);
		$routes = array(
			array( '/status', 'GET', static fn() => self::respond( $svc()->gate() ?? ( array( 'ok' => true ) + $svc()->status() ) ), '' ),
			array( '/scenes', 'GET', static fn( $r ) => self::respond( $svc()->list_scenes( (array) $r->get_params() ) ), '' ),
			array( '/scenes', 'POST', static fn( $r ) => self::respond( $svc()->create_scene( (string) $r->get_param( 'title' ), $r->get_param( 'scene' ) ), 201 ), '' ),
			array( '/scenes/validate', 'POST', static fn( $r ) => self::respond( $svc()->validate_scene( $r->get_param( 'scene' ), (int) $r->get_param( 'id' ) ) ), '' ),
			array( '/scenes/(?P<id>\d+)', 'GET', static fn( $r ) => self::respond( $svc()->get_scene( (int) $r['id'] ) ), 'id' ),
			array( '/scenes/(?P<id>\d+)', 'POST, PUT, PATCH', static fn( $r ) => self::respond( $svc()->update_scene( (int) $r['id'], $r->get_param( 'scene' ) ) ), 'id' ),
			array( '/presets', 'GET', static fn() => self::respond( $svc()->list_presets() ), '' ),
			array( '/presets', 'POST', static fn( $r ) => self::respond( $svc()->save_preset( (string) $r->get_param( 'name' ), (string) $r->get_param( 'description' ), $r->get_param( 'scene' ) ), 201 ), '' ),
			array( '/ai/preview', 'POST', array( self::class, 'ai_preview' ), '' ),
			array( '/ai/run', 'POST', array( self::class, 'ai_run' ), '' ),
		);
		foreach ( $routes as $route ) {
			register_rest_route(
				self::NAMESPACE,
				$route[0],
				array(
					'methods'             => $route[1],
					'callback'            => $route[2],
					'permission_callback' => $perm( $route[3] ),
					'args'                => '' === $route[3] ? array() : $id_arg,
				)
			);
		}
	}

	/**
	 * Preview step: needs a browser session (a valid REST nonce), so an automated client cannot authorise itself.
	 *
	 * @param \WP_REST_Request<array<string,mixed>> $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function ai_preview( $request ) {
		$nonce = (string) $request->get_header( 'X-WP-Nonce' );
		if ( '' === $nonce || ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			return new \WP_Error( 'scroll_craft_ai_nonce_required', __( 'Provider requests must be authorised by a person in a signed-in browser session (Settings, Scroll Craft AI).', 'scroll-craft-ai' ), array( 'status' => 403 ) );
		}
		$params = (array) $request->get_json_params();
		return self::respond( Service::instance()->ai_preview( (string) ( $params['operation'] ?? '' ), (array) ( $params['params'] ?? array() ) ) );
	}

	/**
	 * Send step: needs the token from the preview.
	 *
	 * @param \WP_REST_Request<array<string,mixed>> $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function ai_run( $request ) {
		$params = (array) $request->get_json_params();
		$token  = is_string( $params['authorisation_token'] ?? null ) ? $params['authorisation_token'] : '';
		return self::respond( Service::instance()->ai_run( (string) ( $params['operation'] ?? '' ), (array) ( $params['params'] ?? array() ), $token ) );
	}
}
