<?php
/**
 * The add-on's one entry point: every REST route, ability and admin screen calls these methods.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

use ScrollCraftWP\Scene;

defined( 'ABSPATH' ) || exit;

/**
 * Order of gates for anything that can reach a provider (ai_run):
 * kill switch and enabled flag -> core present -> capability -> provider known -> credentials present -> input limits ->
 * authorisation token for THIS payload -> rate limits and budget -> provider call -> content guard -> core validator ->
 * media and link policy -> (optional) write. Every failure returns a result array; nothing throws, nothing is written
 * before the last step, and no failure path before "provider call" can make a network request.
 */
final class Service {

	private const WRITE_OPS = array( 'create_scene', 'generate_preset', 'edit_scene' );

	/**
	 * Store.
	 *
	 * @var Scene_Store
	 */
	private Scene_Store $store;

	/**
	 * Providers.
	 *
	 * @var Provider_Registry
	 */
	private Provider_Registry $registry;

	/**
	 * Constructor.
	 *
	 * @param Scene_Store       $store    Scene store.
	 * @param Provider_Registry $registry Providers.
	 */
	public function __construct( Scene_Store $store, Provider_Registry $registry ) {
		$this->store    = $store;
		$this->registry = $registry;
	}

	/**
	 * Default wiring.
	 */
	public static function instance(): self {
		static $inst = null;
		if ( null === $inst ) {
			$inst = new self( new Core_Store(), new Provider_Registry() );
		}
		return $inst;
	}

	/**
	 * Failure result. Messages are redacted: a secret can never leave through an error.
	 *
	 * @param string              $code    Machine code.
	 * @param string              $message Message.
	 * @param array<string,mixed> $extra   Extra keys (for example errors).
	 * @return array<string,mixed>
	 */
	public static function fail( string $code, string $message, array $extra = array() ): array {
		return array(
			'ok'      => false,
			'code'    => $code,
			'message' => (string) Redactor::redact( $message ),
		) + $extra;
	}

	/**
	 * Global gate: switched on, core present, signed in, capability.
	 *
	 * @return array<string,mixed>|null A failure, or null when allowed.
	 */
	public function gate(): ?array {
		if ( Settings::kill_switch() ) {
			return self::fail( 'ai_disabled', __( 'AI features are turned off by SCROLL_CRAFT_AI_DISABLED.', 'scroll-craft-ai' ) );
		}
		if ( ! Settings::enabled() ) {
			return self::fail( 'ai_disabled', __( 'AI features are turned off. An administrator can enable them under Settings, Scroll Craft AI.', 'scroll-craft-ai' ) );
		}
		$core = Core_Check::status();
		if ( ! $core['ok'] ) {
			return self::fail( $core['code'], $core['message'] );
		}
		if ( get_current_user_id() < 1 || ! current_user_can( Capabilities::USE ) ) {
			return self::fail( 'forbidden', __( 'You are not allowed to use Scroll Craft AI.', 'scroll-craft-ai' ) );
		}
		return null;
	}

	/**
	 * Gate plus a per-scene permission.
	 *
	 * @param int $id Scene ID.
	 * @return array<string,mixed>|null
	 */
	private function gate_scene( int $id ): ?array {
		$g = $this->gate();
		if ( null !== $g ) {
			return $g;
		}
		if ( $id < 1 || ! current_user_can( 'edit_post', $id ) ) {
			// Same answer for "missing" and "not yours", so scene IDs cannot be probed.
			return self::fail( 'not_found', __( 'That scene does not exist or you cannot edit it.', 'scroll-craft-ai' ) );
		}
		return null;
	}

	// ----------------------------------------------------------------- direct operations (no provider).

	/**
	 * List the scenes the person can edit.
	 *
	 * @param array<string,mixed> $args page, per_page.
	 * @return array<string,mixed>
	 */
	public function list_scenes( array $args = array() ): array {
		$g = $this->gate();
		if ( null !== $g ) {
			return $g;
		}
		$page = max( 1, min( 1000, (int) ( $args['page'] ?? 1 ) ) );
		$per  = max( 1, min( 50, (int) ( $args['per_page'] ?? 20 ) ) );
		$rows = array();
		foreach ( $this->store->list_scenes( $page, $per ) as $r ) {
			if ( current_user_can( 'edit_post', $r['id'] ) ) {
				$rows[] = $r;
			}
		}
		return array(
			'ok'     => true,
			'page'   => $page,
			'scenes' => $rows,
		);
	}

