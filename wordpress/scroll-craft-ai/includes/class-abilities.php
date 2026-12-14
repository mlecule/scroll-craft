<?php
/**
 * WordPress Abilities API integration (WordPress 6.9 and later; skipped silently on older versions).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the scene operations as abilities, so an MCP client reaching WordPress through the MCP Adapter can use them
 * (`meta.mcp.public` is set). They are only registered while the add-on is switched on, and every call runs through
 * Service: the same capability checks, the same content guard, the same core validator as a person using the REST API.
 */
final class Abilities {

	public const CATEGORY = 'scroll-craft';

	/**
	 * Hook registration. Does nothing when the Abilities API is not available.
	 */
	public static function init(): void {
		if ( ! function_exists( 'wp_register_ability' ) ) {
			return;
		}
		if ( function_exists( 'wp_register_ability_category' ) ) {
			add_action( 'wp_abilities_api_categories_init', array( self::class, 'register_category' ) );
		}
		add_action( 'wp_abilities_api_init', array( self::class, 'register' ) );
	}

	/**
	 * Register the category.
	 */
	public static function register_category(): void {
		if ( ! function_exists( 'wp_register_ability_category' ) ) {
			return;
		}
		wp_register_ability_category(
			self::CATEGORY,
			array(
				'label'       => __( 'Scroll Craft', 'scroll-craft-ai' ),
				'description' => __( 'Create, check and edit Scroll Craft scroll-animation scenes and presets.', 'scroll-craft-ai' ),
			)
		);
	}

	/**
	 * Object schema helper.
	 *
	 * @param array<string,mixed> $properties Properties.
	 * @param array<int,string>   $required   Required keys.
	 * @return array<string,mixed>
	 */
	private static function obj( array $properties, array $required = array() ): array {
		$s = array(
			'type'                 => 'object',
			'properties'           => $properties,
			'additionalProperties' => false,
		);
		if ( $required ) {
			$s['required'] = $required;
		}
		return $s;
	}

	/**
	 * Definitions: name => [label, description, input schema, output schema, readonly, callback, permission kind].
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function definitions(): array {
		$scene   = array(
			'type'        => 'object',
			'description' => 'A Scroll Craft scene (version 2). Unknown keys are rejected. Text is plain text only.',
		);
		$id      = array(
			'type'    => 'integer',
			'minimum' => 1,
		);
		$any_out = array(
			'type'        => 'object',
			'description' => 'Result object. On failure an error with a code and message is returned instead.',
		);
		return array(
			'scroll-craft/list-scenes'       => array(
				'label'      => __( 'List scenes', 'scroll-craft-ai' ),
				'desc'       => __( 'List the Scroll Craft scenes the current user can edit (id, title, status).', 'scroll-craft-ai' ),
				'input'      => self::obj(
					array(
						'page'     => array(
							'type'    => 'integer',
							'minimum' => 1,
						),
						'per_page' => array(
							'type'    => 'integer',
							'minimum' => 1,
							'maximum' => 50,
						),
					)
				),
				'output'     => $any_out,
				'readonly'   => true,
				'run'        => 'list_scenes',
				'permission' => 'use',
			),
			'scroll-craft/get-scene'         => array(
				'label'      => __( 'Get a scene', 'scroll-craft-ai' ),
				'desc'       => __( 'Read one scene the current user can edit, in the compact scene format.', 'scroll-craft-ai' ),
				'input'      => self::obj( array( 'id' => $id ), array( 'id' ) ),
				'output'     => $any_out,
				'readonly'   => true,
				'run'        => 'get_scene',
				'permission' => 'scene',
			),
			'scroll-craft/validate-scene'    => array(
				'label'      => __( 'Validate a scene', 'scroll-craft-ai' ),
				'desc'       => __( 'Check a scene with the same validator the editors use. Saves nothing. Returns the normalised scene or a list of errors.', 'scroll-craft-ai' ),
				'input'      => self::obj( array( 'scene' => $scene ), array( 'scene' ) ),
				'output'     => $any_out,
				'readonly'   => true,
				'run'        => 'validate_scene',
				'permission' => 'use',
			),
			'scroll-craft/create-scene'      => array(
				'label'      => __( 'Create a draft scene', 'scroll-craft-ai' ),
				'desc'       => __( 'Create a NEW scene as a draft after validation. Never publishes and never overwrites an existing scene.', 'scroll-craft-ai' ),
				'input'      => self::obj(
					array(
						'title' => array(
							'type'      => 'string',
							'maxLength' => 120,
						),
						'scene' => $scene,
					),
					array( 'scene' )
				),
				'output'     => $any_out,
				'readonly'   => false,
				'run'        => 'create_scene',
				'permission' => 'create',
			),
			'scroll-craft/update-scene'      => array(
				'label'      => __( 'Update a scene', 'scroll-craft-ai' ),
				'desc'       => __( 'Replace the content of an existing scene the current user can edit, after validation. The publish status is not changed.', 'scroll-craft-ai' ),
				'input'      => self::obj(
					array(
						'id'    => $id,
						'scene' => $scene,
					),
					array( 'id', 'scene' )
				),
				'output'     => $any_out,
				'readonly'   => false,
				'run'        => 'update_scene',
				'permission' => 'scene',
			),
			'scroll-craft/suggest-animation' => array(
				'label'      => __( 'Suggest an animation', 'scroll-craft-ai' ),
				'desc'       => __( 'Ask the configured provider for animation timing and effect suggestions for an existing scene. Returns a validated proposal and writes nothing. Needs an authorisation token that a person created on the Scroll Craft AI preview screen.', 'scroll-craft-ai' ),
				'input'      => self::obj(
					array(
						'scene_id'            => $id,
						'goal'                => array(
							'type'      => 'string',
							'maxLength' => 4000,
						),
						'authorisation_token' => array(
							'type'      => 'string',
							'maxLength' => 64,
						),
					),
					array( 'scene_id', 'authorisation_token' )
				),
				'output'     => $any_out,
				'readonly'   => true,
				'run'        => 'suggest_animation',
				'permission' => 'scene_id',
			),
			'scroll-craft/list-presets'      => array(
				'label'      => __( 'List presets', 'scroll-craft-ai' ),
				'desc'       => __( 'List the built-in and saved presets.', 'scroll-craft-ai' ),
				'input'      => self::obj( array() ),
				'output'     => $any_out,
				'readonly'   => true,
				'run'        => 'list_presets',
				'permission' => 'create',
			),
			'scroll-craft/generate-preset'   => array(
				'label'      => __( 'Save a preset', 'scroll-craft-ai' ),
				'desc'       => __( 'Save a user preset from a scene after validation. Media references are removed by the core plugin.', 'scroll-craft-ai' ),
				'input'      => self::obj(
					array(
						'name'        => array(
							'type'      => 'string',
							'maxLength' => 120,
						),
						'description' => array(
							'type'      => 'string',
							'maxLength' => 300,
						),
						'scene'       => $scene,
					),
					array( 'name', 'scene' )
				),
				'output'     => $any_out,
				'readonly'   => false,
				'run'        => 'generate_preset',
				'permission' => 'create',
			),
		);
	}

	/**
	 * Register every ability.
	 */
	public static function register(): void {
		if ( ! function_exists( 'wp_register_ability' ) ) {
			return;
		}
		foreach ( self::definitions() as $name => $d ) {
			$kind = (string) $d['permission'];
			$run  = (string) $d['run'];
			wp_register_ability(
				$name,
				array(
					'label'               => $d['label'],
					'description'         => $d['desc'],
					'category'            => self::CATEGORY,
					'input_schema'        => $d['input'],
					'output_schema'       => $d['output'],
					'execute_callback'    => static fn( $input = null ) => self::execute( $run, is_array( $input ) ? $input : array() ),
					'permission_callback' => static fn( $input = null ) => self::permitted( $kind, is_array( $input ) ? $input : array() ),
					'meta'                => array(
						'show_in_rest' => true,
						'mcp'          => array(
							'public' => true,
							'type'   => 'tool',
						),
						'annotations'  => array(
							'readonly'    => (bool) $d['readonly'],
							'destructive' => false,
							'idempotent'  => (bool) $d['readonly'],
						),
					),
				)
			);
		}
	}

