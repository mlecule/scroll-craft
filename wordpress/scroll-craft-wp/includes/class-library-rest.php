<?php
/**
 * REST API for presets, import/export and conversion between interfaces.
 *
 * Namespace scroll-craft/v1. Every route requires edit_posts; routes that touch one
 * saved item also check that item's own capability. WordPress cookie authentication
 * requires the X-WP-Nonce header (wp_rest) for logged-in requests, which is the
 * nonce check for these routes; without it a request is treated as anonymous and
 * refused.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Route registration and handlers.
 */
final class Library_REST {

	public const NS = 'scroll-craft/v1';

	/**
	 * Hook the routes.
	 */
	public static function init(): void {
		add_action( 'rest_api_init', array( self::class, 'routes' ) );
	}

	/**
	 * Permission check for every route.
	 *
	 * @return true|\WP_Error
	 */
	public static function can_edit() {
		if ( current_user_can( 'edit_posts' ) ) {
			return true;
		}
		return new \WP_Error( 'rest_forbidden', __( 'Sorry, you are not allowed to do that.', 'scroll-craft-wp' ), array( 'status' => rest_authorization_required_code() ) );
	}

	/**
	 * Register routes.
	 */
	public static function routes(): void {
		$id_arg = array(
			'id' => array(
				'type'              => 'string',
				'required'          => true,
				'validate_callback' => static fn( $v ) => is_string( $v ) && 1 === preg_match( '/^[a-z0-9\-]{1,60}$/D', $v ),
			),
		);
		$map    = array(
			array(
				'/presets',
				array(
					array(
						'methods'             => 'GET',
						'callback'            => array( self::class, 'list_presets' ),
						'permission_callback' => array( self::class, 'can_edit' ),
					),
					array(
						'methods'             => 'POST',
						'callback'            => array( self::class, 'create_preset' ),
						'permission_callback' => array( self::class, 'can_edit' ),
					),
				),
			),
			array(
				'/presets/(?P<id>[a-z0-9\-]+)',
				array(
					array(
						'methods'             => 'POST',
						'callback'            => array( self::class, 'update_preset' ),
						'permission_callback' => array( self::class, 'can_edit' ),
						'args'                => $id_arg,
					),
					array(
						'methods'             => 'DELETE',
						'callback'            => array( self::class, 'delete_preset' ),
						'permission_callback' => array( self::class, 'can_edit' ),
						'args'                => $id_arg,
					),
				),
			),
			array(
				'/presets/(?P<id>[a-z0-9\-]+)/duplicate',
				array(
					array(
						'methods'             => 'POST',
						'callback'            => array( self::class, 'duplicate_preset' ),
						'permission_callback' => array( self::class, 'can_edit' ),
						'args'                => $id_arg,
					),
				),
			),
			array( '/scenes/validate', array( self::post( 'validate' ) ) ),
			array( '/scenes/preview', array( self::post( 'preview' ) ) ),
			array(
				'/scenes',
				array(
					array(
						'methods'             => 'GET',
						'callback'            => array( self::class, 'list_scenes' ),
						'permission_callback' => array( self::class, 'can_edit' ),
					),
				),
			),
			array( '/scenes/save', array( self::post( 'save_scene' ) ) ),
			array( '/scenes/get', array( self::post( 'get_scene' ) ) ),
			array( '/scenes/import', array( self::post( 'import' ) ) ),
			array( '/scenes/export', array( self::post( 'export' ) ) ),
			array( '/scenes/export-html', array( self::post( 'export_html' ) ) ),
			array( '/elementor/settings', array( self::post( 'elementor_settings' ) ) ),
			array( '/elementor/scene', array( self::post( 'elementor_scene' ) ) ),
		);
		foreach ( $map as $route ) {
			register_rest_route( self::NS, $route[0], $route[1] );
		}
	}

	/**
	 * A POST route definition.
	 *
	 * @param string $method Handler method name.
	 * @return array<string,mixed>
	 */
	private static function post( string $method ): array {
		return array(
			'methods'             => 'POST',
			'callback'            => array( self::class, $method ),
			'permission_callback' => array( self::class, 'can_edit' ),
		);
	}

	/**
	 * Error response from a result's error list.
	 *
	 * @param array<int,array{path:string,code:string,message:string}> $errors Errors.
	 * @param int                                                      $status HTTP status.
	 */
	private static function errors( array $errors, int $status = 400 ): \WP_REST_Response {
		return new \WP_REST_Response(
			array(
				'ok'     => false,
				'errors' => $errors,
			),
			$status
		);
	}