	/**
	 * Read one scene.
	 *
	 * @param int $id Scene ID.
	 * @return array<string,mixed>
	 */
	public function get_scene( int $id ): array {
		$g = $this->gate_scene( $id );
		if ( null !== $g ) {
			return $g;
		}
		$row = $this->store->get_scene( $id );
		if ( null === $row ) {
			return self::fail( 'not_found', __( 'That scene does not exist or you cannot edit it.', 'scroll-craft-ai' ) );
		}
		return array( 'ok' => true ) + $row;
	}

	/**
	 * Validate a scene without saving it (same validator as the editors).
	 *
	 * @param mixed $scene Decoded scene.
	 * @param int   $id    Existing scene ID the scene would replace (0 for none).
	 * @return array<string,mixed>
	 */
	public function validate_scene( $scene, int $id = 0 ): array {
		$g = $id > 0 ? $this->gate_scene( $id ) : $this->gate();
		if ( null !== $g ) {
			return $g;
		}
		$r = $this->check_scene( $scene, $this->existing_input( $id ), false );
		if ( ! $r['ok'] ) {
			return $r;
		}
		return array(
			'ok'    => true,
			'scene' => $r['input'],
		);
	}

	/**
	 * Create a DRAFT scene. Never publishes and never overwrites.
	 *
	 * @param string $title Title.
	 * @param mixed  $scene Decoded scene.
	 * @return array<string,mixed>
	 */
	public function create_scene( string $title, $scene ): array {
		$g = $this->gate();
		if ( null !== $g ) {
			return $g;
		}
		if ( ! current_user_can( 'edit_posts' ) ) {
			return self::fail( 'forbidden', __( 'You are not allowed to create scenes.', 'scroll-craft-ai' ) );
		}
		$title = $this->clean_line( $title, 120 );
		$r     = $this->check_scene( $scene, null, false );
		if ( ! $r['ok'] ) {
			return $r;
		}
		if ( ! $this->write_allowed() ) {
			return $this->write_limited();
		}
		$id = $this->store->create_draft( '' !== $title ? $title : __( 'Untitled scene', 'scroll-craft-ai' ), $r['input'] );
		if ( $id < 1 ) {
			return self::fail( 'save_failed', __( 'The scene could not be saved.', 'scroll-craft-ai' ) );
		}
		return array(
			'ok'     => true,
			'id'     => $id,
			'status' => 'draft',
			'scene'  => $r['input'],
		);
	}

	/**
	 * Replace the scene of an existing scene the person can edit. The post status is left as it is.
	 *
	 * @param int   $id    Scene ID.
	 * @param mixed $scene Decoded scene.
	 * @return array<string,mixed>
	 */
	public function update_scene( int $id, $scene ): array {
		$g = $this->gate_scene( $id );
		if ( null !== $g ) {
			return $g;
		}
		$existing = $this->existing_input( $id );
		if ( null === $existing ) {
			return self::fail( 'not_found', __( 'That scene does not exist or you cannot edit it.', 'scroll-craft-ai' ) );
		}
		$r = $this->check_scene( $scene, $existing, false );
		if ( ! $r['ok'] ) {
			return $r;
		}
		if ( ! $this->write_allowed() ) {
			return $this->write_limited();
		}
		if ( ! $this->store->update_scene( $id, $r['input'] ) ) {
			return self::fail( 'save_failed', __( 'The scene could not be saved.', 'scroll-craft-ai' ) );
		}
		return array(
			'ok'    => true,
			'id'    => $id,
			'scene' => $r['input'],
		);
	}

	/**
	 * List presets.
	 *
	 * @return array<string,mixed>
	 */
	public function list_presets(): array {
		$g = $this->gate();
		if ( null !== $g ) {
			return $g;
		}
		if ( ! current_user_can( 'edit_posts' ) ) {
			return self::fail( 'forbidden', __( 'You are not allowed to list presets.', 'scroll-craft-ai' ) );
		}
		return array(
			'ok'      => true,
			'presets' => $this->store->list_presets(),
		);
	}

