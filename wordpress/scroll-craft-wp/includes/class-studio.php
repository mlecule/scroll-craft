<?php
/**
 * The guided experience around scenes: the template gallery ("Create a scene"), the Scene Studio (a dedicated editing
 * workspace), the Learn page, a friendlier scene list and the one-time first-run path.
 *
 * Nothing here adds a second scene format or a second editor engine. A scene is still a `scroll_craft_scene` post that
 * holds one `scroll-craft/section` block; the Studio edits it with the same editing code as the block (the block's
 * script exposes it as window.ScrollCraftParts), so a scene made in the Studio opens in the block editor, Elementor
 * and the shortcode unchanged, and the reverse.
 *
 * Every state-changing action is a nonce-checked admin-post form or a REST call that requires edit permission.
 * Pages here print only escaped values and fixed strings.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Gallery, Studio, Learn and the scene list.
 */
final class Studio {

	public const PAGE_STUDIO    = 'scroll-craft-studio';
	public const PAGE_TEMPLATES = 'scroll-craft-templates';
	public const PAGE_LEARN     = 'scroll-craft-learn';
	public const SCRIPT         = 'scroll-craft-wp-studio';
	public const ADMIN_SCRIPT   = 'scroll-craft-wp-admin';
	public const MODE_META      = 'scroll_craft_studio_mode';
	public const SEEN_META      = 'scroll_craft_welcome_seen';
	public const REDIRECT       = 'scroll_craft_wp_first_run';

