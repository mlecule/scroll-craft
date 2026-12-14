<?php
/**
 * "Start here": a first-run guide, a self-check that explains compatibility problems in plain words, and a one-click demo page.
 *
 * Read-only apart from the demo page, which is created as a DRAFT through a nonce-protected admin-post action. The checks
 * make no network request and read only WordPress, plugin and option data already in memory.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Start-here screen.
 */
final class Welcome {

	public const PAGE = 'scroll-craft-start';

	/**
	 * Presets used by the demo page, in order. Each is an original built-in preset (colour backgrounds and text only).
	 */
	public const DEMO_PRESETS = array( 'hero-with-actions', 'pinned-storytelling', 'typographic-poster', 'sequential-chapters', 'horizontal-journey', 'impact-call-to-action' );

	/**
	 * Hook the screen and the demo action.
	 */
	public static function init(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ), 9 );
		add_action( 'admin_post_scroll_craft_demo_page', array( self::class, 'handle_demo_page' ) );
	}

	/**
	 * Add the page under the Scroll Craft menu.
	 */
	public static function menu(): void {
		add_submenu_page(
			'edit.php?post_type=' . Scenes::POST_TYPE,
			__( 'Start here', 'scroll-craft-wp' ),
			__( 'Start here', 'scroll-craft-wp' ),
			'edit_posts',
			self::PAGE,
			array( self::class, 'render' )
		);
	}

	/**
	 * Plugins that change how scripts and styles are delivered, by folder name (informational only).
	 *
	 * @return array<string,string>
	 */
	public static function optimiser_plugins(): array {
		return array(
			'autoptimize'             => 'Autoptimize',
			'wp-rocket'               => 'WP Rocket',
			'w3-total-cache'          => 'W3 Total Cache',
			'litespeed-cache'         => 'LiteSpeed Cache',
			'wp-super-cache'          => 'WP Super Cache',
			'wp-fastest-cache'        => 'WP Fastest Cache',
			'sg-cachepress'           => 'SG Optimizer',
			'hummingbird-performance' => 'Hummingbird',
			'perfmatters'             => 'Perfmatters',
			'wp-optimize'             => 'WP-Optimize',
		);
	}

	/**
	 * The self-check. Pure data (no output) so it can be tested.
	 *
	 * @param array<int,string> $active_plugins Active plugin basenames (default: the site's).
	 * @return array<int,array{status:string,label:string,detail:string}> status is ok, info or warn.
	 */
	public static function checks( ?array $active_plugins = null ): array {
		$rows = array();
		$add  = static function ( string $status, string $label, string $detail ) use ( &$rows ): void {
			$rows[] = array(
				'status' => $status,
				'label'  => $label,
				'detail' => $detail,
			);
		};
		global $wp_version;
		$add( 'ok', __( 'PHP and WordPress versions', 'scroll-craft-wp' ), sprintf( /* translators: 1: PHP version 2: WordPress version */ __( 'PHP %1$s and WordPress %2$s meet the requirements (PHP 8.2 and WordPress 6.6 or newer).', 'scroll-craft-wp' ), PHP_VERSION, (string) $wp_version ) );

		$engine = SCROLL_CRAFT_WP_DIR . 'assets/engine/scrollcraft.js';
		if ( is_readable( $engine ) ) {
			$add( 'ok', __( 'Animation engine', 'scroll-craft-wp' ), __( 'The animation engine file is present. It is loaded only on pages that contain a Scroll Craft section.', 'scroll-craft-wp' ) );
		} else {
			$add( 'warn', __( 'Animation engine', 'scroll-craft-wp' ), __( 'The animation engine file is missing, so sections will show their text without animation. Reinstall the plugin from its ZIP.', 'scroll-craft-wp' ) );
		}

		if ( defined( 'ELEMENTOR_VERSION' ) ) {
			$method = (string) get_option( 'elementor_css_print_method', 'external' );
			$add( 'ok', __( 'Elementor', 'scroll-craft-wp' ), sprintf( /* translators: %s: Elementor version */ __( 'Elementor %s is active, so the "Scroll Craft Section" widget is available in the editor.', 'scroll-craft-wp' ), (string) ELEMENTOR_VERSION ) );
			$add( 'info', __( 'Elementor CSS loading', 'scroll-craft-wp' ), 'internal' === $method ? __( 'Elementor prints its CSS inside the page (internal). Scroll Craft works either way.', 'scroll-craft-wp' ) : __( 'Elementor loads its CSS as a separate file (external). Scroll Craft works either way.', 'scroll-craft-wp' ) );
		} else {
			$add( 'info', __( 'Elementor', 'scroll-craft-wp' ), __( 'Elementor is not active. That is fine: use the "Scroll Craft Section" block in the block editor, or a saved scene with a shortcode.', 'scroll-craft-wp' ) );
		}

		$active = $active_plugins ?? (array) get_option( 'active_plugins', array() );
		$found  = array();
		foreach ( self::optimiser_plugins() as $folder => $label ) {
			foreach ( $active as $basename ) {
				if ( 0 === strpos( (string) $basename, $folder . '/' ) ) {
					$found[] = $label;
				}
			}
		}
		if ( array() !== $found ) {
			$add(
				'info',
				__( 'Caching or optimisation plugin', 'scroll-craft-wp' ),
				sprintf( /* translators: %s: plugin names */ __( 'Detected: %s. If a section shows text but does not animate after you publish, clear that plugin\'s cache first. If it still does not animate, turn off script combining or delaying for this page and test again.', 'scroll-craft-wp' ), implode( ', ', array_unique( $found ) ) )
			);
		} else {
			$add( 'ok', __( 'Caching or optimisation plugin', 'scroll-craft-wp' ), __( 'None of the common caching or script-optimising plugins was detected.', 'scroll-craft-wp' ) );
		}

		$add( 'ok', __( 'Outside services', 'scroll-craft-wp' ), __( 'Scroll Craft itself makes no outside requests and has no AI features.', 'scroll-craft-wp' ) );

		$add( 'info', __( 'If the animation does not stay pinned', 'scroll-craft-wp' ), __( 'Some themes or page builders hide overflow on a parent container, which stops the page from pinning a section while it plays. Editors who view the page see a short notice naming the container; set its overflow to "visible".', 'scroll-craft-wp' ) );
		$add( 'info', __( 'Visitors who prefer less motion', 'scroll-craft-wp' ), __( 'Visitors whose device asks for reduced motion see the finished layout with no movement, and every section offers a "Pause animations" button.', 'scroll-craft-wp' ) );
		return $rows;
	}

	/**
	 * Render the page.
	 */
	public static function render(): void {
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'You are not allowed to see this page.', 'scroll-craft-wp' ), '', array( 'response' => 403 ) );
		}
		$icons = array(
			'ok'   => __( 'OK', 'scroll-craft-wp' ),
			'info' => __( 'Good to know', 'scroll-craft-wp' ),
			'warn' => __( 'Needs attention', 'scroll-craft-wp' ),
		);
		echo '<div class="wrap"><h1>' . esc_html__( 'Scroll Craft: start here', 'scroll-craft-wp' ) . '</h1>';
		if ( isset( $_GET['sc_msg'] ) && 'demo_failed' === sanitize_key( wp_unslash( (string) $_GET['sc_msg'] ) ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- selects a fixed message only.
			echo '<div class="notice notice-error"><p>' . esc_html__( 'The demo page could not be created. Nothing was changed.', 'scroll-craft-wp' ) . '</p></div>';
		}
		echo '<p>' . esc_html__( 'A Scroll Craft section is a full-screen part of a page whose text and background move as the visitor scrolls. You build it with plain controls. No code is needed.', 'scroll-craft-wp' ) . '</p>';

		echo '<h2>' . esc_html__( 'Your first section in four steps', 'scroll-craft-wp' ) . '</h2><ol>';
		echo '<li>' . wp_kses_post( sprintf( /* translators: %s: link to the page list */ __( 'Open a page (or %s) and add the block <strong>Scroll Craft Section</strong>. In Elementor, search the widgets for <strong>Scroll Craft</strong>.', 'scroll-craft-wp' ), '<a href="' . esc_url( admin_url( 'post-new.php?post_type=page' ) ) . '">' . esc_html__( 'start a new one', 'scroll-craft-wp' ) . '</a>' ) ) . '</li>';
		echo '<li>' . wp_kses_post( __( 'Pick a <strong>preset</strong> (a ready-made animation), then change the words. Add a picture or video from your Media Library if you like.', 'scroll-craft-wp' ) ) . '</li>';
		echo '<li>' . wp_kses_post( __( 'Open the <strong>timeline</strong> to decide when each piece appears. You can drag the bars, or use the number boxes and arrow keys.', 'scroll-craft-wp' ) ) . '</li>';
		echo '<li>' . wp_kses_post( __( 'Check <strong>Desktop, Tablet and Mobile</strong> in the preview, then publish. Save a section you like as a <strong>scene</strong> to reuse it with a shortcode.', 'scroll-craft-wp' ) ) . '</li></ol>';

		echo '<h2>' . esc_html__( 'Try it now', 'scroll-craft-wp' ) . '</h2>';
		echo '<p>' . esc_html__( 'Create a draft page that shows six of the built-in animations one after another. It is saved as a draft, so nothing goes live. You can delete it afterwards.', 'scroll-craft-wp' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">' .
			'<input type="hidden" name="action" value="scroll_craft_demo_page">' .
			wp_nonce_field( 'scroll_craft_demo_page', '_wpnonce', true, false ) . // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- core-generated, already escaped hidden input.
			'<button type="submit" class="button button-primary"' . ( current_user_can( 'edit_pages' ) ? '' : ' disabled' ) . '>' . esc_html__( 'Create a demo page (draft)', 'scroll-craft-wp' ) . '</button> ' .
			'<a class="button" href="' . esc_url( Admin::page_url() ) . '">' . esc_html__( 'Browse all presets', 'scroll-craft-wp' ) . '</a></form>';

		echo '<h2>' . esc_html__( 'Self-check', 'scroll-craft-wp' ) . '</h2>';
		echo '<p>' . esc_html__( 'This checks your site for the things that most often get in the way. It sends nothing anywhere.', 'scroll-craft-wp' ) . '</p>';
		echo '<table class="widefat striped" style="max-width:60rem"><thead><tr><th scope="col">' . esc_html__( 'Check', 'scroll-craft-wp' ) . '</th><th scope="col">' . esc_html__( 'Result', 'scroll-craft-wp' ) . '</th><th scope="col">' . esc_html__( 'What it means', 'scroll-craft-wp' ) . '</th></tr></thead><tbody>';
		foreach ( self::checks() as $row ) {
			echo '<tr><th scope="row">' . esc_html( $row['label'] ) . '</th><td>' . esc_html( $icons[ $row['status'] ] ?? $row['status'] ) . '</td><td>' . esc_html( $row['detail'] ) . '</td></tr>';
		}
		echo '</tbody></table>';
		echo '<h2>' . esc_html__( 'Good to know', 'scroll-craft-wp' ) . '</h2><ul style="list-style:disc;margin-left:1.5em">';
		echo '<li>' . esc_html__( 'Your text stays real, selectable text. If scripts are off, visitors simply read the page.', 'scroll-craft-wp' ) . '</li>';
		echo '<li>' . esc_html__( 'Deactivating Scroll Craft never deletes your pages or saved scenes.', 'scroll-craft-wp' ) . '</li>';
		echo '<li>' . esc_html__( 'Large background videos make pages slow on phones. Keep them short and compressed, and always add a poster picture.', 'scroll-craft-wp' ) . '</li></ul></div>';
	}

	/**
	 * Create the demo page as a draft and open it in the editor.
	 */
	public static function handle_demo_page(): void {
		check_admin_referer( 'scroll_craft_demo_page' );
		if ( ! current_user_can( 'edit_pages' ) ) {
			wp_die( esc_html__( 'You are not allowed to do that.', 'scroll-craft-wp' ), '', array( 'response' => 403 ) );
		}
		$markup = '';
		foreach ( self::DEMO_PRESETS as $id ) {
			$preset = Presets::builtin_by_id( $id );
			if ( null === $preset ) {
				continue;
			}
			$r = Scene::validate( $preset['scene'] );
			if ( $r['ok'] && null !== $r['scene'] ) {
				$markup .= Library::block_markup( Scene::to_input( $r['scene'] ) ) . "\n\n";
			}
		}
		if ( '' === $markup ) {
			wp_safe_redirect( add_query_arg( 'sc_msg', 'demo_failed', admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE . '&page=' . self::PAGE ) ) );
			exit;
		}
		$id = wp_insert_post(
			wp_slash(
				array(
					'post_type'    => 'page',
					'post_status'  => 'draft',
					'post_title'   => __( 'Scroll Craft demo (draft)', 'scroll-craft-wp' ),
					'post_content' => $markup,
				)
			),
			true
		);
		if ( is_wp_error( $id ) || ! $id ) { // @phpstan-ignore booleanNot.alwaysFalse
			wp_safe_redirect( add_query_arg( 'sc_msg', 'demo_failed', admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE . '&page=' . self::PAGE ) ) );
			exit;
		}
		wp_safe_redirect( (string) get_edit_post_link( (int) $id, 'raw' ) );
		exit;
	}
}