	/**
	 * Save a user preset after validation.
	 *
	 * @param string $name        Name.
	 * @param string $description Description.
	 * @param mixed  $scene       Decoded scene.
	 * @return array<string,mixed>
	 */
	public function save_preset( string $name, string $description, $scene ): array {
		$g = $this->gate();
		if ( null !== $g ) {
			return $g;
		}
		if ( ! current_user_can( 'edit_posts' ) ) {
			return self::fail( 'forbidden', __( 'You are not allowed to create presets.', 'scroll-craft-ai' ) );
		}
		$name = $this->clean_line( $name, 120 );
		if ( '' === $name ) {
			return self::fail( 'invalid_input', __( 'Give the preset a name.', 'scroll-craft-ai' ) );
		}
		$r = $this->check_scene( $scene, null, true );
		if ( ! $r['ok'] ) {
			return $r;
		}
		if ( ! $this->write_allowed() ) {
			return $this->write_limited();
		}
		$saved = $this->store->save_preset( $name, $this->clean_line( $description, 300 ), $r['input'] );
		if ( ! $saved['ok'] ) {
			return self::fail( 'save_failed', __( 'The preset could not be saved.', 'scroll-craft-ai' ), array( 'errors' => $saved['errors'] ) );
		}
		return array(
			'ok'     => true,
			'preset' => $saved['preset'],
		);
	}

	// ----------------------------------------------------------------- AI operations.

	/**
	 * Step 1: show exactly what would be sent and issue a single-use authorisation. Sends nothing.
	 *
	 * @param string              $op     Operation.
	 * @param array<string,mixed> $params Parameters.
	 * @return array<string,mixed>
	 */
	public function ai_preview( string $op, array $params ): array {
		$ctx = $this->prepare( $op, $params );
		if ( ! $ctx['ok'] ) {
			return $ctx;
		}
		$s = $ctx['settings'];
		if ( ! Limits::hit( 'preview', get_current_user_id(), 60 ) ) {
			return self::fail( 'rate_limited', __( 'Too many previews this hour. Try again later.', 'scroll-craft-ai' ) );
		}
		$token = Authorisation::issue( get_current_user_id(), $ctx['hash'] );
		if ( '' === $token ) {
			return self::fail( 'ledger_unavailable', __( 'The add-on\'s database tables are not available, so no authorisation can be issued and nothing can be sent.', 'scroll-craft-ai' ) );
		}
		$will  = array(
			'create_scene'      => __( 'The answer will be checked and shown to you. It is saved as a DRAFT scene only if you ticked the save box.', 'scroll-craft-ai' ),
			'generate_preset'   => __( 'The answer will be checked and shown to you. It is saved as a preset only if you ticked the save box.', 'scroll-craft-ai' ),
			'edit_scene'        => __( 'The answer will be checked and shown to you. The scene is changed only if you ticked the save box.', 'scroll-craft-ai' ),
			'suggest_animation' => __( 'The answer will be checked and shown to you. Nothing is saved.', 'scroll-craft-ai' ),
		);
		return array(
			'ok'                  => true,
			'preview'             => array(
				'operation'         => $op,
				'provider'          => $ctx['provider']->label(),
				'provider_id'       => $ctx['provider']->id(),
				'destination'       => $ctx['provider']->destination(),
				'system'            => $ctx['request']['system'],
				'user'              => $ctx['request']['user'],
				'max_output_tokens' => $ctx['request']['max_output_tokens'],
				'what_happens_next' => $will[ $op ],
				'expires_in'        => Authorisation::TTL,
				'saves'             => (bool) $ctx['apply'],
			),
			'authorisation_token' => $token,
			'payload_hash'        => $ctx['hash'],
			'limits'              => array(
				'user_hour' => (int) $s['user_hour'],
				'site_hour' => (int) $s['site_hour'],
			),
		);
	}