	/**
	 * Permission check shared by every ability. Returns false (never an error object) so nothing is revealed.
	 *
	 * @param string              $kind  use|create|scene|scene_id.
	 * @param array<string,mixed> $input Ability input.
	 */
	public static function permitted( string $kind, array $input ): bool {
		if ( ! Settings::enabled() || get_current_user_id() < 1 || ! current_user_can( Capabilities::USE ) ) {
			return false;
		}
		if ( 'create' === $kind ) {
			return current_user_can( 'edit_posts' );
		}
		if ( 'scene' === $kind || 'scene_id' === $kind ) {
			$key = 'scene' === $kind ? 'id' : 'scene_id';
			$id  = is_numeric( $input[ $key ] ?? null ) ? (int) $input[ $key ] : 0;
			return $id > 0 && current_user_can( 'edit_post', $id );
		}
		return true;
	}

	/**
	 * Run an ability.
	 *
	 * @param string              $run   Operation key.
	 * @param array<string,mixed> $input Input.
	 * @return array<string,mixed>|\WP_Error
	 */
	public static function execute( string $run, array $input ) {
		$svc = Service::instance();
		switch ( $run ) {
			case 'list_scenes':
				$r = $svc->list_scenes( $input );
				break;
			case 'get_scene':
				$r = $svc->get_scene( (int) ( $input['id'] ?? 0 ) );
				break;
			case 'validate_scene':
				$r = $svc->validate_scene( $input['scene'] ?? null );
				break;
			case 'create_scene':
				$r = $svc->create_scene( is_string( $input['title'] ?? null ) ? $input['title'] : '', $input['scene'] ?? null );
				break;
			case 'update_scene':
				$r = $svc->update_scene( (int) ( $input['id'] ?? 0 ), $input['scene'] ?? null );
				break;
			case 'suggest_animation':
				$r = $svc->ai_run(
					'suggest_animation',
					array(
						'scene_id' => (int) ( $input['scene_id'] ?? 0 ),
						'goal'     => is_string( $input['goal'] ?? null ) ? $input['goal'] : '',
					),
					is_string( $input['authorisation_token'] ?? null ) ? $input['authorisation_token'] : ''
				);
				break;
			case 'list_presets':
				$r = $svc->list_presets();
				break;
			case 'generate_preset':
				$r = $svc->save_preset( is_string( $input['name'] ?? null ) ? $input['name'] : '', is_string( $input['description'] ?? null ) ? $input['description'] : '', $input['scene'] ?? null );
				break;
			default:
				$r = Service::fail( 'unknown_ability', 'Unknown ability.' );
		}
		return self::to_result( $r );
	}

	/**
	 * Convert a service result to an ability result (a WP_Error on failure).
	 *
	 * @param array<string,mixed> $r Service result.
	 * @return array<string,mixed>|\WP_Error
	 */
	public static function to_result( array $r ) {
		if ( ! empty( $r['ok'] ) ) {
			unset( $r['ok'] );
			return $r;
		}
		return new \WP_Error(
			(string) ( $r['code'] ?? 'error' ),
			(string) ( $r['message'] ?? 'Error.' ),
			array( 'errors' => $r['errors'] ?? array() )
		);
	}
}
