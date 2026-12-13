<?php
/**
 * The Scroll Craft Library page: presets, import and export, with no JavaScript needed.
 *
 * Every action is a normal form post to admin-post.php with a nonce
 * (check_admin_referer) and a capability check. Messages shown after an action are
 * fixed strings chosen by a short code, or an escaped error list kept for one
 * page view in a per-user transient, so nothing the request carries is echoed back.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Admin screen and action handlers.
 */
final class Admin {

	public const PAGE = 'scroll-craft-library';

	/**
	 * Hook the screen and its handlers.
	 */
	public static function init(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ) );
		foreach ( array( 'use_preset', 'save_preset', 'rename_preset', 'duplicate_preset', 'delete_preset', 'import', 'export_json', 'export_html' ) as $action ) {
			add_action( 'admin_post_scroll_craft_' . $action, array( self::class, 'handle_' . $action ) );
		}
		add_filter( 'post_row_actions', array( self::class, 'row_actions' ), 10, 2 );
	}

	/**
	 * Add the Library page under the Scroll Craft menu.
	 */
	public static function menu(): void {
		add_submenu_page(
			'edit.php?post_type=' . Scenes::POST_TYPE,
			__( 'Scroll Craft library', 'scroll-craft-wp' ),
			__( 'Library', 'scroll-craft-wp' ),
			'edit_posts',
			self::PAGE,
			array( self::class, 'render' )
		);
	}

	/**
	 * URL of the page.
	 *
	 * @param array<string,string> $args Extra query arguments.
	 */
	public static function page_url( array $args = array() ): string {
		return add_query_arg( $args, admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE . '&page=' . self::PAGE ) );
	}

	/**
	 * A form action URL with its nonce.
	 *
	 * @param string $action      Action name without the prefix.
	 * @param string $extra_attrs Extra attributes for the form tag (already escaped by the caller).
	 */
	private static function form_open( string $action, string $extra_attrs = '' ): string {
		return '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" ' . $extra_attrs . '>' .
			'<input type="hidden" name="action" value="scroll_craft_' . esc_attr( $action ) . '">' .
			wp_nonce_field( 'scroll_craft_' . $action, '_wpnonce', true, false );
	}

	/**
	 * Row actions on the scene list.
	 *
	 * @param array<string,string> $actions Actions.
	 * @param \WP_Post             $post    Post.
	 * @return array<string,string>
	 */
	public static function row_actions( array $actions, \WP_Post $post ): array {
		if ( Scenes::POST_TYPE !== $post->post_type || ! current_user_can( 'edit_post', $post->ID ) ) {
			return $actions;
		}
		foreach ( array(
			'export_json' => __( 'Export JSON', 'scroll-craft-wp' ),
			'export_html' => __( 'Export HTML', 'scroll-craft-wp' ),
		) as $k => $label ) {
			$url                   = wp_nonce_url( admin_url( 'admin-post.php?action=scroll_craft_' . $k . '&scene=' . $post->ID ), 'scroll_craft_' . $k . '_' . $post->ID );
			$actions[ 'sc_' . $k ] = '<a href="' . esc_url( $url ) . '">' . esc_html( $label ) . '</a>';
		}
		return $actions;
	}

	// ----------------------------------------------------------------- messages.

	/**
	 * Fixed messages by code.
	 *
	 * @return array<string,string>
	 */
	private static function messages(): array {
		return array(
			'preset_saved'   => __( 'Preset saved.', 'scroll-craft-wp' ),
			'preset_renamed' => __( 'Preset renamed.', 'scroll-craft-wp' ),
			'preset_copied'  => __( 'Preset duplicated. You can rename it below.', 'scroll-craft-wp' ),
			'preset_deleted' => __( 'Preset deleted.', 'scroll-craft-wp' ),
			'imported'       => __( 'Scene imported as a draft. Nothing existing was changed.', 'scroll-craft-wp' ),
			'failed'         => __( 'That did not work. Nothing was changed.', 'scroll-craft-wp' ),
		);
	}

	/**
	 * Remember errors to show once on the next page view.
	 *
	 * @param array<int,array{path:string,code:string,message:string}> $errors Errors.
	 */
	private static function remember_errors( array $errors ): void {
		set_transient( 'scroll_craft_errors_' . get_current_user_id(), array_slice( $errors, 0, 20 ), 5 * MINUTE_IN_SECONDS );
	}

	/**
	 * Redirect back to the page with a message code.
	 *
	 * @param string $code Message code.
	 */
	private static function back( string $code ): void {
		wp_safe_redirect( self::page_url( array( 'sc_msg' => $code ) ) );
		exit;
	}

	/**
	 * Common checks for every handler.
	 *
	 * @param string $action Action name.
	 */
	private static function guard( string $action ): void {
		check_admin_referer( 'scroll_craft_' . $action );
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'You are not allowed to do that.', 'scroll-craft-wp' ), '', array( 'response' => 403 ) );
		}
	}

	/**
	 * Posted text field.
	 *
	 * @param string $key Field name.
	 */
	private static function field( string $key ): string {
		// Nonce checked in guard(); this only reads a text value that is cleaned again on save.
		return isset( $_POST[ $key ] ) ? sanitize_text_field( wp_unslash( (string) $_POST[ $key ] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing
	}

	// ----------------------------------------------------------------- handlers.

	/**
	 * Create a draft scene from a preset and open it in the editor.
	 */
	public static function handle_use_preset(): void {
		self::guard( 'use_preset' );
		$preset = Presets::find( self::field( 'preset' ) );
		if ( null === $preset ) {
			self::back( 'failed' );
		}
		$r = Scene::validate( $preset['scene'] );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			self::back( 'failed' );
		}
		$scene = $r['scene'];
		$id    = Library::create_scene_post( (string) $preset['name'], Scene::to_input( $scene ) );
		if ( false === $id ) {
			self::back( 'failed' );
		}
		if ( ! empty( $preset['needs'] ) ) {
			update_post_meta( $id, '_sc_needs', $preset['needs'] );
		}
		wp_safe_redirect( (string) get_edit_post_link( $id, 'raw' ) );
		exit;
	}

	/**
	 * Save an existing scene post as a user preset.
	 */
	public static function handle_save_preset(): void {
		self::guard( 'save_preset' );
		$scene_id = absint( self::field( 'scene' ) );
		$r        = Library::scene_from_post( $scene_id );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			self::remember_errors( $r['errors'] );
			self::back( 'failed' );
		}
		$scene = $r['scene'];
		$res   = Presets::create( '' !== self::field( 'name' ) ? self::field( 'name' ) : $r['title'], self::field( 'description' ), Scene::to_input( $scene ) );
		if ( ! $res['ok'] ) {
			self::remember_errors( $res['errors'] );
			self::back( 'failed' );
		}
		self::back( 'preset_saved' );
	}

	/**
	 * Rename a user preset.
	 */
	public static function handle_rename_preset(): void {
		self::guard( 'rename_preset' );
		$pid = Presets::user_post_id( self::field( 'preset' ) );
		if ( ! $pid || ! current_user_can( 'edit_post', $pid ) ) {
			self::back( 'failed' );
		}
		$res = Presets::update( $pid, self::field( 'name' ), self::field( 'description' ), null );
		if ( ! $res['ok'] ) {
			self::remember_errors( $res['errors'] );
			self::back( 'failed' );
		}
		self::back( 'preset_renamed' );
	}

	/**
	 * Duplicate a preset.
	 */
	public static function handle_duplicate_preset(): void {
		self::guard( 'duplicate_preset' );
		$res = Presets::duplicate( self::field( 'preset' ) );
		self::back( $res['ok'] ? 'preset_copied' : 'failed' );
	}

	/**
	 * Delete a user preset.
	 */
	public static function handle_delete_preset(): void {
		self::guard( 'delete_preset' );
		$pid = Presets::user_post_id( self::field( 'preset' ) );
		if ( ! $pid || ! current_user_can( 'delete_post', $pid ) || Presets::POST_TYPE !== get_post_type( $pid ) ) {
			self::back( 'failed' );
		}
		wp_delete_post( $pid, true );
		self::back( 'preset_deleted' );
	}

	/**
	 * Import a scene file (upload or pasted text) into a new draft scene.
	 */
	public static function handle_import(): void {
		self::guard( 'import' );
		$json = '';
		// Nonce verified in guard(). The upload is read in place and never moved or executed.
		$file = isset( $_FILES['scene_file'] ) && is_array( $_FILES['scene_file'] ) ? $_FILES['scene_file'] : array(); // phpcs:ignore WordPress.Security.NonceVerification.Missing, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		if ( ! empty( $file['tmp_name'] ) && is_string( $file['tmp_name'] ) && UPLOAD_ERR_OK === ( $file['error'] ?? UPLOAD_ERR_NO_FILE ) && is_uploaded_file( $file['tmp_name'] ) ) {
			$name = isset( $file['name'] ) && is_string( $file['name'] ) ? $file['name'] : '';
			if ( 'json' !== strtolower( pathinfo( $name, PATHINFO_EXTENSION ) ) || (int) ( $file['size'] ?? 0 ) > Scene_Exchange::MAX_BYTES ) {
				self::remember_errors(
					array(
						array(
							'path'    => '',
							'code'    => 'format',
							'message' => __( 'Choose a .json scene file exported from Scroll Craft (up to 100 KB).', 'scroll-craft-wp' ),
						),
					)
				);
				self::back( 'failed' );
			}
			$data = file_get_contents( $file['tmp_name'], false, null, 0, Scene_Exchange::MAX_BYTES + 1 ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- reading the just-uploaded temporary file.
			$json = false === $data ? '' : $data;
		} elseif ( isset( $_POST['scene_json'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Missing
			$json = substr( wp_unslash( (string) $_POST['scene_json'] ), 0, Scene_Exchange::MAX_BYTES + 1 ); // phpcs:ignore WordPress.Security.NonceVerification.Missing, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- validated as JSON by Scene_Exchange::parse().
		}
		if ( '' === trim( $json ) ) {
			self::remember_errors(
				array(
					array(
						'path'    => '',
						'code'    => 'required',
						'message' => __( 'Choose a file or paste the contents of one.', 'scroll-craft-wp' ),
					),
				)
			);
			self::back( 'failed' );
		}
		$res = Library::import( $json );
		if ( ! $res['ok'] ) {
			self::remember_errors( $res['errors'] );
			self::back( 'failed' );
		}
		wp_safe_redirect( (string) get_edit_post_link( (int) ( $res['id'] ?? 0 ), 'raw' ) );
		exit;
	}

	/**
	 * Download a scene as JSON.
	 */
	public static function handle_export_json(): void {
		$id = isset( $_GET['scene'] ) ? absint( wp_unslash( $_GET['scene'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- verified on the next line.
		check_admin_referer( 'scroll_craft_export_json_' . $id );
		$r = Library::scene_from_post( $id );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			wp_die( esc_html__( 'That scene cannot be exported.', 'scroll-craft-wp' ), '', array( 'response' => 400 ) );
		}
		$name = '' !== $r['title'] ? $r['title'] : 'Scroll Craft scene';
		self::download( Library::download_name( $name, 'json' ), 'application/json', Scene_Exchange::to_json( Library::export_envelope( $r['scene'], $name ) ) );
	}

	/**
	 * Download a scene as a standalone HTML page.
	 */
	public static function handle_export_html(): void {
		$id = isset( $_GET['scene'] ) ? absint( wp_unslash( $_GET['scene'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- verified on the next line.
		check_admin_referer( 'scroll_craft_export_html_' . $id );
		$r = Library::scene_from_post( $id );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			wp_die( esc_html__( 'That scene cannot be exported.', 'scroll-craft-wp' ), '', array( 'response' => 400 ) );
		}
		$name = '' !== $r['title'] ? $r['title'] : 'Scroll Craft scene';
		$out  = Library::html_export( $r['scene'], $name );
		self::download( Library::download_name( $name, 'html' ), 'text/html', $out['html'] );
	}

	/**
	 * Send a file download and stop.
	 *
	 * @param string $filename Download name.
	 * @param string $type     Content type.
	 * @param string $body     Body.
	 */
	private static function download( string $filename, string $type, string $body ): void {
		nocache_headers();
		header( 'Content-Type: ' . $type . '; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="' . $filename . '"' );
		header( 'X-Content-Type-Options: nosniff' );
		header( "Content-Security-Policy: default-src 'none'; sandbox" );
		echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- a file download, not a page: JSON or an HTML document built from escaped values, served as an attachment with a sandboxing CSP.
		exit;
	}

	// -------------------------------------------------------------------- page.

	/**
	 * Allowed markup for the generated thumbnails.
	 *
	 * @return array<string,array<string,bool>>
	 */
	private static function svg_tags(): array {
		return array(
			'svg'  => array(
				'xmlns'       => true,
				'viewbox'     => true,
				'role'        => true,
				'aria-hidden' => true,
				'focusable'   => true,
			),
			'rect' => array(
				'x'            => true,
				'y'            => true,
				'width'        => true,
				'height'       => true,
				'rx'           => true,
				'fill'         => true,
				'fill-opacity' => true,
			),
		);
	}

	/**
	 * Print one preset card.
	 *
	 * @param array<string,mixed> $p Preset summary.
	 */
	private static function card( array $p ): void {
		echo '<li class="scroll-craft-lib__card"><div class="scroll-craft-lib__thumb">' . wp_kses( (string) $p['thumbnail'], self::svg_tags() ) . '</div>';
		echo '<h3>' . esc_html( (string) $p['name'] ) . '</h3><p>' . esc_html( (string) $p['description'] ) . '</p>';
		/* translators: %d: number of text pieces. */
		echo '<p class="description">' . esc_html( sprintf( _n( '%d text piece', '%d text pieces', (int) $p['layers'], 'scroll-craft-wp' ), (int) $p['layers'] ) ) . '</p>';
		if ( ! empty( $p['needs'] ) ) {
			echo '<p class="description">' . esc_html__( 'You will add:', 'scroll-craft-wp' ) . ' ';
			echo esc_html( implode( '; ', array_map( static fn( $n ) => (string) $n['label'], $p['needs'] ) ) ) . '</p>';
		}
		echo self::form_open( 'use_preset' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.
		echo '<input type="hidden" name="preset" value="' . esc_attr( (string) $p['id'] ) . '">';
		echo '<button class="button button-primary" type="submit">' . esc_html__( 'Use this preset', 'scroll-craft-wp' ) . '</button> ';
		echo '</form>';
		if ( empty( $p['builtin'] ) ) {
			echo self::form_open( 'rename_preset', 'class="scroll-craft-lib__rename"' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			echo '<input type="hidden" name="preset" value="' . esc_attr( (string) $p['id'] ) . '">';
			echo '<label>' . esc_html__( 'Name', 'scroll-craft-wp' ) . ' <input type="text" name="name" value="' . esc_attr( (string) $p['name'] ) . '" maxlength="120"></label> ';
			echo '<input type="hidden" name="description" value="' . esc_attr( (string) $p['description'] ) . '">';
			echo '<button class="button" type="submit">' . esc_html__( 'Rename', 'scroll-craft-wp' ) . '</button></form>';
			echo self::form_open( 'delete_preset' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			echo '<input type="hidden" name="preset" value="' . esc_attr( (string) $p['id'] ) . '">';
			echo '<button class="button-link-delete" type="submit">' . esc_html__( 'Delete', 'scroll-craft-wp' ) . '</button></form>';
		}
		echo self::form_open( 'duplicate_preset' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		echo '<input type="hidden" name="preset" value="' . esc_attr( (string) $p['id'] ) . '">';
		echo '<button class="button-link" type="submit">' . esc_html__( 'Duplicate', 'scroll-craft-wp' ) . '</button></form>';
		echo '</li>';
	}

	/**
	 * Print the page.
	 */
	public static function render(): void {
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'You are not allowed to see this page.', 'scroll-craft-wp' ), '', array( 'response' => 403 ) );
		}
		echo '<div class="wrap scroll-craft-lib"><h1>' . esc_html__( 'Scroll Craft library', 'scroll-craft-wp' ) . '</h1>';
		echo '<style>.scroll-craft-lib__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px;list-style:none;margin:0;padding:0}.scroll-craft-lib__card{background:#fff;border:1px solid #c3c4c7;border-radius:6px;padding:12px}.scroll-craft-lib__thumb svg{width:100%;height:auto;display:block}.scroll-craft-lib__card form{display:inline-block;margin:4px 6px 0 0}.scroll-craft-lib textarea{width:100%;max-width:640px}</style>';

		// A short code from the redirect picks a fixed message; nothing from the request is echoed.
		$code = isset( $_GET['sc_msg'] ) ? sanitize_key( wp_unslash( $_GET['sc_msg'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only message selector.
		$msgs = self::messages();
		if ( isset( $msgs[ $code ] ) ) {
			echo '<div class="notice ' . ( 'failed' === $code ? 'notice-error' : 'notice-success' ) . '"><p>' . esc_html( $msgs[ $code ] ) . '</p>';
			$key  = 'scroll_craft_errors_' . get_current_user_id();
			$errs = get_transient( $key );
			if ( 'failed' === $code && is_array( $errs ) ) {
				delete_transient( $key );
				echo '<ul>';
				foreach ( $errs as $e ) {
					echo '<li>' . ( '' !== (string) $e['path'] ? '<code>' . esc_html( (string) $e['path'] ) . '</code> ' : '' ) . esc_html( (string) $e['message'] ) . '</li>';
				}
				echo '</ul>';
			}
			echo '</div>';
		}

		echo '<h2>' . esc_html__( 'Start from a preset', 'scroll-craft-wp' ) . '</h2>';
		echo '<p>' . esc_html__( 'Pick one, change the words and pictures, and publish. You do not need to know anything about animation.', 'scroll-craft-wp' ) . '</p>';
		echo '<ul class="scroll-craft-lib__grid">';
		foreach ( Presets::builtin() as $p ) {
			self::card( Presets::summary( $p ) );
		}
		echo '</ul>';

		echo '<h2>' . esc_html__( 'Your presets', 'scroll-craft-wp' ) . '</h2>';
		$mine = Presets::user_presets();
		if ( ! $mine ) {
			echo '<p>' . esc_html__( 'You have not saved any presets yet. Save one from the Scroll Craft block or Elementor widget ("Save as my preset"), or duplicate a built-in preset above.', 'scroll-craft-wp' ) . '</p>';
		} else {
			echo '<ul class="scroll-craft-lib__grid">';
			foreach ( $mine as $p ) {
				self::card( $p );
			}
			echo '</ul>';
		}

		echo '<h2>' . esc_html__( 'Import a scene', 'scroll-craft-wp' ) . '</h2>';
		echo '<p>' . esc_html__( 'Import a .json scene exported from Scroll Craft on this or another site. It becomes a new draft scene; nothing existing is changed. Pictures and videos are not included: choose your own after importing.', 'scroll-craft-wp' ) . '</p>';
		echo self::form_open( 'import', 'enctype="multipart/form-data"' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		echo '<p><label>' . esc_html__( 'Scene file', 'scroll-craft-wp' ) . ' <input type="file" name="scene_file" accept=".json,application/json"></label></p>';
		echo '<p><label>' . esc_html__( 'Or paste the file contents', 'scroll-craft-wp' ) . '<br><textarea name="scene_json" rows="5" maxlength="100000"></textarea></label></p>';
		echo '<p><button class="button button-primary" type="submit">' . esc_html__( 'Import', 'scroll-craft-wp' ) . '</button></p></form>';

		echo '<h2>' . esc_html__( 'Export a scene', 'scroll-craft-wp' ) . '</h2>';
		echo '<p>' . esc_html__( 'Use "Export JSON" or "Export HTML" under any scene in the Scroll Craft list. JSON can be imported on another site. HTML is a standalone page that needs no WordPress.', 'scroll-craft-wp' ) . '</p>';
		echo '<p><a class="button" href="' . esc_url( admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE ) ) . '">' . esc_html__( 'Go to my scenes', 'scroll-craft-wp' ) . '</a></p>';
		echo '</div>';
	}
}