	/**
	 * Step 2: send, but only with the token from the preview of this exact payload.
	 *
	 * @param string              $op     Operation.
	 * @param array<string,mixed> $params Parameters (the same as in the preview).
	 * @param string              $token  Authorisation token.
	 * @return array<string,mixed>
	 */
	public function ai_run( string $op, array $params, string $token ): array {
		$ctx = $this->prepare( $op, $params );
		if ( ! $ctx['ok'] ) {
			return $ctx;
		}
		$s        = $ctx['settings'];
		$provider = $ctx['provider'];
		$uid      = get_current_user_id();

		$auth = Authorisation::redeem( $token, $uid, $ctx['hash'] );
		if ( ! $auth['ok'] ) {
			Logger::log( 'blocked', array( 'why' => $auth['code'] ) );
			return self::fail( $auth['code'], $auth['message'] );
		}
		// Reserve BEFORE any network request. When the ledger cannot persist, this refuses and nothing is sent.
		$lim = Limits::reserve( $uid, $provider->estimated_cost(), $s, $op, $provider->id() );
		if ( ! $lim['ok'] || ! isset( $lim['reservation'] ) ) {
			Logger::log( 'blocked', array( 'why' => $lim['code'] ) );
			return self::fail( $lim['code'], $lim['message'] );
		}
		$reservation = $lim['reservation'];

		Logger::log(
			'request',
			array(
				'op'       => $op,
				'provider' => $provider->id(),
				'user'     => $uid,
			)
		);
		// The one and only place a provider (and therefore any network request) is reached.
		$res = $provider->generate( $ctx['request'] );
		self::settle_reservation( $reservation, $res, $s );
		if ( empty( $res['ok'] ) || ! is_array( $res['data'] ?? null ) ) {
			$code = isset( $res['code'] ) && is_string( $res['code'] ) ? $res['code'] : 'provider_error';
			Logger::log( 'provider_failed', array( 'code' => $code ) );
			return self::fail( 'provider_error', __( 'The provider could not produce an answer. Nothing was changed.', 'scroll-craft-ai' ), array( 'provider_code' => preg_replace( '/[^a-z0-9_]/', '', strtolower( $code ) ) ) );
		}
		if ( isset( $res['raw'] ) && is_string( $res['raw'] ) ) {
			$why = Content_Guard::check_raw( $res['raw'] );
			if ( null !== $why ) {
				return self::fail( 'unsafe_output', __( 'The answer was rejected for safety and nothing was changed.', 'scroll-craft-ai' ) . ' ' . $why );
			}
		}
		$why  = Content_Guard::check( $res['data'] );
		$flat = (string) wp_json_encode( $res['data'] );
		if ( null === $why && Redactor::redact( $flat ) !== $flat ) {
			$why = 'It contained something that looks like a credential.';
		}
		if ( null !== $why ) {
			Logger::log( 'unsafe_output', array( 'op' => $op ) );
			return self::fail( 'unsafe_output', __( 'The answer was rejected for safety and nothing was changed.', 'scroll-craft-ai' ) . ' ' . $why );
		}
		$out = $this->interpret( $op, $res['data'], $ctx['existing'] );
		if ( ! $out['ok'] ) {
			return $out;
		}

		$saved = null;
		if ( $ctx['apply'] ) {
			$saved = $this->commit( $op, $out, (int) $ctx['scene_id'] );
			if ( isset( $saved['ok'] ) && false === $saved['ok'] ) {
				return $saved;
			}
		}
		return array(
			'ok'        => true,
			'operation' => $op,
			'provider'  => $provider->id(),
			'summary'   => $out['summary'],
			'name'      => $out['name'],
			'scene'     => $out['input'],
			'saved'     => $saved,
		);
	}

