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
	 * Render the page: what Scroll Craft is, four clear ways to begin, and (folded away) the site check and the demo page.
	 */
	public static function render(): void {
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'You are not allowed to see this page.', 'scroll-craft-wp' ), '', array( 'response' => 403 ) );
		}
		Studio::mark_welcome_seen();
		$icons  = array(
			'ok'   => __( 'OK', 'scroll-craft-wp' ),
			'info' => __( 'Good to know', 'scroll-craft-wp' ),
			'warn' => __( 'Needs attention', 'scroll-craft-wp' ),
		);
		$counts = wp_count_posts( Scenes::POST_TYPE );
		$have   = (int) ( $counts->publish ?? 0 ) + (int) ( $counts->draft ?? 0 ) + (int) ( $counts->private ?? 0 );
		echo '<div class="wrap scroll-craft-welcome"><h1>' . esc_html__( 'Welcome to Scroll Craft', 'scroll-craft-wp' ) . '</h1>';
		if ( isset( $_GET['sc_msg'] ) && 'demo_failed' === sanitize_key( wp_unslash( (string) $_GET['sc_msg'] ) ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- selects a fixed message only.
			echo '<div class="notice notice-error"><p>' . esc_html__( 'The demo page could not be created. Nothing was changed.', 'scroll-craft-wp' ) . '</p></div>';
		}
		echo '<p class="scroll-craft-lede">' . esc_html__( 'Make the text and pictures on your pages move as people scroll: words that fade in, numbers that count up, a video that plays as you scroll. You build it by choosing a template and changing the words. No code and no animation skills needed.', 'scroll-craft-wp' ) . '</p>';
		$cards = array(
			array( 'dashicons-controls-play', __( 'Create your first animation', 'scroll-craft-wp' ), __( 'Pick a template, change the words, and see it move. About two minutes.', 'scroll-craft-wp' ), Studio::url( Studio::PAGE_TEMPLATES ), true ),
			array( 'dashicons-layout', __( 'Explore templates', 'scroll-craft-wp' ), __( 'Look through ready-made openings, numbers, stories, galleries and video scenes, and preview them first.', 'scroll-craft-wp' ), Studio::url( Studio::PAGE_TEMPLATES ), false ),
			array( 'dashicons-images-alt2', __( 'My scenes', 'scroll-craft-wp' ), $have > 0 ? sprintf( /* translators: %d: number of scenes */ _n( 'Open the %d scene you have made.', 'Open the %d scenes you have made.', $have, 'scroll-craft-wp' ), $have ) : __( 'The scenes you make will be listed here. You have none yet.', 'scroll-craft-wp' ), admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE ), false ),
			array( 'dashicons-welcome-learn-more', __( 'Learn Scroll Craft', 'scroll-craft-wp' ), __( 'Five short lessons and a list of the words we use. Come back any time.', 'scroll-craft-wp' ), Studio::url( Studio::PAGE_LEARN ), false ),
		);
		echo '<ul class="scroll-craft-choices">';
		foreach ( $cards as $card ) {
			echo '<li class="scroll-craft-choice"><a class="scroll-craft-choice__link' . ( $card[4] ? ' is-primary' : '' ) . '" href="' . esc_url( $card[3] ) . '"><span class="dashicons ' . esc_attr( $card[0] ) . '" aria-hidden="true"></span><strong>' . esc_html( $card[1] ) . '</strong><span>' . esc_html( $card[2] ) . '</span></a></li>';
		}
		echo '</ul>';
		echo '<p class="description">' . esc_html__( 'You can come back to this page any time from Scroll Craft, Start here. A scene stays invisible to visitors until you publish it.', 'scroll-craft-wp' ) . '</p>';

		echo '<details class="scroll-craft-fold"><summary>' . esc_html__( 'See it first: create a demo page', 'scroll-craft-wp' ) . '</summary>';
		echo '<p>' . esc_html__( 'Create a draft page that shows six of the built-in animations one after another. It is saved as a draft, so nothing goes live. You can delete it afterwards.', 'scroll-craft-wp' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">' .
			'<input type="hidden" name="action" value="scroll_craft_demo_page">' .
			wp_nonce_field( 'scroll_craft_demo_page', '_wpnonce', true, false ) . // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- core-generated, already escaped hidden input.
			'<button type="submit" class="button button-primary"' . ( current_user_can( 'edit_pages' ) ? '' : ' disabled' ) . '>' . esc_html__( 'Create a demo page (draft)', 'scroll-craft-wp' ) . '</button></form></details>';

		echo '<details class="scroll-craft-fold"><summary>' . esc_html__( 'Check my website', 'scroll-craft-wp' ) . '</summary>';
		echo '<p>' . esc_html__( 'This checks your site for the things that most often get in the way. It sends nothing anywhere.', 'scroll-craft-wp' ) . '</p>';
		echo '<table class="widefat striped" style="max-width:60rem"><thead><tr><th scope="col">' . esc_html__( 'Check', 'scroll-craft-wp' ) . '</th><th scope="col">' . esc_html__( 'Result', 'scroll-craft-wp' ) . '</th><th scope="col">' . esc_html__( 'What it means', 'scroll-craft-wp' ) . '</th></tr></thead><tbody>';
		foreach ( self::checks() as $row ) {
			echo '<tr><th scope="row">' . esc_html( $row['label'] ) . '</th><td>' . esc_html( $icons[ $row['status'] ] ?? $row['status'] ) . '</td><td>' . esc_html( $row['detail'] ) . '</td></tr>';
		}
		echo '</tbody></table></details>';

		echo '<details class="scroll-craft-fold"><summary>' . esc_html__( 'Good to know', 'scroll-craft-wp' ) . '</summary><ul style="list-style:disc;margin-left:1.5em">';
		echo '<li>' . esc_html__( 'Your text stays real, selectable text. If scripts are off, visitors simply read the page.', 'scroll-craft-wp' ) . '</li>';
		echo '<li>' . esc_html__( 'Deactivating Scroll Craft never deletes your pages or saved scenes.', 'scroll-craft-wp' ) . '</li>';
		echo '<li>' . esc_html__( 'Large background videos make pages slow on phones. Keep them short and compressed, and always add a poster picture.', 'scroll-craft-wp' ) . '</li></ul></details></div>';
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