	/**
	 * Hook everything.
	 */
	public static function init(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ), 20 );
		add_action( 'admin_head', array( self::class, 'hide_studio_from_menu' ) );
		add_action( 'admin_init', array( self::class, 'maybe_first_run_redirect' ) );
		add_action( 'load-post-new.php', array( self::class, 'redirect_add_new' ) );
		add_action( 'admin_post_scroll_craft_create_scene', array( self::class, 'handle_create' ) );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue' ) );
		add_action( 'rest_api_init', array( self::class, 'routes' ) );
		add_filter( 'admin_body_class', array( self::class, 'body_class' ) );
		add_filter( 'get_edit_post_link', array( self::class, 'edit_link_in_list' ), 10, 3 );
		add_filter( 'post_row_actions', array( self::class, 'row_actions' ), 20, 2 );
		add_filter( 'manage_' . Scenes::POST_TYPE . '_posts_columns', array( self::class, 'columns' ), 20 );
		// The Studio's column shows the shortcode with a Copy button, so the plain one printed by Scenes is dropped (both use the same key).
		add_action(
			'load-edit.php',
			static function () {
				remove_action( 'manage_' . Scenes::POST_TYPE . '_posts_custom_column', array( Scenes::class, 'column' ), 10 );
			}
		);
		add_action( 'manage_' . Scenes::POST_TYPE . '_posts_custom_column', array( self::class, 'column' ), 20, 2 );
		add_filter( 'views_edit-' . Scenes::POST_TYPE, array( self::class, 'list_views' ) );
	}

	// ------------------------------------------------------------------ urls.

	/**
	 * URL of one of this plugin's pages.
	 *
	 * @param string              $page Page slug.
	 * @param array<string,mixed> $args Extra query arguments.
	 */
	public static function url( string $page, array $args = array() ): string {
		return add_query_arg( array_merge( array( 'page' => $page ), $args ), admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE ) );
	}

	/**
	 * URL that opens a scene in the Studio.
	 *
	 * @param int  $id  Scene id.
	 * @param bool $is_new Whether it was just created (the Studio then asks for a name).
	 */
	public static function studio_url( int $id, bool $is_new = false ): string {
		return self::url(
			self::PAGE_STUDIO,
			$is_new ? array(
				'scene' => $id,
				'new'   => 1,
			) : array( 'scene' => $id )
		);
	}

	// ------------------------------------------------------------------ menu.

	/**
	 * Menu: Start here, Templates, My scenes, Learn, Import and export. The Studio page exists but is not listed.
	 */
	public static function menu(): void {
		$parent = 'edit.php?post_type=' . Scenes::POST_TYPE;
		add_submenu_page( $parent, __( 'Create a scene: templates', 'scroll-craft-wp' ), __( 'Templates', 'scroll-craft-wp' ), 'edit_posts', self::PAGE_TEMPLATES, array( self::class, 'render_templates' ) );
		add_submenu_page( $parent, __( 'Scene Studio', 'scroll-craft-wp' ), __( 'Studio', 'scroll-craft-wp' ), 'edit_posts', self::PAGE_STUDIO, array( self::class, 'render_studio' ) );
		add_submenu_page( $parent, __( 'Learn Scroll Craft', 'scroll-craft-wp' ), __( 'Learn', 'scroll-craft-wp' ), 'edit_posts', self::PAGE_LEARN, array( self::class, 'render_learn' ) );

		global $submenu;
		if ( empty( $submenu[ $parent ] ) || ! is_array( $submenu[ $parent ] ) ) {
			return;
		}
		$rank  = array(
			Welcome::PAGE        => 1,
			self::PAGE_TEMPLATES => 2,
			$parent              => 3,
			self::PAGE_LEARN     => 4,
			Admin::PAGE          => 5,
			self::PAGE_STUDIO    => 6,
		);
		$items = array();
		foreach ( $submenu[ $parent ] as $item ) {
			// The "Add new scene" entry is replaced by Templates (it would open an empty editor).
			if ( 'post-new.php?post_type=' . Scenes::POST_TYPE === $item[2] ) {
				continue;
			}
			if ( Admin::PAGE === $item[2] ) {
				$item[0] = __( 'Import and export', 'scroll-craft-wp' );
			}
			if ( Welcome::PAGE === $item[2] ) {
				$item[0] = __( 'Start here', 'scroll-craft-wp' );
			}
			$items[] = $item;
		}
		usort(
			$items,
			static function ( array $a, array $b ) use ( $rank ): int {
				return ( $rank[ $a[2] ] ?? 9 ) <=> ( $rank[ $b[2] ] ?? 9 );
			}
		);
		$submenu[ $parent ] = $items; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- the documented way to order a plugin's own submenu.
	}

	/**
	 * Keep the Studio out of the printed menu while leaving its URL reachable (the access check has already run).
	 */
	public static function hide_studio_from_menu(): void {
		remove_submenu_page( 'edit.php?post_type=' . Scenes::POST_TYPE, self::PAGE_STUDIO );
	}

	/**
	 * Whether the current screen is one of this plugin's pages.
	 *
	 * @param string $page Page slug.
	 */
	private static function on_page( string $page ): bool {
		// Reads a fixed page slug only to decide which assets to load; no state is changed.
		return isset( $_GET['page'] ) && sanitize_key( wp_unslash( (string) $_GET['page'] ) ) === $page && isset( $_GET['post_type'] ) && Scenes::POST_TYPE === sanitize_key( wp_unslash( (string) $_GET['post_type'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	}

	/**
	 * Fold the WordPress menu in the Studio so the workspace has the room.
	 *
	 * @param string $classes Space separated classes.
	 */
	public static function body_class( string $classes ): string {
		if ( self::on_page( self::PAGE_STUDIO ) ) {
			$classes .= ' folded scroll-craft-studio-page';
		}
		return $classes;
	}

	// ------------------------------------------------------------------ first run.

	/**
	 * Take a person to the welcome screen once, right after they activate the plugin from the Plugins page. It never
	 * fires during bulk activation, for people who cannot edit posts, in the network admin, or more than once.
	 */
	public static function maybe_first_run_redirect(): void {
		// Only a person in a browser is sent anywhere. WP-CLI fires admin_init too, and an exit there would silently end `wp plugin deactivate`.
		if ( ( defined( 'WP_CLI' ) && WP_CLI ) || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || wp_doing_cron() || ! is_admin() ) {
			return;
		}
		if ( ! get_transient( self::REDIRECT ) || wp_doing_ajax() || is_network_admin() || ! current_user_can( 'edit_posts' ) ) {
			return;
		}
		delete_transient( self::REDIRECT );
		if ( isset( $_GET['activate-multi'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- only decides not to redirect.
			return;
		}
		if ( get_user_meta( get_current_user_id(), self::SEEN_META, true ) ) {
			return;
		}
		wp_safe_redirect( self::url( Welcome::PAGE ) );
		exit;
	}

	/**
	 * Remember that this person has seen the welcome screen (so nothing nudges them again).
	 */
	public static function mark_welcome_seen(): void {
		if ( get_current_user_id() ) {
			update_user_meta( get_current_user_id(), self::SEEN_META, 1 );
		}
	}

	/**
	 * "Add new scene" opens the template gallery instead of an empty editor. The block editor is still available for
	 * people who want it: add &sc_blank=1 (the Studio and the scene list offer "Edit in the block editor").
	 */
	public static function redirect_add_new(): void {
		// Only decides where to send the browser; reads fixed query values, changes nothing.
		$type = isset( $_GET['post_type'] ) ? sanitize_key( wp_unslash( (string) $_GET['post_type'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( Scenes::POST_TYPE !== $type || isset( $_GET['sc_blank'] ) || ! current_user_can( 'edit_posts' ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}
		wp_safe_redirect( self::url( self::PAGE_TEMPLATES ) );
		exit;
	}

	// ------------------------------------------------------------------ create.

	/**
	 * Create a draft scene from a template and open it in the Studio.
	 */
	public static function handle_create(): void {
		check_admin_referer( 'scroll_craft_create_scene' );
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'You are not allowed to do that.', 'scroll-craft-wp' ), '', array( 'response' => 403 ) );
		}
		// Nonce checked above; values are cleaned before use.
		$tid  = isset( $_POST['template'] ) ? sanitize_key( wp_unslash( (string) $_POST['template'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing
		$name = isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( (string) $_POST['name'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing
		$tpl  = '' !== $tid ? Templates::find( $tid ) : null;
		if ( null === $tpl ) {
			wp_safe_redirect( self::url( self::PAGE_TEMPLATES, array( 'sc_msg' => 'failed' ) ) );
			exit;
		}
		// Only this template's own sample pictures are added to the Media Library (once each); a failed import leaves the placeholder.
		$input = Demo_Assets::has( $tid ) ? Demo_Assets::for_use( $tid, (array) $tpl['scene'] ) : (array) $tpl['scene'];
		$r     = Scene::validate( $input );
		if ( ! $r['ok'] || null === $r['scene'] ) {
			$r = Scene::validate( $tpl['scene'] );
		}
		if ( ! $r['ok'] || null === $r['scene'] ) {
			wp_safe_redirect( self::url( self::PAGE_TEMPLATES, array( 'sc_msg' => 'failed' ) ) );
			exit;
		}
		$id = Library::create_scene_post( '' !== $name ? mb_substr( $name, 0, Scene_Exchange::NAME_MAX, 'UTF-8' ) : (string) $tpl['name'], Scene::to_input( $r['scene'] ) );
		if ( false === $id ) {
			wp_safe_redirect( self::url( self::PAGE_TEMPLATES, array( 'sc_msg' => 'failed' ) ) );
			exit;
		}
		if ( ! empty( $tpl['needs'] ) ) {
			update_post_meta( $id, '_sc_needs', $tpl['needs'] );
		}
		self::mark_welcome_seen();
		wp_safe_redirect( self::studio_url( $id, true ) );
		exit;
	}

	// ------------------------------------------------------------------ REST (preferences).

	/**
	 * Register the one preference route: which editing level the person last used in the Studio.
	 */
	public static function routes(): void {
		register_rest_route(
			Library_REST::NS,
			'/studio/prefs',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'save_prefs' ),
				'permission_callback' => array( Library_REST::class, 'can_edit' ),
			)
		);
	}

	/**
	 * POST /studio/prefs {mode}
	 *
	 * @param \WP_REST_Request $request Request.
	 * @phpstan-param \WP_REST_Request<array<string,mixed>> $request
	 */
	public static function save_prefs( \WP_REST_Request $request ): \WP_REST_Response {
		$mode = (string) $request->get_param( 'mode' );
		if ( in_array( $mode, array( 'beginner', 'advanced' ), true ) ) {
			update_user_meta( get_current_user_id(), self::MODE_META, $mode );
		}
		return new \WP_REST_Response( array( 'ok' => true ) );
	}

	// ------------------------------------------------------------------ assets.

	/**
	 * Load scripts and styles on this plugin's pages and on the scene list only.
	 *
	 * @param string $hook Admin page hook.
	 */
	public static function enqueue( string $hook = '' ): void { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- the action passes the hook.
		$screen  = get_current_screen();
		$is_list = $screen && 'edit-' . Scenes::POST_TYPE === $screen->id;
		$studio  = self::on_page( self::PAGE_STUDIO );
		$gallery = self::on_page( self::PAGE_TEMPLATES );
		$info    = self::on_page( Welcome::PAGE ) || self::on_page( self::PAGE_LEARN );
		if ( ! ( $studio || $gallery || $info || $is_list ) ) {
			return;
		}
		wp_enqueue_style( 'scroll-craft-wp-admin', SCROLL_CRAFT_WP_URL . 'assets/admin.css', array(), Assets::version( 'assets/admin.css' ) );
		wp_enqueue_script( self::ADMIN_SCRIPT, SCROLL_CRAFT_WP_URL . 'assets/admin.js', array( 'wp-i18n', 'wp-api-fetch' ), Assets::version( 'assets/admin.js' ), array( 'in_footer' => true ) );
		wp_set_script_translations( self::ADMIN_SCRIPT, 'scroll-craft-wp' );
		wp_add_inline_script( self::ADMIN_SCRIPT, 'window.ScrollCraftAdmin=' . wp_json_encode( array( 'nonceless' => true ) ) . ';', 'before' );
		if ( $gallery ) {
			wp_enqueue_script( Assets::PREVIEW );
		}
		if ( ! $studio ) {
			return;
		}
		wp_enqueue_media();
		wp_enqueue_style( 'wp-components' );
		wp_enqueue_style( Assets::TIMELINE );
		wp_enqueue_script( Assets::TIMELINE );
		wp_enqueue_script( Assets::PREVIEW );
		// The block's editor script holds the shared editing code (and registers the block, which the Studio uses to save).
		$block_script = generate_block_asset_handle( Block::NAME, 'editorScript' );
		wp_enqueue_script( $block_script );
		foreach ( array( 0, 1 ) as $i ) {
			wp_enqueue_style( generate_block_asset_handle( Block::NAME, 'editorStyle', $i ) );
		}
		wp_enqueue_style( 'scroll-craft-wp-studio', SCROLL_CRAFT_WP_URL . 'assets/studio.css', array( 'wp-components' ), Assets::version( 'assets/studio.css' ) );
		wp_enqueue_script( self::SCRIPT, SCROLL_CRAFT_WP_URL . 'assets/studio.js', array( $block_script, 'wp-element', 'wp-components', 'wp-i18n', 'wp-api-fetch', 'wp-blocks', 'wp-block-editor', 'wp-data', 'wp-core-data', 'wp-hooks', 'wp-media-utils' ), Assets::version( 'assets/studio.js' ), array( 'in_footer' => true ) );
		wp_set_script_translations( self::SCRIPT, 'scroll-craft-wp' );
		$id = self::requested_scene();
		wp_add_inline_script( self::SCRIPT, 'window.ScrollCraftStudio=' . wp_json_encode( self::studio_config( $id ) ) . ';', 'before' );
	}

	/**
	 * The scene id in the address bar (0 when none).
	 */
	private static function requested_scene(): int {
		return isset( $_GET['scene'] ) ? absint( wp_unslash( (string) $_GET['scene'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only page; the person's capability is checked before anything loads.
	}

	/**
	 * Settings the Studio script needs (nothing secret: REST authentication comes from the logged-in cookie and nonce).
	 *
	 * @param int $id Scene id.
	 * @return array<string,mixed>
	 */
	private static function studio_config( int $id ): array {
		$post    = $id > 0 ? get_post( $id ) : null;
		$needs   = $id > 0 ? get_post_meta( $id, '_sc_needs', true ) : array();
		$mode    = (string) get_user_meta( get_current_user_id(), self::MODE_META, true );
		$can_pub = $post instanceof \WP_Post && current_user_can( 'publish_post', $post->ID );
		return array(
			'id'         => $id,
			'isNew'      => isset( $_GET['new'] ), // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display hint only.
			'mode'       => 'advanced' === $mode ? 'advanced' : 'beginner',
			'canPublish' => $can_pub,
			'needs'      => is_array( $needs ) ? $needs : array(),
			'canUpload'  => current_user_can( 'upload_files' ),
			'elementor'  => defined( 'ELEMENTOR_VERSION' ),
			'urls'       => array(
				'templates' => self::url( self::PAGE_TEMPLATES ),
				'scenes'    => admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE ),
				'learn'     => self::url( self::PAGE_LEARN ),
				'blocks'    => $id ? add_query_arg( 'post', $id, admin_url( 'post.php?action=edit' ) ) : '',
				'newPage'   => admin_url( 'post-new.php?post_type=page' ),
				'library'   => Admin::page_url(),
			),
			'i18nReady'  => true,
		);
	}

	// ------------------------------------------------------------------ scene list.

	/**
	 * The scene list's Edit link (and title link) opens the Studio. The raw WordPress link is untouched everywhere else
	 * (REST responses, the block editor, tests) so nothing that stores or follows it changes.
	 *
	 * @param string $link    Link.
	 * @param int    $post_id Post id.
	 * @param string $context Context.
	 */
	public static function edit_link_in_list( string $link, int $post_id, string $context ): string {
		global $pagenow;
		if ( 'edit.php' !== $pagenow || 'display' !== $context || Scenes::POST_TYPE !== get_post_type( $post_id ) || self::on_page( Admin::PAGE ) ) {
			return $link;
		}
		return self::studio_url( $post_id );
	}

	/**
	 * Row actions: Edit in Studio, Copy shortcode, and the older ones.
	 *
	 * @param array<string,string> $actions Actions.
	 * @param \WP_Post             $post    Post.
	 * @return array<string,string>
	 */
	public static function row_actions( array $actions, \WP_Post $post ): array {
		if ( Scenes::POST_TYPE !== $post->post_type || ! current_user_can( 'edit_post', $post->ID ) ) {
			return $actions;
		}
		$new = array(
			'sc_studio' => '<a href="' . esc_url( self::studio_url( $post->ID ) ) . '"><strong>' . esc_html__( 'Edit in Studio', 'scroll-craft-wp' ) . '</strong></a>',
		);
		unset( $actions['inline hide-if-no-js'] );
		if ( isset( $actions['edit'] ) ) {
			$actions['edit'] = '<a href="' . esc_url( add_query_arg( 'post', $post->ID, admin_url( 'post.php?action=edit' ) ) ) . '">' . esc_html__( 'Edit in block editor', 'scroll-craft-wp' ) . '</a>';
		}
		return $new + $actions;
	}

	/**
	 * Replace the plain columns with a picture, a plain status and a "use it" column.
	 *
	 * @param array<string,string> $columns Columns.
	 * @return array<string,string>
	 */
	public static function columns( array $columns ): array {
		$out = array();
		foreach ( $columns as $key => $label ) {
			if ( 'title' === $key ) {
				$out['scroll_craft_preview'] = __( 'Picture', 'scroll-craft-wp' );
			}
			if ( 'scroll_craft_shortcode' === $key ) {
				$out[ $key ] = __( 'Put it on a page', 'scroll-craft-wp' );
				continue;
			}
			$out[ $key ] = $label;
		}
		return $out;
	}

	/**
	 * Print the new columns.
	 *
	 * @param string $column  Column key.
	 * @param int    $post_id Post id.
	 */
	public static function column( string $column, int $post_id ): void {
		if ( 'scroll_craft_preview' === $column ) {
			$r = Library::scene_from_post( $post_id );
			if ( $r['ok'] && null !== $r['scene'] ) {
				echo '<a class="scroll-craft-thumb" href="' . esc_url( self::studio_url( $post_id ) ) . '" aria-label="' . esc_attr( sprintf( /* translators: %s: scene name */ __( 'Edit %s in the Studio', 'scroll-craft-wp' ), get_the_title( $post_id ) ) ) . '">';
				echo wp_kses(
					Templates::card_svg(
						array(
							'scene' => Scene::to_input( $r['scene'] ),
							'needs' => array(),
						)
					),
					self::svg_allowed()
				);
				echo '</a>';
			} else {
				echo '<span class="description">' . esc_html__( 'Needs attention: open it to see what to fix.', 'scroll-craft-wp' ) . '</span>';
			}
			return;
		}
		if ( 'scroll_craft_shortcode' === $column ) {
			$status = get_post_status( $post_id );
			$code   = '[scroll_craft id="' . $post_id . '"]';
			echo '<code>' . esc_html( $code ) . '</code> <button type="button" class="button button-small scroll-craft-copy" data-copy="' . esc_attr( $code ) . '">' . esc_html__( 'Copy', 'scroll-craft-wp' ) . '</button>';
			echo '<br><span class="description">' . esc_html( 'publish' === $status ? __( 'Live: visitors see it wherever you use it.', 'scroll-craft-wp' ) : __( 'Draft: visitors cannot see it yet. Publish it in the Studio.', 'scroll-craft-wp' ) ) . '</span>';
		}
	}

	/**
	 * Tags the card pictures use (so wp_kses keeps them and nothing else).
	 *
	 * @return array<string,array<string,bool>>
	 */
	public static function svg_allowed(): array {
		$g = array(
			'x'            => true,
			'y'            => true,
			'width'        => true,
			'height'       => true,
			'rx'           => true,
			'fill'         => true,
			'fill-opacity' => true,
			'text-anchor'  => true,
			'font-family'  => true,
			'font-size'    => true,
			'font-weight'  => true,
			'd'            => true,
			'cx'           => true,
			'cy'           => true,
			'r'            => true,
		);
		return array(
			'svg'    => array(
				'xmlns'       => true,
				'viewbox'     => true,
				'role'        => true,
				'aria-hidden' => true,
				'focusable'   => true,
			),
			'rect'   => $g,
			'text'   => $g,
			'path'   => $g,
			'circle' => $g,
		);
	}

	/**
	 * Say what the list is and offer the one obvious next step.
	 *
	 * @param array<string,string> $views Views.
	 * @return array<string,string>
	 */
	public static function list_views( array $views ): array {
		echo '<p class="scroll-craft-listhelp">' . wp_kses_post(
			sprintf(
				/* translators: 1: link to templates 2: link to the learn page */
				__( 'A <strong>scene</strong> is one scroll animation you can put on any page. Make one from a <a href="%1$s">template</a>, then use it with its shortcode, in Elementor, or as a block. New here? <a href="%2$s">Learn Scroll Craft</a>.', 'scroll-craft-wp' ),
				esc_url( self::url( self::PAGE_TEMPLATES ) ),
				esc_url( self::url( self::PAGE_LEARN ) )
			)
		) . '</p>';
		return $views;
	}

	// ------------------------------------------------------------------ pages.

	/**
	 * Common guard for this plugin's pages.
	 */
	private static function guard_page(): void {
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'You are not allowed to see this page.', 'scroll-craft-wp' ), '', array( 'response' => 403 ) );
		}
	}

	/**
	 * The Studio page: a mount point for the Studio script, with a plain explanation if scripts are off.
	 */
	public static function render_studio(): void {
		self::guard_page();
		$id   = self::requested_scene();
		$post = $id > 0 ? get_post( $id ) : null;
		echo '<div class="wrap scroll-craft-studio-wrap">';
		if ( ! ( $post instanceof \WP_Post ) || Scenes::POST_TYPE !== $post->post_type || ! current_user_can( 'edit_post', $post->ID ) ) {
			echo '<h1>' . esc_html__( 'Scene Studio', 'scroll-craft-wp' ) . '</h1><div class="notice notice-info inline"><p>' . esc_html__( 'Choose a scene to edit, or start a new one from a template.', 'scroll-craft-wp' ) . '</p></div>';
			echo '<p><a class="button button-primary" href="' . esc_url( self::url( self::PAGE_TEMPLATES ) ) . '">' . esc_html__( 'Start from a template', 'scroll-craft-wp' ) . '</a> <a class="button" href="' . esc_url( admin_url( 'edit.php?post_type=' . Scenes::POST_TYPE ) ) . '">' . esc_html__( 'My scenes', 'scroll-craft-wp' ) . '</a></p></div>';
			return;
		}
		echo '<div id="scroll-craft-studio" class="scroll-craft-studio" data-scene="' . esc_attr( (string) $post->ID ) . '"><p class="scroll-craft-studio__loading" role="status">' . esc_html__( 'Opening the Studio…', 'scroll-craft-wp' ) . '</p></div>';
		echo '<noscript><div class="notice notice-warning inline"><p>' . esc_html__( 'The Studio needs JavaScript. You can still edit this scene in the block editor.', 'scroll-craft-wp' ) . ' <a href="' . esc_url( add_query_arg( 'post', $post->ID, admin_url( 'post.php?action=edit' ) ) ) . '">' . esc_html__( 'Open the block editor', 'scroll-craft-wp' ) . '</a></p></div></noscript></div>';
	}

	/**
	 * The template gallery. Rendered on the server so it works (as a list with a button per template) even without
	 * JavaScript; the script adds category tabs, search and the animated preview.
	 */
	public static function render_templates(): void {
		self::guard_page();
		self::mark_welcome_seen();
		$cats = Templates::categories();
		$all  = Templates::all();
		$by   = array();
		foreach ( $all as $t ) {
			$by[ (string) $t['category'] ][] = $t;
		}
		echo '<div class="wrap scroll-craft-gallery"><h1>' . esc_html__( 'Create a scene', 'scroll-craft-wp' ) . '</h1>';
		if ( isset( $_GET['sc_msg'] ) && 'failed' === sanitize_key( wp_unslash( (string) $_GET['sc_msg'] ) ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- selects a fixed message only.
			echo '<div class="notice notice-error"><p>' . esc_html__( 'That did not work. Nothing was changed. Try another template.', 'scroll-craft-wp' ) . '</p></div>';
		}
		echo '<p class="scroll-craft-lede">' . esc_html__( 'Pick a starting point. You can change every word, colour and picture afterwards, so there is no wrong choice. Nothing goes on your website until you publish it.', 'scroll-craft-wp' ) . '</p>';
		echo '<div class="scroll-craft-gallery__tools" role="search"><label class="screen-reader-text" for="sc-gallery-search">' . esc_html__( 'Search templates', 'scroll-craft-wp' ) . '</label><input type="search" id="sc-gallery-search" class="regular-text" placeholder="' . esc_attr__( 'Search templates, for example "numbers" or "video"', 'scroll-craft-wp' ) . '" autocomplete="off">';
		echo '<div class="scroll-craft-tabs" role="group" aria-label="' . esc_attr__( 'Template categories', 'scroll-craft-wp' ) . '" hidden><button type="button" class="button" data-cat="" aria-pressed="true">' . esc_html__( 'All', 'scroll-craft-wp' ) . '</button>';
		foreach ( $cats as $slug => $c ) {
			if ( ! empty( $by[ $slug ] ) ) {
				echo '<button type="button" class="button" data-cat="' . esc_attr( $slug ) . '" aria-pressed="false">' . esc_html( $c['label'] ) . '</button>';
			}
		}
		echo '</div></div><p id="sc-gallery-status" class="screen-reader-text" role="status" aria-live="polite"></p>';
		$data = array();
		foreach ( $cats as $slug => $c ) {
			if ( empty( $by[ $slug ] ) ) {
				continue;
			}
			echo '<section class="scroll-craft-cat" data-cat="' . esc_attr( $slug ) . '"><h2>' . esc_html( $c['label'] ) . '</h2><p class="description">' . esc_html( $c['hint'] ) . '</p><ul class="scroll-craft-cards">';
			foreach ( $by[ $slug ] as $t ) {
				$tid          = (string) $t['id'];
				$data[ $tid ] = array(
					'id'    => $tid,
					'name'  => $t['name'],
					'scene' => $t['scene'],
					'needs' => $t['needs'],
					'demo'  => Demo_Assets::has( $tid ),
				);
				$needs        = array_map( static fn( $n ) => (string) $n['label'], (array) $t['needs'] );
				echo '<li class="scroll-craft-card" data-id="' . esc_attr( $tid ) . '" data-search="' . esc_attr( strtolower( $t['name'] . ' ' . $t['description'] . ' ' . $c['label'] ) ) . '">';
				$thumb = 'assets/demo/thumbs/' . $tid . '.webp';
				if ( is_readable( SCROLL_CRAFT_WP_DIR . $thumb ) ) {
					// A real picture of the animation (a still of the rendered scene), loaded only when scrolled near.
					echo '<div class="scroll-craft-card__pic scroll-craft-card__pic--still"><img src="' . esc_url( SCROLL_CRAFT_WP_URL . $thumb ) . '" alt="" width="480" height="270" loading="lazy" decoding="async"></div>';
				} else {
					echo '<div class="scroll-craft-card__pic">' . wp_kses( (string) $t['card'], self::svg_allowed() ) . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses with an explicit allow-list.
				}
				echo '<h3>' . esc_html( (string) $t['name'] ) . '</h3><p>' . esc_html( (string) $t['description'] ) . '</p>';
				if ( Demo_Assets::has( $tid ) ) {
					echo '<p class="description">' . esc_html__( 'Comes with sample pictures. Replace them with your own whenever you like.', 'scroll-craft-wp' ) . '</p>';
				} else {
					echo '<p class="description">' . esc_html( array() === $needs ? __( 'Needs no pictures: just change the words.', 'scroll-craft-wp' ) : sprintf( /* translators: %s: what to add, for example "Choose a product photo" */ __( 'You will add: %s', 'scroll-craft-wp' ), implode( '; ', $needs ) ) ) . '</p>';
				}
				echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="scroll-craft-card__actions"><input type="hidden" name="action" value="scroll_craft_create_scene"><input type="hidden" name="template" value="' . esc_attr( $tid ) . '">' . wp_nonce_field( 'scroll_craft_create_scene', '_wpnonce', true, false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- core-generated, already escaped hidden input.
				echo '<button type="submit" class="button button-primary">' . esc_html__( 'Use this template', 'scroll-craft-wp' ) . '</button> <button type="button" class="button scroll-craft-preview-btn" data-id="' . esc_attr( $tid ) . '">' . esc_html__( 'Preview', 'scroll-craft-wp' ) . '</button></form></li>';
			}
			echo '</ul></section>';
		}
		echo '<p id="sc-gallery-empty" class="scroll-craft-empty" hidden>' . esc_html__( 'No template matches that. Clear the search to see them all.', 'scroll-craft-wp' ) . '</p>';
		echo '<p class="description">' . wp_kses_post( sprintf( /* translators: %s: link to import and export */ __( 'Have a scene file from somewhere else, or a template you saved earlier? Use <a href="%s">Import and export</a>.', 'scroll-craft-wp' ), esc_url( Admin::page_url() ) ) ) . '</p>';
		echo '</div>';
		wp_add_inline_script( self::ADMIN_SCRIPT, 'window.ScrollCraftTemplates=' . wp_json_encode( $data ) . ';', 'before' );
	}

	/**
	 * The Learn page: short lessons and a glossary, in plain words.
	 */
	public static function render_learn(): void {
		self::guard_page();
		$lessons = array(
			array(
				__( '1. Make your first animation (about two minutes)', 'scroll-craft-wp' ),
				array(
					__( 'Open Templates and press "Use this template" on any card, for example "Cinematic opening".', 'scroll-craft-wp' ),
					__( 'You land in the Studio. Type a name for your scene at the top.', 'scroll-craft-wp' ),
					__( 'Click the words in the list on the right and type your own. The preview in the middle updates as you type.', 'scroll-craft-wp' ),
					__( 'Drag the "Scroll position" slider under the preview to see the animation play, or press Play.', 'scroll-craft-wp' ),
				),
			),
			array(
				__( '2. Put it on a page', 'scroll-craft-wp' ),
				array(
					__( 'In the Studio press Publish. A scene is invisible to visitors until it is published.', 'scroll-craft-wp' ),
					__( 'Choose "Use this scene" in the Studio to see these steps for your scene.', 'scroll-craft-wp' ),
					__( 'The easiest way: paste the shortcode, which looks like [scroll_craft id="12"], into a Shortcode block, a text widget or Elementor\'s Shortcode widget. Every page that uses it shows the latest published version.', 'scroll-craft-wp' ),
					__( 'In Elementor: add the "Scroll Craft Section" widget, open "Presets, reuse and export" and Load this scene into it (this copies it).', 'scroll-craft-wp' ),
					__( 'In the block editor: add the "Scroll Craft Section" block and, under "Reuse, export and import", replace the section with this scene (this copies it).', 'scroll-craft-wp' ),
				),
			),
			array(
				__( '3. Change how it looks', 'scroll-craft-wp' ),
				array(
					__( 'Background: a colour, a picture or a scroll-controlled video from your Media Library.', 'scroll-craft-wp' ),
					__( 'Colours: three swatches: the background, the text and the accent (used for buttons and numbers).', 'scroll-craft-wp' ),
					__( 'Text position: left, centre or right.', 'scroll-craft-wp' ),
					__( 'Use the Desktop, Tablet and Mobile buttons above the preview to check every screen size before you publish.', 'scroll-craft-wp' ),
				),
			),
			array(
				__( '4. Change how it moves', 'scroll-craft-wp' ),
				array(
					__( 'Movement: choose how the text arrives (rises, fades, grows, wipes in or appears word by word).', 'scroll-craft-wp' ),
					__( 'Pace: how far the visitor scrolls while it plays. "Slow" takes more scrolling and feels calmer.', 'scroll-craft-wp' ),
					__( 'Spread evenly puts the pieces one after another automatically.', 'scroll-craft-wp' ),
					__( 'Switch to Advanced (top right) when you want to time each piece yourself on the timeline. Your work is kept when you switch back and forth.', 'scroll-craft-wp' ),
				),
			),
			array(
				__( '5. If something goes wrong', 'scroll-craft-wp' ),
				array(
					__( 'Undo and Redo are at the top of the Studio. Ctrl+Z and Ctrl+Y (Cmd+Z on a Mac) work too.', 'scroll-craft-wp' ),
					__( 'Drafts save by themselves. A published scene saves when you press "Save changes", so you never change a live page by accident.', 'scroll-craft-wp' ),
					__( 'If a scene does not move on your page, clear your caching plugin, then see Troubleshooting in the plugin documentation.', 'scroll-craft-wp' ),
					__( 'Deactivating Scroll Craft never deletes your scenes or pages.', 'scroll-craft-wp' ),
				),
			),
		);
		$terms   = array(
			__( 'Scene', 'scroll-craft-wp' )           => __( 'One scroll animation you can put on any page.', 'scroll-craft-wp' ),
			__( 'Template', 'scroll-craft-wp' )        => __( 'A ready-made scene to start from.', 'scroll-craft-wp' ),
			__( 'Piece (layer)', 'scroll-craft-wp' )   => __( 'One heading, paragraph, button, picture or number inside a scene.', 'scroll-craft-wp' ),
			__( 'Timeline', 'scroll-craft-wp' )        => __( 'Shows when each piece appears and leaves while the visitor scrolls.', 'scroll-craft-wp' ),
			__( 'Scroll position', 'scroll-craft-wp' ) => __( 'How far through the animation you are: 0% is the start, 100% the end.', 'scroll-craft-wp' ),
			__( 'Scroll-controlled video', 'scroll-craft-wp' ) => __( 'A short video that moves forwards and backwards as the visitor scrolls, instead of playing by itself.', 'scroll-craft-wp' ),
			__( 'Cover image (poster)', 'scroll-craft-wp' ) => __( 'The picture shown while a video loads, and to visitors who ask for less motion.', 'scroll-craft-wp' ),
			__( 'Shortcode', 'scroll-craft-wp' )       => __( 'A short code in square brackets that shows a scene wherever you paste it.', 'scroll-craft-wp' ),
		);
		echo '<div class="wrap scroll-craft-learn"><h1>' . esc_html__( 'Learn Scroll Craft', 'scroll-craft-wp' ) . '</h1>';
		echo '<p class="scroll-craft-lede">' . esc_html__( 'Five short lessons. Each one takes a minute or two to read. You do not need to know anything about animation.', 'scroll-craft-wp' ) . '</p>';
		foreach ( $lessons as $i => $lesson ) {
			echo '<details class="scroll-craft-lesson"' . ( 0 === $i ? ' open' : '' ) . '><summary>' . esc_html( $lesson[0] ) . '</summary><ol>';
			foreach ( $lesson[1] as $step ) {
				echo '<li>' . esc_html( $step ) . '</li>';
			}
			echo '</ol></details>';
		}
		echo '<h2>' . esc_html__( 'Words used in Scroll Craft', 'scroll-craft-wp' ) . '</h2><dl class="scroll-craft-glossary">';
		foreach ( $terms as $term => $meaning ) {
			echo '<dt>' . esc_html( (string) $term ) . '</dt><dd>' . esc_html( (string) $meaning ) . '</dd>';
		}
		echo '</dl><h2>' . esc_html__( 'Keyboard in the Studio', 'scroll-craft-wp' ) . '</h2><ul class="scroll-craft-keys"><li><kbd>Ctrl</kbd>+<kbd>Z</kbd> ' . esc_html__( 'undo', 'scroll-craft-wp' ) . '</li><li><kbd>Ctrl</kbd>+<kbd>Y</kbd> ' . esc_html__( 'redo', 'scroll-craft-wp' ) . '</li><li><kbd>Ctrl</kbd>+<kbd>S</kbd> ' . esc_html__( 'save', 'scroll-craft-wp' ) . '</li><li><kbd>Tab</kbd> ' . esc_html__( 'move between controls', 'scroll-craft-wp' ) . '</li><li>' . esc_html__( 'Left and Right arrow keys on the Scroll position slider move the animation.', 'scroll-craft-wp' ) . '</li></ul>';
		echo '<p><a class="button button-primary" href="' . esc_url( self::url( self::PAGE_TEMPLATES ) ) . '">' . esc_html__( 'Create your first animation', 'scroll-craft-wp' ) . '</a> <a class="button" href="' . esc_url( self::url( Welcome::PAGE ) ) . '">' . esc_html__( 'Back to the welcome screen', 'scroll-craft-wp' ) . '</a></p></div>';
	}
}