	/**
	 * Close the budget reservation with what the provider reported.
	 *
	 * @param array<string,mixed> $reservation Reservation from Limits::reserve().
	 * @param array<string,mixed> $res         Provider result.
	 * @param array<string,mixed> $s           Settings.
	 */
	private static function settle_reservation( array $reservation, array $res, array $s ): void {
		$sent   = ! array_key_exists( 'sent', $res ) || ! empty( $res['sent'] );
		$actual = null;
		$source = 'estimate';
		$usage  = isset( $res['usage'] ) && is_array( $res['usage'] ) ? $res['usage'] : array();
		if ( isset( $usage['cost'] ) && is_float( $usage['cost'] ) ) {
			$actual = Limits::micro( $usage['cost'] );
			$source = 'reported';
		} elseif ( isset( $usage['input_tokens'], $usage['output_tokens'] ) && ( (float) $s['price_in_per_mtok'] > 0 || (float) $s['price_out_per_mtok'] > 0 ) ) {
			$actual = Limits::micro( ( (int) $usage['input_tokens'] * (float) $s['price_in_per_mtok'] + (int) $usage['output_tokens'] * (float) $s['price_out_per_mtok'] ) / 1000000 );
			$source = 'usage_priced';
		}
		Limits::settle( $reservation, $sent, $actual, $source, ! empty( $res['ok'] ) );
	}

	/**
	 * Everything both steps share: gates, input limits, request build, payload hash.
	 *
	 * @param string              $op     Operation.
	 * @param array<string,mixed> $params Parameters.
	 * @return array<string,mixed>
	 */
	private function prepare( string $op, array $params ): array {
		$g = $this->gate();
		if ( null !== $g ) {
			return $g;
		}
		if ( ! in_array( $op, Prompt::OPERATIONS, true ) ) {
			return self::fail( 'unknown_operation', __( 'Unknown AI operation.', 'scroll-craft-ai' ) );
		}
		$s        = Settings::all();
		$provider = $this->registry->get( (string) $s['provider'], $s );
		if ( null === $provider || '' === trim( $provider->destination() ) ) {
			return self::fail( 'provider_missing', __( 'The chosen provider is not available. Nothing was sent.', 'scroll-craft-ai' ) );
		}
		if ( $provider->requires_credentials() && ! $provider->has_credentials() ) {
			return self::fail( 'no_credentials', __( 'No credentials were found for this provider (a constant or environment variable is needed). Nothing was sent.', 'scroll-craft-ai' ) );
		}
		if ( $provider->requires_credentials() && (float) $s['monthly_cost_cap'] > 0 && $provider->estimated_cost() <= 0 ) {
			return self::fail( 'budget_unconfigured', __( 'A monthly budget is set but the cost per request is not. Set both so the budget can be enforced. Nothing was sent.', 'scroll-craft-ai' ) );
		}

		$inputs   = array();
		$existing = null;
		$scene_id = 0;
		$max      = (int) $s['max_prompt_chars'];
		$need     = array(
			'create_scene'      => array( 'brief' => true ),
			'generate_preset'   => array( 'brief' => true ),
			'suggest_animation' => array( 'goal' => false ),
			'edit_scene'        => array( 'instruction' => true ),
		);
		foreach ( $need[ $op ] as $field => $required ) {
			$v = $params[ $field ] ?? '';
			if ( ! is_string( $v ) ) {
				return self::fail( 'invalid_input', __( 'The text must be a string.', 'scroll-craft-ai' ) );
			}
			$v = trim( preg_replace( '/[\x00-\x08\x0B-\x1F\x7F]/', ' ', $v ) ?? '' );
			if ( mb_strlen( $v, 'UTF-8' ) > $max ) {
				/* translators: %d: maximum characters. */
				return self::fail( 'input_too_large', sprintf( __( 'That text is too long. The limit is %d characters.', 'scroll-craft-ai' ), $max ) );
			}
			if ( $required && '' === $v ) {
				return self::fail( 'invalid_input', __( 'Please write something for the assistant to work from.', 'scroll-craft-ai' ) );
			}
			$inputs[ $field ] = $v;
		}
		if ( in_array( $op, array( 'suggest_animation', 'edit_scene' ), true ) ) {
			$scene_id = isset( $params['scene_id'] ) && is_numeric( $params['scene_id'] ) ? (int) $params['scene_id'] : 0;
			$g        = $this->gate_scene( $scene_id );
			if ( null !== $g ) {
				return $g;
			}
			$row = $this->store->get_scene( $scene_id );
			if ( null === $row ) {
				return self::fail( 'not_found', __( 'That scene does not exist or you cannot edit it.', 'scroll-craft-ai' ) );
			}
			$existing = $row['scene'];
			$shown    = (string) wp_json_encode( Prompt::scrub_scene( $existing ) );
			if ( mb_strlen( $shown, 'UTF-8' ) > (int) $s['max_scene_chars'] ) {
				return self::fail( 'input_too_large', __( 'That scene is too large to send to an assistant.', 'scroll-craft-ai' ) );
			}
			$inputs['scene'] = $existing;
		}
		$apply = in_array( $op, self::WRITE_OPS, true ) && ! empty( $params['apply'] );

		$request                      = Prompt::build( $op, $inputs );
		$request['max_output_tokens'] = (int) $s['max_output_tokens'];
		$hash                         = hash(
			'sha256',
			(string) wp_json_encode(
				array(
					$request['operation'],
					$request['system'],
					$request['user'],
					$request['max_output_tokens'],
					$provider->id(),
					$provider->destination(),
					$apply,
					$scene_id,
				)
			)
		);
		return array(
			'ok'       => true,
			'settings' => $s,
			'provider' => $provider,
			'request'  => $request,
			'hash'     => $hash,
			'apply'    => $apply,
			'scene_id' => $scene_id,
			'existing' => $existing,
		);
	}