	/**
	 * A decoded JSON object from the request body, or an empty array.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 * @return array<string,mixed>
	 */
	private static function body( \WP_REST_Request $request ): array {
		// A missing or non-JSON body gives null at runtime; the cast keeps that an empty array.
		return (array) $request->get_json_params();
	}

	/**
	 * GET /presets.
	 */
	public static function list_presets(): \WP_REST_Response {
		return new \WP_REST_Response(
			array(
				'builtin' => array_map( array( Presets::class, 'summary' ), Presets::builtin() ),
				'user'    => Presets::user_presets(),
			)
		);
	}

	/**
	 * POST /presets: save the given scene as a new user preset.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function create_preset( \WP_REST_Request $request ): \WP_REST_Response {
		$b   = self::body( $request );
		$res = Presets::create( (string) ( $b['name'] ?? '' ), (string) ( $b['description'] ?? '' ), is_array( $b['scene'] ?? null ) ? $b['scene'] : array() );
		return $res['ok'] ? new \WP_REST_Response( $res, 201 ) : self::errors( $res['errors'] );
	}

	/**
	 * POST /presets/{id}: rename or replace a user preset.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function update_preset( \WP_REST_Request $request ): \WP_REST_Response {
		$pid = Presets::user_post_id( (string) $request['id'] );
		if ( ! $pid || ! current_user_can( 'edit_post', $pid ) ) {
			return self::errors(
				array(
					array(
						'path'    => '',
						'code'    => 'forbidden',
						'message' => __( 'You cannot change that preset. Built-in presets are read-only: duplicate one to make your own.', 'scroll-craft-wp' ),
					),
				),
				403
			);
		}
		$b   = self::body( $request );
		$res = Presets::update(
			$pid,
			isset( $b['name'] ) ? (string) $b['name'] : null,
			isset( $b['description'] ) ? (string) $b['description'] : null,
			isset( $b['scene'] ) && is_array( $b['scene'] ) ? $b['scene'] : null
		);
		return $res['ok'] ? new \WP_REST_Response( $res ) : self::errors( $res['errors'] );
	}

	/**
	 * DELETE /presets/{id}.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function delete_preset( \WP_REST_Request $request ): \WP_REST_Response {
		$pid = Presets::user_post_id( (string) $request['id'] );
		if ( ! $pid || ! current_user_can( 'delete_post', $pid ) || Presets::POST_TYPE !== get_post_type( $pid ) ) {
			return self::errors(
				array(
					array(
						'path'    => '',
						'code'    => 'forbidden',
						'message' => __( 'You cannot delete that preset. Built-in presets cannot be deleted.', 'scroll-craft-wp' ),
					),
				),
				403
			);
		}
		wp_delete_post( $pid, true );
		return new \WP_REST_Response( array( 'ok' => true ) );
	}

	/**
	 * POST /presets/{id}/duplicate.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function duplicate_preset( \WP_REST_Request $request ): \WP_REST_Response {
		$res = Presets::duplicate( (string) $request['id'] );
		return $res['ok'] ? new \WP_REST_Response( $res, 201 ) : self::errors( $res['errors'], 404 );
	}

	/**
	 * POST /scenes/validate {scene}.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function validate( \WP_REST_Request $request ): \WP_REST_Response {
		$b = self::body( $request );
		$r = Scene::validate( $b['scene'] ?? null );
		return new \WP_REST_Response(
			array(
				'ok'     => $r['ok'],
				'errors' => $r['errors'],
				'scene'  => $r['ok'] && null !== $r['scene'] ? Scene::to_input( $r['scene'] ) : null,
			)
		);
	}

	/**
	 * POST /scenes/preview {scene}: the exact markup the front end would print for this scene, for the editor's live
	 * preview. The scene is validated like any other, so a scene that cannot be shown returns its errors instead.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function preview( \WP_REST_Request $request ): \WP_REST_Response {
		$b     = self::body( $request );
		$input = $b['scene'] ?? null;
		// The template gallery asks for a template by id: preview it with its sample pictures (nothing is imported).
		if ( isset( $b['template'] ) && is_string( $b['template'] ) ) {
			$tpl = Templates::find( sanitize_key( $b['template'] ) );
			if ( null !== $tpl ) {
				$input = Demo_Assets::for_preview( (string) $tpl['id'], (array) $tpl['scene'] );
			}
		}
		$r = Scene::validate( $input );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			return new \WP_REST_Response(
				array(
					'ok'     => false,
					'errors' => $r['errors'],
					'html'   => '',
				)
			);
		}
		$visible = Renderer::visible_layers( $r['scene'] );
		return new \WP_REST_Response(
			array(
				'ok'      => true,
				'errors'  => array(),
				'visible' => $visible,
				'html'    => $visible > 0 ? Renderer::render( $r['scene'], new Demo_Media( new Media() ) ) : '',
			)
		);
	}

	/**
	 * GET /scenes: the saved scenes the person can edit (id, title, status), newest first.
	 */
	public static function list_scenes(): \WP_REST_Response {
		$posts = get_posts(
			array(
				'post_type'   => Scenes::POST_TYPE,
				'post_status' => array( 'publish', 'draft', 'private' ),
				'numberposts' => 100,
				'orderby'     => 'date',
				'order'       => 'DESC',
			)
		);
		$out   = array();
		foreach ( $posts as $post ) {
			if ( current_user_can( 'edit_post', $post->ID ) ) {
				$out[] = array(
					'id'     => $post->ID,
					'title'  => '' !== $post->post_title ? $post->post_title : '#' . $post->ID,
					'status' => $post->post_status,
				);
			}
		}
		return new \WP_REST_Response( array( 'scenes' => $out ) );
	}

