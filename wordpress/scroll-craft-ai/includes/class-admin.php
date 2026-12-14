<?php
/**
 * Settings, Scroll Craft AI: the on/off switch, limits, privacy statement and the preview/send screen.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * One server-rendered page, no JavaScript. Every form carries a nonce; saving settings needs scroll_craft_ai_manage, the
 * preview and send steps need scroll_craft_ai_use. Everything printed is escaped. The page never prints a credential: it
 * only says whether one was found in a constant or an environment variable.
 */
final class Admin {

	public const SLUG  = 'scroll-craft-ai';
	public const NONCE = 'scroll_craft_ai_admin';
	private const OPS  = array(
		'suggest_animation' => 'Suggest animation for an existing scene',
		'create_scene'      => 'Create a scene from a brief',
		'edit_scene'        => 'Edit a scene with a plain-language instruction',
		'generate_preset'   => 'Make a preset from a brief',
	);

	/**
	 * Hook up.
	 */
	public static function init(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ) );
	}

	/**
	 * Add the page under Settings.
	 */
	public static function menu(): void {
		add_options_page(
			__( 'Scroll Craft AI', 'scroll-craft-ai' ),
			__( 'Scroll Craft AI', 'scroll-craft-ai' ),
			Capabilities::MANAGE,
			self::SLUG,
			array( self::class, 'page' )
		);
	}

	/**
	 * Page callback.
	 */
	public static function page(): void {
		if ( ! current_user_can( Capabilities::MANAGE ) ) {
			wp_die( esc_html__( 'You are not allowed to open this page.', 'scroll-craft-ai' ) );
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- verified inside render().
		$post = (array) wp_unslash( $_POST );
		echo self::render( $post ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every part is escaped in render().
	}

	/**
	 * Build the page.
	 *
	 * @param array<string,mixed> $post Unslashed POST data (empty on a plain visit).
	 */
	public static function render( array $post ): string {
		$html   = '<div class="wrap"><h1>' . esc_html__( 'Scroll Craft AI', 'scroll-craft-ai' ) . '</h1>';
		$action = isset( $post['sc_ai_action'] ) && is_string( $post['sc_ai_action'] ) ? $post['sc_ai_action'] : '';
		$nonce  = isset( $post['_wpnonce'] ) && is_string( $post['_wpnonce'] ) ? $post['_wpnonce'] : '';
		$step   = '';
		if ( '' !== $action ) {
			if ( ! wp_verify_nonce( $nonce, self::NONCE ) ) {
				$html .= self::notice( 'error', __( 'The form expired. Nothing was changed or sent. Please try again.', 'scroll-craft-ai' ) );
			} elseif ( 'save' === $action ) {
				$html .= self::handle_save( $post );
			} elseif ( 'preview' === $action ) {
				$step = self::handle_preview( $post );
			} elseif ( 'send' === $action ) {
				$step = self::handle_send( $post );
			}
		}
		$html .= self::privacy();
		$html .= self::settings_form();
		$html .= self::usage();
		$html .= '' !== $step ? $step : self::tool_form();
		return $html . '</div>';
	}

	/**
	 * Notice markup.
	 *
	 * @param string $type    error|success|warning|info.
	 * @param string $message Plain message.
	 */
	private static function notice( string $type, string $message ): string {
		return '<div class="notice notice-' . esc_attr( $type ) . '"><p>' . esc_html( $message ) . '</p></div>';
	}

	/**
	 * The privacy statement.
	 */
	private static function privacy(): string {
		$h  = '<h2>' . esc_html__( 'What this add-on sends, when, and to whom', 'scroll-craft-ai' ) . '</h2>';
		$h .= '<ul style="list-style:disc;margin-left:1.5em">';
		foreach ( array(
			__( 'It is off until an administrator turns it on, and it has no account, subscription, update check or telemetry of its own.', 'scroll-craft-ai' ),
			__( 'Nothing is sent when it is activated, when pages load, or in the background. The built-in sample provider never leaves your server.', 'scroll-craft-ai' ),
			__( 'If you connect your own provider, a request is made only after you press Send on a preview that shows you the exact text that will be sent, and to the one host you allowed.', 'scroll-craft-ai' ),
			__( 'What is sent: the instructions of this add-on, the words you typed, and for an existing scene its headings and text. Never sent: your site address, user names or e-mail addresses, file names, media IDs or button links.', 'scroll-craft-ai' ),
			__( 'The provider is a third party with its own privacy terms. Do not enter anything confidential.', 'scroll-craft-ai' ),
			__( 'Anything an assistant returns is treated as untrusted data: it is checked, validated by the same rules as a person editing, and shown to you first.', 'scroll-craft-ai' ),
		) as $line ) {
			$h .= '<li>' . esc_html( $line ) . '</li>';
		}
		return $h . '</ul>';
	}

	/**
	 * Read-only usage and audit view: this month's counted spend and the most recent requests.
	 * Shows only counters (who, what kind, which provider, estimated and counted cost, basis, outcome); never prompts, replies, keys or tokens.
	 */
	private static function usage(): string {
		$s   = Settings::all();
		$cap = (float) $s['monthly_cost_cap'];
		$h   = '<h2>' . esc_html__( 'Usage and spending safeguards', 'scroll-craft-ai' ) . '</h2>';
		$h  .= '<p>' . esc_html(
			sprintf(
				/* translators: 1: month 2: amount counted 3: cap text */
				__( 'Counted this month (%1$s, UTC): %2$s. %3$s', 'scroll-craft-ai' ),
				gmdate( 'Y-m', Clock::now() ),
				number_format_i18n( Limits::spent(), 4 ),
				$cap > 0 ? sprintf( /* translators: %s: amount */ __( 'Monthly cap: %s.', 'scroll-craft-ai' ), number_format_i18n( $cap, 2 ) ) : __( 'No monthly cap is set, so spending is not limited by money (the request-count limits still apply).', 'scroll-craft-ai' )
			)
		) . '</p>';
		$h   .= '<p class="description">' . esc_html__( 'These amounts are estimates in the currency you entered your prices in. A row marked "estimate" uses your per-request figure; "usage_priced" multiplies provider-reported token counts by your prices; "reported" is a cost the provider itself returned. Your provider invoice is the authority, not this page.', 'scroll-craft-ai' ) . '</p>';
		$rows = Limits::audit( 20 );
		if ( array() === $rows ) {
			return $h . '<p>' . esc_html__( 'No requests have been counted yet.', 'scroll-craft-ai' ) . '</p>';
		}
		$h .= '<table class="widefat striped" style="max-width:60rem"><thead><tr>';
		foreach ( array( __( 'When (UTC)', 'scroll-craft-ai' ), __( 'User', 'scroll-craft-ai' ), __( 'Action', 'scroll-craft-ai' ), __( 'Provider', 'scroll-craft-ai' ), __( 'Estimated', 'scroll-craft-ai' ), __( 'Counted', 'scroll-craft-ai' ), __( 'Basis', 'scroll-craft-ai' ), __( 'Outcome', 'scroll-craft-ai' ) ) as $th ) {
			$h .= '<th scope="col">' . esc_html( $th ) . '</th>';
		}
		$h .= '</tr></thead><tbody>';
		foreach ( $rows as $r ) {
			$h .= '<tr><td>' . esc_html( gmdate( 'Y-m-d H:i', (int) $r['ts'] ) ) . '</td><td>' . esc_html( (string) (int) $r['user_id'] ) . '</td><td>' . esc_html( (string) $r['op'] ) . '</td><td>' . esc_html( (string) $r['provider'] ) . '</td><td>' . esc_html( number_format_i18n( (int) $r['est_micro'] / Limits::MICRO, 4 ) ) . '</td><td>' . esc_html( number_format_i18n( (int) $r['actual_micro'] / Limits::MICRO, 4 ) ) . '</td><td>' . esc_html( (string) $r['source'] ) . '</td><td>' . esc_html( (string) $r['status'] ) . '</td></tr>';
		}
		return $h . '</tbody></table>';
	}

	/**
	 * The settings form.
	 */
	private static function settings_form(): string {
		$s    = Settings::all();
		$cred = Secrets::status();
		$yes  = static fn( bool $b ): string => $b ? __( 'yes', 'scroll-craft-ai' ) : __( 'no', 'scroll-craft-ai' );
		$h    = '<h2>' . esc_html__( 'Settings', 'scroll-craft-ai' ) . '</h2>';
		if ( Settings::kill_switch() ) {
			$h .= self::notice( 'warning', __( 'AI features are switched off by the SCROLL_CRAFT_AI_DISABLED constant or environment variable. Remove it to use them.', 'scroll-craft-ai' ) );
		}
		$h   .= '<form method="post" action="">';
		$h   .= '<input type="hidden" name="_wpnonce" value="' . esc_attr( (string) wp_create_nonce( self::NONCE ) ) . '">';
		$h   .= '<input type="hidden" name="sc_ai_action" value="save">';
		$h   .= '<table class="form-table" role="presentation">';
		$h   .= self::row( __( 'Enable AI features', 'scroll-craft-ai' ), '<label><input type="checkbox" name="enabled" value="1"' . ( $s['enabled'] ? ' checked' : '' ) . '> ' . esc_html__( 'Turn on the abilities, REST routes and the preview screen below', 'scroll-craft-ai' ) . '</label>' );
		$opts = '';
		foreach ( ( new Provider_Registry() )->all( $s ) as $id => $p ) {
			$opts .= '<option value="' . esc_attr( $id ) . '"' . ( $id === $s['provider'] ? ' selected' : '' ) . '>' . esc_html( $p->label() ) . '</option>';
		}
		$h .= self::row( __( 'Provider', 'scroll-craft-ai' ), '<select name="provider">' . $opts . '</select>' );
		$h .= self::row(
			__( 'API key', 'scroll-craft-ai' ),
			esc_html(
				sprintf(
					/* translators: 1: constant name, 2: yes or no, 3: yes or no. */
					__( 'Never entered here. Define %1$s in wp-config.php or as an environment variable. Found in constant: %2$s. Found in environment: %3$s.', 'scroll-craft-ai' ),
					Secrets::NAME,
					$yes( $cred['constant'] ),
					$yes( $cred['env'] )
				)
			)
		);
		$h .= self::row( __( 'Endpoint (https)', 'scroll-craft-ai' ), '<input type="url" class="regular-text" name="endpoint" value="' . esc_attr( (string) $s['endpoint'] ) . '">' );
		$h .= self::row(
			__( 'Request style', 'scroll-craft-ai' ),
			'<select name="api_style"><option value="openai"' . ( 'openai' === $s['api_style'] ? ' selected' : '' ) . '>OpenAI-compatible</option><option value="anthropic"' . ( 'anthropic' === $s['api_style'] ? ' selected' : '' ) . '>Anthropic-style</option></select>'
		);
		$h .= self::row( __( 'Model name', 'scroll-craft-ai' ), '<input type="text" class="regular-text" name="model" value="' . esc_attr( (string) $s['model'] ) . '">' );
		$h .= self::row( __( 'Allowed hosts (one per line)', 'scroll-craft-ai' ), '<textarea name="allowed_hosts" rows="3" cols="40">' . esc_textarea( implode( "\n", (array) $s['allowed_hosts'] ) ) . '</textarea><p class="description">' . esc_html__( 'Only these host names are ever contacted. Empty means none. IP addresses and local names are always refused.', 'scroll-craft-ai' ) . '</p>' );
		foreach ( array(
			'max_prompt_chars'   => __( 'Longest prompt (characters)', 'scroll-craft-ai' ),
			'max_scene_chars'    => __( 'Largest scene sent (characters)', 'scroll-craft-ai' ),
			'max_output_tokens'  => __( 'Longest answer (tokens)', 'scroll-craft-ai' ),
			'user_hour'          => __( 'Requests per user per hour', 'scroll-craft-ai' ),
			'user_day'           => __( 'Requests per user per day', 'scroll-craft-ai' ),
			'site_hour'          => __( 'Requests for the whole site per hour', 'scroll-craft-ai' ),
			'site_day'           => __( 'Requests for the whole site per day', 'scroll-craft-ai' ),
			'write_hour'         => __( 'Saves per user per hour', 'scroll-craft-ai' ),
			'monthly_cost_cap'   => __( 'Monthly budget cap (0 = none; same unit as the cost below)', 'scroll-craft-ai' ),
			'cost_per_request'   => __( 'Estimated cost of one request', 'scroll-craft-ai' ),
			'price_in_per_mtok'  => __( 'Price per million input tokens (optional; used only to price usage the provider reports)', 'scroll-craft-ai' ),
			'price_out_per_mtok' => __( 'Price per million output tokens (optional)', 'scroll-craft-ai' ),
			'timeout'            => __( 'Timeout (seconds)', 'scroll-craft-ai' ),
		) as $k => $label ) {
			$h .= self::row( $label, '<input type="number" step="any" min="0" name="' . esc_attr( $k ) . '" value="' . esc_attr( (string) $s[ $k ] ) . '">' );
		}
		$h .= '</table><p><button type="submit" class="button button-primary">' . esc_html__( 'Save settings', 'scroll-craft-ai' ) . '</button></p></form>';
		return $h;
	}

	/**
	 * One table row (the value is already escaped HTML).
	 *
	 * @param string $label Label text.
	 * @param string $field Escaped HTML.
	 */
	private static function row( string $label, string $field ): string {
		return '<tr><th scope="row">' . esc_html( $label ) . '</th><td>' . $field . '</td></tr>';
	}

	/**
	 * Save the settings.
	 *
	 * @param array<string,mixed> $post POST data.
	 */
	private static function handle_save( array $post ): string {
		if ( ! current_user_can( Capabilities::MANAGE ) ) {
			return self::notice( 'error', __( 'You are not allowed to change these settings.', 'scroll-craft-ai' ) );
		}
		update_option( Settings::OPTION, Settings::sanitise( $post ), false );
		return self::notice( 'success', __( 'Settings saved.', 'scroll-craft-ai' ) );
	}

	/**
	 * The "try it" form.
	 */
	private static function tool_form(): string {
		$h = '<h2>' . esc_html__( 'Try it', 'scroll-craft-ai' ) . '</h2>';
		if ( ! Settings::enabled() ) {
			return $h . '<p>' . esc_html__( 'Turn on AI features above to use this.', 'scroll-craft-ai' ) . '</p>';
		}
		$h   .= '<form method="post" action=""><input type="hidden" name="_wpnonce" value="' . esc_attr( (string) wp_create_nonce( self::NONCE ) ) . '">';
		$h   .= '<input type="hidden" name="sc_ai_action" value="preview"><table class="form-table" role="presentation">';
		$opts = '';
		foreach ( self::OPS as $k => $label ) {
			$opts .= '<option value="' . esc_attr( $k ) . '">' . esc_html( $label ) . '</option>';
		}
		$h .= self::row( __( 'What to do', 'scroll-craft-ai' ), '<select name="operation">' . $opts . '</select>' );
		$h .= self::row( __( 'Brief or instruction', 'scroll-craft-ai' ), '<textarea name="text" rows="4" cols="60"></textarea>' );
		$h .= self::row( __( 'Scene ID (to suggest or edit)', 'scroll-craft-ai' ), '<input type="number" min="1" name="scene_id">' );
		$h .= self::row( __( 'Save the result', 'scroll-craft-ai' ), '<label><input type="checkbox" name="apply" value="1"> ' . esc_html__( 'Save as a draft scene, a preset, or into the scene (not for suggestions)', 'scroll-craft-ai' ) . '</label>' );
		return $h . '</table><p><button type="submit" class="button">' . esc_html__( 'Preview what would be sent', 'scroll-craft-ai' ) . '</button></p></form>';
	}

	/**
	 * Operation parameters from the form.
	 *
	 * @param array<string,mixed> $post POST data.
	 * @return array{0:string,1:array<string,mixed>}
	 */
	private static function params( array $post ): array {
		$op   = isset( $post['operation'] ) && is_string( $post['operation'] ) ? $post['operation'] : '';
		$text = isset( $post['text'] ) && is_string( $post['text'] ) ? $post['text'] : '';
		$p    = array(
			'scene_id' => isset( $post['scene_id'] ) && is_numeric( $post['scene_id'] ) ? (int) $post['scene_id'] : 0,
			'apply'    => ! empty( $post['apply'] ),
		);
		if ( 'edit_scene' === $op ) {
			$p['instruction'] = $text;
		} elseif ( 'suggest_animation' === $op ) {
			$p['goal'] = $text;
		} else {
			$p['brief'] = $text;
		}
		return array( $op, $p );
	}

	/**
	 * Step 1.
	 *
	 * @param array<string,mixed> $post POST data.
	 */
	private static function handle_preview( array $post ): string {
		list( $op, $p ) = self::params( $post );
		$r              = Service::instance()->ai_preview( $op, $p );
		if ( empty( $r['ok'] ) ) {
			return self::notice( 'error', (string) ( $r['message'] ?? '' ) ) . self::tool_form();
		}
		$pv = $r['preview'];
		$h  = '<h2>' . esc_html__( 'Review before anything is sent', 'scroll-craft-ai' ) . '</h2>';
		$h .= '<p><strong>' . esc_html__( 'Provider:', 'scroll-craft-ai' ) . '</strong> ' . esc_html( (string) $pv['provider'] ) . '<br><strong>' . esc_html__( 'Destination:', 'scroll-craft-ai' ) . '</strong> ' . esc_html( (string) $pv['destination'] ) . '</p>';
		$h .= '<p>' . esc_html( (string) $pv['what_happens_next'] ) . '</p>';
		$h .= '<p><strong>' . esc_html__( 'Instructions that will be sent', 'scroll-craft-ai' ) . '</strong></p><pre style="white-space:pre-wrap">' . esc_html( (string) $pv['system'] ) . '</pre>';
		$h .= '<p><strong>' . esc_html__( 'Your content that will be sent', 'scroll-craft-ai' ) . '</strong></p><pre style="white-space:pre-wrap">' . esc_html( (string) $pv['user'] ) . '</pre>';
		$h .= '<form method="post" action=""><input type="hidden" name="_wpnonce" value="' . esc_attr( (string) wp_create_nonce( self::NONCE ) ) . '"><input type="hidden" name="sc_ai_action" value="send">';
		foreach ( array(
			'operation' => $op,
			'text'      => isset( $post['text'] ) && is_string( $post['text'] ) ? $post['text'] : '',
			'scene_id'  => (string) $p['scene_id'],
			'apply'     => $p['apply'] ? '1' : '',
			'token'     => (string) $r['authorisation_token'],
		) as $k => $v ) {
			$h .= '<input type="hidden" name="' . esc_attr( $k ) . '" value="' . esc_attr( $v ) . '">';
		}
		$h .= '<p>' . esc_html(
			sprintf(
				/* translators: %d: minutes. */
				__( 'This authorisation works once and expires in %d minutes.', 'scroll-craft-ai' ),
				(int) ( (int) $pv['expires_in'] / 60 )
			)
		) . '</p>';
		return $h . '<p><button type="submit" class="button button-primary">' . esc_html__( 'Send', 'scroll-craft-ai' ) . '</button> <a class="button" href="">' . esc_html__( 'Cancel (nothing is sent)', 'scroll-craft-ai' ) . '</a></p></form>';
	}

	/**
	 * Step 2.
	 *
	 * @param array<string,mixed> $post POST data.
	 */
	private static function handle_send( array $post ): string {
		list( $op, $p ) = self::params( $post );
		$token          = isset( $post['token'] ) && is_string( $post['token'] ) ? $post['token'] : '';
		$r              = Service::instance()->ai_run( $op, $p, $token );
		if ( empty( $r['ok'] ) ) {
			return self::notice( 'error', (string) ( $r['message'] ?? '' ) ) . self::tool_form();
		}
		$h = '<h2>' . esc_html__( 'Result', 'scroll-craft-ai' ) . '</h2>';
		if ( '' !== (string) $r['summary'] ) {
			$h .= '<p>' . esc_html( (string) $r['summary'] ) . '</p>';
		}
		if ( is_array( $r['saved'] ) ) {
			$h .= self::notice( 'success', sprintf( /* translators: 1: kind, 2: ID. */ __( 'Saved (%1$s %2$s). Scenes are saved as drafts.', 'scroll-craft-ai' ), (string) $r['saved']['type'], (string) $r['saved']['id'] ) );
		} else {
			$h .= '<p>' . esc_html__( 'Nothing was saved. This is the checked proposal:', 'scroll-craft-ai' ) . '</p>';
		}
		return $h . '<pre style="white-space:pre-wrap">' . esc_html( (string) wp_json_encode( $r['scene'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) ) . '</pre>' . self::tool_form();
	}
}