	/**
	 * Turn the provider's data into a validated scene proposal.
	 *
	 * @param string                   $op       Operation.
	 * @param array<mixed>             $data     Provider data (already content-guarded).
	 * @param array<string,mixed>|null $existing Existing scene (compact form) for edits.
	 * @return array<string,mixed>
	 */
	private function interpret( string $op, array $data, ?array $existing ): array {
		$allowed = array(
			'create_scene'      => array( 'name', 'scene' ),
			'generate_preset'   => array( 'name', 'description', 'scene' ),
			'suggest_animation' => array( 'summary', 'patch' ),
			'edit_scene'        => array( 'summary', 'patch', 'scene' ),
		);
		$bad     = static fn( string $why ): array => self::fail( 'invalid_output', __( 'The answer did not match the expected shape, so nothing was changed.', 'scroll-craft-ai' ) . ' ' . $why );
		if ( array() !== array_diff( array_keys( $data ), $allowed[ $op ] ) ) {
			return $bad( 'It contained unexpected keys.' );
		}
		foreach ( array( 'name', 'description', 'summary' ) as $k ) {
			if ( isset( $data[ $k ] ) && ( ! is_string( $data[ $k ] ) || mb_strlen( $data[ $k ], 'UTF-8' ) > 300 ) ) {
				return $bad( '"' . $k . '" must be short text.' );
			}
		}
		if ( in_array( $op, array( 'create_scene', 'generate_preset' ), true ) ) {
			if ( empty( $data['name'] ) || ! is_array( $data['scene'] ?? null ) ) {
				return $bad( 'A name and a scene are required.' );
			}
			$input = $data['scene'];
		} else {
			if ( null === $existing ) {
				return $bad( 'There is no scene to change.' );
			}
			$has_patch = array_key_exists( 'patch', $data );
			$has_scene = array_key_exists( 'scene', $data );
			if ( $has_patch === $has_scene ) {
				return $bad( 'Give either a patch or a scene.' );
			}
			if ( $has_patch ) {
				$applied = Patch::apply( $existing, $data['patch'] );
				if ( ! $applied['ok'] ) {
					return $bad( $applied['error'] );
				}
				$input = $applied['scene'];
			} elseif ( is_array( $data['scene'] ) ) {
				$input = $data['scene'];
			} else {
				return $bad( 'The scene must be an object.' );
			}
		}
		$r = $this->check_scene( $input, $existing, true );
		if ( ! $r['ok'] ) {
			return $r;
		}
		return array(
			'ok'          => true,
			'input'       => $r['input'],
			'summary'     => $this->clean_line( (string) ( $data['summary'] ?? '' ), 300 ),
			'name'        => $this->clean_line( (string) ( $data['name'] ?? '' ), 120 ),
			'description' => $this->clean_line( (string) ( $data['description'] ?? '' ), 300 ),
		);
	}