	/**
	 * POST /scenes/get {scene_id}: the scene stored in a saved scene, in compact form (this site's media IDs included).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function get_scene( \WP_REST_Request $request ): \WP_REST_Response {
		$b = self::body( $request );
		$r = self::scene_of( array( 'scene_id' => is_int( $b['scene_id'] ?? null ) ? $b['scene_id'] : 0 ) );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			return self::errors( $r['errors'], 404 );
		}
		return new \WP_REST_Response(
			array(
				'ok'    => true,
				'scene' => Scene::to_input( $r['scene'] ),
				'name'  => $r['name'],
			)
		);
	}

	/**
	 * POST /scenes/save {title, scene}: keep a scene so the shortcode and other editors can reuse it.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function save_scene( \WP_REST_Request $request ): \WP_REST_Response {
		$b = self::body( $request );
		$r = Scene::validate( $b['scene'] ?? null );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			return self::errors( $r['errors'] );
		}
		$title = mb_substr( wp_strip_all_tags( (string) ( $b['title'] ?? '' ) ), 0, Scene_Exchange::NAME_MAX, 'UTF-8' );
		$id    = Library::create_scene_post( $title, Scene::to_input( $r['scene'] ) );
		if ( false === $id ) {
			return self::errors(
				array(
					array(
						'path'    => '',
						'code'    => 'save_failed',
						'message' => __( 'The scene could not be saved.', 'scroll-craft-wp' ),
					),
				),
				500
			);
		}
		return new \WP_REST_Response(
			array(
				'ok'        => true,
				'id'        => $id,
				'shortcode' => '[scroll_craft id="' . $id . '"]',
				'edit_url'  => get_edit_post_link( $id, 'raw' ),
			),
			201
		);
	}

	/**
	 * POST /scenes/import {json, media_map?, title?}.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function import( \WP_REST_Request $request ): \WP_REST_Response {
		$b   = self::body( $request );
		$map = array();
		if ( isset( $b['media_map'] ) && is_array( $b['media_map'] ) ) {
			// Bounded before it is walked: a valid import never maps more pictures than there are roles.
			if ( count( $b['media_map'] ) > count( Scene_Exchange::ROLES ) + Scene::MAX_LAYERS ) {
				return self::errors(
					array(
						array(
							'path'    => 'media_map',
							'code'    => 'too_many',
							'message' => 'Too many media entries.',
						),
					)
				);
			}
			foreach ( $b['media_map'] as $role => $id ) {
				if ( is_string( $role ) && null !== Scene_Exchange::role_kind( $role ) && is_int( $id ) ) {
					$map[ $role ] = $id;
				}
			}
		}
		$res = Library::import( is_string( $b['json'] ?? null ) ? $b['json'] : '', $map, is_string( $b['title'] ?? null ) ? $b['title'] : '' );
		if ( ! $res['ok'] ) {
			return self::errors( $res['errors'] );
		}
		return new \WP_REST_Response(
			array(
				'ok'        => true,
				'id'        => $res['id'] ?? 0,
				'missing'   => $res['missing'] ?? array(),
				'fonts'     => $res['fonts'] ?? array(),
				'shortcode' => '[scroll_craft id="' . ( $res['id'] ?? 0 ) . '"]',
				'edit_url'  => get_edit_post_link( (int) ( $res['id'] ?? 0 ), 'raw' ),
			),
			201
		);
	}

	/**
	 * The validated scene of a request that carries either `scene` or `scene_id`.
	 *
	 * @param array<string,mixed> $b Body.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,scene:?array<string,mixed>,name:string}
	 */
	private static function scene_of( array $b ): array {
		if ( isset( $b['scene_id'] ) && is_int( $b['scene_id'] ) ) {
			$r = Library::scene_from_post( $b['scene_id'] );
			return array(
				'ok'     => $r['ok'],
				'errors' => $r['errors'],
				'scene'  => $r['scene'],
				'name'   => $r['title'],
			);
		}
		$r = Scene::validate( $b['scene'] ?? null );
		return array(
			'ok'     => $r['ok'],
			'errors' => $r['errors'],
			'scene'  => $r['scene'],
			'name'   => is_string( $b['name'] ?? null ) ? $b['name'] : '',
		);
	}