	/**
	 * Write an accepted proposal (only reached when the person asked to save, and after validation).
	 *
	 * @param string              $op       Operation.
	 * @param array<string,mixed> $out      Interpreted proposal.
	 * @param int                 $scene_id Scene to update (edit_scene).
	 * @return array<string,mixed>
	 */
	private function commit( string $op, array $out, int $scene_id ): array {
		if ( ! $this->write_allowed() ) {
			return $this->write_limited();
		}
		if ( 'create_scene' === $op ) {
			if ( ! current_user_can( 'edit_posts' ) ) {
				return self::fail( 'forbidden', __( 'You are not allowed to create scenes.', 'scroll-craft-ai' ) );
			}
			$id = $this->store->create_draft( '' !== $out['name'] ? $out['name'] : __( 'Untitled scene', 'scroll-craft-ai' ), $out['input'] );
			return $id > 0 ? array(
				'type'   => 'scene',
				'id'     => $id,
				'status' => 'draft',
			) : self::fail( 'save_failed', __( 'The scene could not be saved.', 'scroll-craft-ai' ) );
		}
		if ( 'generate_preset' === $op ) {
			if ( ! current_user_can( 'edit_posts' ) ) {
				return self::fail( 'forbidden', __( 'You are not allowed to create presets.', 'scroll-craft-ai' ) );
			}
			$p = $this->store->save_preset( '' !== $out['name'] ? $out['name'] : __( 'AI preset', 'scroll-craft-ai' ), $out['description'], $out['input'] );
			return $p['ok'] ? array(
				'type' => 'preset',
				'id'   => (string) ( $p['preset']['id'] ?? '' ),
			) : self::fail( 'save_failed', __( 'The preset could not be saved.', 'scroll-craft-ai' ) );
		}
		if ( 'edit_scene' === $op ) {
			if ( $scene_id < 1 || ! current_user_can( 'edit_post', $scene_id ) ) {
				return self::fail( 'not_found', __( 'That scene does not exist or you cannot edit it.', 'scroll-craft-ai' ) );
			}
			return $this->store->update_scene( $scene_id, $out['input'] ) ? array(
				'type' => 'scene',
				'id'   => $scene_id,
			) : self::fail( 'save_failed', __( 'The scene could not be saved.', 'scroll-craft-ai' ) );
		}
		return self::fail( 'unknown_operation', __( 'Unknown AI operation.', 'scroll-craft-ai' ) );
	}

	// ----------------------------------------------------------------- helpers.

	/**
	 * The stored scene of an existing scene post, or null.
	 *
	 * @param int $id Scene ID (0 for none).
	 * @return array<string,mixed>|null
	 */
	private function existing_input( int $id ): ?array {
		if ( $id < 1 ) {
			return null;
		}
		$row = $this->store->get_scene( $id );
		return null === $row ? null : $row['scene'];
	}

	/**
	 * Per-user cap on saves made through the add-on.
	 */
	private function write_allowed(): bool {
		$s = Settings::all();
		return Limits::hit( 'write', get_current_user_id(), (int) $s['write_hour'] );
	}

	/**
	 * The "too many saves" failure.
	 *
	 * @return array<string,mixed>
	 */
	private function write_limited(): array {
		return self::fail( 'rate_limited', __( 'You have reached the hourly limit for saving changes through the AI add-on.', 'scroll-craft-ai' ) );
	}

	/**
	 * Single line of plain text, cut to a length.
	 *
	 * @param string $v   Text.
	 * @param int    $max Maximum characters.
	 */
	private function clean_line( string $v, int $max ): string {
		$v = preg_replace( '/<[^>]*>?/', '', $v ) ?? '';
		$v = trim( preg_replace( '/\s+/u', ' ', preg_replace( '/[\x00-\x1F\x7F]/', ' ', $v ) ?? '' ) ?? '' );
		return mb_substr( $v, 0, $max, 'UTF-8' );
	}

	/**
	 * The same checks for every scene that did not come from a person at the editor: size, content guard, the core
	 * validator, then the media and link policy.
	 *
	 * @param mixed                    $scene    Decoded scene.
	 * @param array<string,mixed>|null $existing Existing scene (its media IDs and links stay allowed).
	 * @param bool                     $strict   True for provider output (no media IDs unless already in the scene).
	 * @return array<string,mixed> ok + input, or a failure.
	 */
	private function check_scene( $scene, ?array $existing, bool $strict ): array {
		if ( ! is_array( $scene ) ) {
			return self::fail( 'invalid_input', __( 'A scene must be an object.', 'scroll-craft-ai' ) );
		}
		$s    = Settings::all();
		$json = wp_json_encode( $scene );
		if ( ! is_string( $json ) || mb_strlen( $json, 'UTF-8' ) > min( (int) $s['max_scene_chars'], Scene::MAX_JSON_CHARS ) ) {
			return self::fail( 'input_too_large', __( 'That scene is too large.', 'scroll-craft-ai' ) );
		}
		$why = Content_Guard::check( $scene );
		if ( null !== $why ) {
			return self::fail( 'unsafe_output', __( 'The scene was rejected for safety and nothing was changed.', 'scroll-craft-ai' ) . ' ' . $why );
		}
		$v = Scene::validate( $scene );
		if ( ! $v['ok'] || ! is_array( $v['scene'] ) ) {
			return self::fail( 'invalid_scene', __( 'The scene is not valid, so nothing was changed.', 'scroll-craft-ai' ), array( 'errors' => $v['errors'] ) );
		}
		$input = Scene::to_input( $v['scene'] );

		// Media: only attachments the person may use, and (for provider output) only ones the scene already had.
		$had = array();
		foreach ( array( 'image', 'video', 'poster' ) as $k ) {
			if ( ! empty( $existing['background'][ $k ] ) ) {
				$had[ $k ] = (int) $existing['background'][ $k ];
			}
		}
		foreach ( array( 'image', 'video', 'poster' ) as $k ) {
			$id = (int) ( $input['background'][ $k ] ?? 0 );
			if ( $id < 1 || ( $had[ $k ] ?? 0 ) === $id ) {
				continue;
			}
			if ( $strict || ! $this->store->media_ok( $id, 'video' === $k ? 'video' : 'image' ) ) {
				return self::fail(
					'media_not_allowed',
					__( 'The scene refers to a media file it may not use, so nothing was changed. Choose media in the editor.', 'scroll-craft-ai' ),
					array(
						'errors' => array(
							array(
								'path'    => 'background.' . $k,
								'code'    => 'media_not_allowed',
								'message' => 'Not allowed.',
							),
						),
					)
				);
			}
		}
		// Links: only in-page anchors and relative paths, or a link the scene already had. External links are added by a person.
		$known = array();
		foreach ( (array) ( $existing['layers'] ?? array() ) as $l ) {
			if ( isset( $l['url'] ) ) {
				$known[ (string) $l['url'] ] = true;
			}
		}
		foreach ( $input['layers'] as $i => $l ) {
			if ( isset( $l['url'] ) && 1 !== preg_match( '/^(#|\/(?!\/))/', (string) $l['url'] ) && ! isset( $known[ (string) $l['url'] ] ) ) {
				return self::fail(
					'link_not_allowed',
					__( 'Buttons made by the add-on may only link to a place on this site (starting with # or /). Add other links in the editor. Nothing was changed.', 'scroll-craft-ai' ),
					array(
						'errors' => array(
							array(
								'path'    => 'layers[' . $i . '].url',
								'code'    => 'link_not_allowed',
								'message' => 'Not allowed.',
							),
						),
					)
				);
			}
		}
		return array(
			'ok'    => true,
			'input' => $input,
		);
	}

	/**
	 * Status for the settings screen and REST (booleans and counts only; never a secret).
	 *
	 * @return array<string,mixed>
	 */
	public function status(): array {
		$s = Settings::all();
		return array(
			'enabled'          => Settings::enabled(),
			'kill_switch'      => Settings::kill_switch(),
			'provider'         => (string) $s['provider'],
			'credentials'      => Secrets::status(),
			'monthly_cost_cap' => (float) $s['monthly_cost_cap'],
			'spent_this_month' => Limits::spent(),
			'core'             => Core_Check::status(),
			'version'          => defined( 'SCROLL_CRAFT_AI_VERSION' ) ? SCROLL_CRAFT_AI_VERSION : '',
		);
	}
}