	/**
	 * POST /scenes/export {scene|scene_id, name?, description?}.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function export( \WP_REST_Request $request ): \WP_REST_Response {
		$b = self::body( $request );
		$r = self::scene_of( $b );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			return self::errors( $r['errors'] );
		}
		$name     = '' !== $r['name'] ? $r['name'] : ( '' !== $r['scene']['title'] ? $r['scene']['title'] : 'Scroll Craft scene' );
		$envelope = Library::export_envelope( $r['scene'], $name, is_string( $b['description'] ?? null ) ? $b['description'] : '' );
		return new \WP_REST_Response(
			array(
				'ok'       => true,
				'filename' => Library::download_name( $name, 'json' ),
				'json'     => Scene_Exchange::to_json( $envelope ),
				'media'    => $envelope['media'],
			)
		);
	}

	/**
	 * POST /scenes/export-html {scene|scene_id, name?}.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function export_html( \WP_REST_Request $request ): \WP_REST_Response {
		$b = self::body( $request );
		$r = self::scene_of( $b );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			return self::errors( $r['errors'] );
		}
		$name = '' !== $r['name'] ? $r['name'] : ( '' !== $r['scene']['title'] ? $r['scene']['title'] : 'Scroll Craft scene' );
		$out  = Library::html_export( $r['scene'], $name );
		return new \WP_REST_Response(
			array(
				'ok'       => true,
				'filename' => Library::download_name( $name, 'html' ),
				'html'     => $out['html'],
				'media'    => $out['media'],
				'notes'    => $out['notes'],
			)
		);
	}

	/**
	 * POST /elementor/settings {scene|scene_id|preset_id}: Elementor widget settings for a scene.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function elementor_settings( \WP_REST_Request $request ): \WP_REST_Response {
		$b = self::body( $request );
		if ( isset( $b['preset_id'] ) && is_string( $b['preset_id'] ) ) {
			$p = Presets::find( $b['preset_id'] );
			if ( null === $p ) {
				return self::errors(
					array(
						array(
							'path'    => '',
							'code'    => 'not_found',
							'message' => __( 'That preset no longer exists.', 'scroll-craft-wp' ),
						),
					),
					404
				);
			}
			$b = array( 'scene' => $p['scene'] );
		}
		$r = self::scene_of( $b );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			return self::errors( $r['errors'] );
		}
		if ( 'free' === ( $r['scene']['layout'] ?? 'stage' ) ) {
			// The widget's controls cannot hold free placement; refusing is better than quietly flattening someone's layout.
			return self::errors(
				array(
					array(
						'path'    => 'layout',
						'code'    => 'not_supported',
						'message' => __( 'This scene uses free placement, which the Elementor controls cannot hold without losing it. Put it on the page with the Scroll Craft block, or add an Elementor Shortcode widget with the scene shortcode (Studio: Use this scene).', 'scroll-craft-wp' ),
					),
				),
				422
			);
		}
		return new \WP_REST_Response(
			array(
				'ok'       => true,
				'settings' => Elementor_Scene::to_settings( $r['scene'] ),
			)
		);
	}

	/**
	 * POST /elementor/scene {settings}: the scene a widget's settings produce (to save or export it).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function elementor_scene( \WP_REST_Request $request ): \WP_REST_Response {
		$b = self::body( $request );
		if ( ! is_array( $b['settings'] ?? null ) ) {
			return self::errors(
				array(
					array(
						'path'    => 'settings',
						'code'    => 'required',
						'message' => 'settings is required.',
					),
				)
			);
		}
		$built = Elementor_Scene::from_settings( $b['settings'] );
		$r     = Scene::validate( $built['scene'] );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			return self::errors( $r['errors'] );
		}
		return new \WP_REST_Response(
			array(
				'ok'    => true,
				'scene' => Scene::to_input( $r['scene'] ),
				'notes' => $built['notes'],
			)
		);
	}
}
