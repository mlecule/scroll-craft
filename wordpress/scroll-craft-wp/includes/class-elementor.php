<?php
/**
 * Elementor integration: category, widget registration and editor assets.
 *
 * Uses only Elementor Free's public APIs (widgets, controls, frontend hooks).
 * Nothing here needs, detects or depends on Elementor Pro or PRO Elements.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the widget only when Elementor is present and new enough.
 */
final class Elementor {

	public const MIN_VERSION = '3.5.0';
	public const CATEGORY    = 'scroll-craft';
	public const HANDLER_JS  = 'scroll-craft-wp-elementor';

	/**
	 * Hook the integration. Safe when Elementor is absent: nothing is added.
	 */
	public static function init(): void {
		// Elementor fires this as soon as its own file loads. Plugins load alphabetically, so Elementor
		// is usually already loaded when this runs, and a late add_action() would never be called.
		if ( did_action( 'elementor/loaded' ) ) {
			self::on_loaded();
			return;
		}
		add_action( 'elementor/loaded', array( self::class, 'on_loaded' ) );
	}

	/**
	 * Elementor is loaded: attach to its registration hooks.
	 */
	public static function on_loaded(): void {
		if ( ! self::is_supported() ) {
			return;
		}
		add_action( 'elementor/elements/categories_registered', array( self::class, 'register_category' ) );
		add_action( 'elementor/widgets/register', array( self::class, 'register_widget' ) );
		add_action( 'elementor/frontend/after_register_scripts', array( self::class, 'register_handler' ) );
		add_action( 'elementor/controls/register', array( self::class, 'register_controls' ) );
		add_action( 'elementor/editor/after_enqueue_scripts', array( self::class, 'editor_scripts' ) );
		add_action( 'elementor/editor/after_enqueue_styles', array( self::class, 'editor_styles' ) );
	}

	/**
	 * Register the two panel controls (editor-only UI; they store nothing).
	 *
	 * @param \Elementor\Controls_Manager $controls Controls manager.
	 */
	public static function register_controls( $controls ): void {
		require_once __DIR__ . '/class-elementor-timeline-control.php';
		require_once __DIR__ . '/class-elementor-library-control.php';
		$controls->register( new Elementor_Timeline_Control() );
		$controls->register( new Elementor_Library_Control() );
	}

	/**
	 * Editor panel script: timeline, library, undoable edits, canvas text editing bridge.
	 * Loaded only inside the Elementor editor, never on a published page.
	 */
	public static function editor_scripts(): void {
		// Elementor replaces the global script and style registries before it prints the editor, so handles registered
		// earlier are gone. Register again (idempotent and cheap) so the shared timeline can be a dependency.
		Assets::register();
		wp_enqueue_script(
			'scroll-craft-wp-elementor-editor',
			SCROLL_CRAFT_WP_URL . 'assets/elementor-editor.js',
			array( 'elementor-editor', Assets::TIMELINE ),
			Assets::version( 'assets/elementor-editor.js' ),
			array( 'in_footer' => true )
		);
		wp_localize_script(
			'scroll-craft-wp-elementor-editor',
			'ScrollCraftEditor',
			array(
				'rest'  => esc_url_raw( rest_url( Library_REST::NS ) ),
				'nonce' => wp_create_nonce( 'wp_rest' ),
				'i18n'  => self::editor_i18n(),
			)
		);
	}

	/**
	 * Editor panel styles.
	 */
	public static function editor_styles(): void {
		Assets::register();
		wp_enqueue_style( Assets::TIMELINE );
		wp_enqueue_style( 'scroll-craft-wp-elementor-editor', SCROLL_CRAFT_WP_URL . 'assets/elementor-editor.css', array( Assets::TIMELINE ), Assets::version( 'assets/elementor-editor.css' ) );
	}

	/**
	 * Strings for the panel scripts.
	 *
	 * @return array<string,mixed>
	 */
	private static function editor_i18n(): array {
		return array(
			'timeline'      => array(
				'timeline'       => __( 'Timeline', 'scroll-craft-wp' ),
				'hint'           => __( 'Drag a bar to move it, drag its ends to change when it appears and when it goes. Or use the arrow keys on a selected end, or the number boxes below.', 'scroll-craft-wp' ),
				'empty'          => __( 'No text pieces yet. Add one under "Your content" to see it here.', 'scroll-craft-wp' ),
				'position'       => __( 'Position in the scroll', 'scroll-craft-wp' ),
				'playhead'       => __( 'Playhead', 'scroll-craft-wp' ),
				'appears'        => __( 'Appears at (%)', 'scroll-craft-wp' ),
				'gone'           => __( 'Gone at (%)', 'scroll-craft-wp' ),
				'stays'          => __( 'Stays until the end', 'scroll-craft-wp' ),
				'show'           => __( 'Show on the page', 'scroll-craft-wp' ),
				'hide'           => __( 'Hide from the page', 'scroll-craft-wp' ),
				'hidden'         => __( 'hidden', 'scroll-craft-wp' ),
				'up'             => __( 'Move earlier in the list', 'scroll-craft-wp' ),
				'down'           => __( 'Move later in the list', 'scroll-craft-wp' ),
				'duplicate'      => __( 'Duplicate', 'scroll-craft-wp' ),
				'remove'         => __( 'Delete', 'scroll-craft-wp' ),
				'reset'          => __( 'Reset timing', 'scroll-craft-wp' ),
				'name'           => __( 'Name', 'scroll-craft-wp' ),
				'length'         => __( 'Scroll length (screens)', 'scroll-craft-wp' ),
				'noOverlap'      => __( 'Nothing overlaps.', 'scroll-craft-wp' ),
				'overlapSummary' => __( 'Pieces overlap from %1 to %2 (up to %3 at once).', 'scroll-craft-wp' ),
				'piece'          => __( 'Piece', 'scroll-craft-wp' ),
				'startHandle'    => __( 'Appears at', 'scroll-craft-wp' ),
				'endHandle'      => __( 'Gone at', 'scroll-craft-wp' ),
				'device'         => __( 'Preview device', 'scroll-craft-wp' ),
				'desktop'        => __( 'Desktop', 'scroll-craft-wp' ),
				'tablet'         => __( 'Tablet', 'scroll-craft-wp' ),
				'mobile'         => __( 'Mobile', 'scroll-craft-wp' ),
			),
			'previewing'    => __( 'Previewing the real animation. The page is scrolled to the playhead.', 'scroll-craft-wp' ),
			'stopPreview'   => __( 'Stop previewing and return to editing', 'scroll-craft-wp' ),
			'presetsTitle'  => __( 'Start from a preset', 'scroll-craft-wp' ),
			'presetsIntro'  => __( 'Pick a starting point, then change the words and pictures. Undo (Ctrl or Cmd + Z) brings your previous version back.', 'scroll-craft-wp' ),
			'use'           => __( 'Use this', 'scroll-craft-wp' ),
			'duplicate'     => __( 'Duplicate', 'scroll-craft-wp' ),
			'rename'        => __( 'Rename', 'scroll-craft-wp' ),
			'delete'        => __( 'Delete', 'scroll-craft-wp' ),
			'yours'         => __( 'Your presets', 'scroll-craft-wp' ),
			'noneYet'       => __( 'None yet. Save this section below to reuse it.', 'scroll-craft-wp' ),
			'saveAs'        => __( 'Save this section as my preset', 'scroll-craft-wp' ),
			'namePh'        => __( 'Name, for example "Team intro"', 'scroll-craft-wp' ),
			'save'          => __( 'Save preset', 'scroll-craft-wp' ),
			'needs'         => __( 'You will add:', 'scroll-craft-wp' ),
			'savedScenes'   => __( 'Reuse a scene made in the block editor or with a shortcode', 'scroll-craft-wp' ),
			'loadScene'     => __( 'Load', 'scroll-craft-wp' ),
			'saveScene'     => __( 'Save this section as a reusable scene (shortcode and block editor)', 'scroll-craft-wp' ),
			'exportJson'    => __( 'Export JSON', 'scroll-craft-wp' ),
			'exportHtml'    => __( 'Export HTML', 'scroll-craft-wp' ),
			'importLabel'   => __( 'Import: paste the contents of a scene file', 'scroll-craft-wp' ),
			'import'        => __( 'Import as a new draft scene', 'scroll-craft-wp' ),
			'failed'        => __( 'That did not work. Nothing was changed.', 'scroll-craft-wp' ),
			'loadFailed'    => __( 'The list could not be loaded. Reload the editor to try again.', 'scroll-craft-wp' ),
			'confirmDelete' => __( 'Delete this preset? Sections already made from it are not affected.', 'scroll-craft-wp' ),
			'applied'       => __( 'Applied. Undo brings your previous version back.', 'scroll-craft-wp' ),
			'stillChoose'   => __( 'Still to choose:', 'scroll-craft-wp' ),
			'fontsNamed'    => __( 'Fonts named in this scene (install them yourself; none are downloaded):', 'scroll-craft-wp' ),
			'exportNote'    => __( 'JSON can be imported on another site. HTML is a standalone page that needs no WordPress. Pictures and videos are listed, not included.', 'scroll-craft-wp' ),
		);
	}

	/**
	 * Whether the installed Elementor has the APIs the widget uses.
	 */
	public static function is_supported(): bool {
		return defined( 'ELEMENTOR_VERSION' ) && version_compare( (string) ELEMENTOR_VERSION, self::MIN_VERSION, '>=' );
	}

	/**
	 * Add the "Scroll Craft" group to the widget panel.
	 *
	 * @param \Elementor\Elements_Manager $elements Elements manager.
	 */
	public static function register_category( $elements ): void {
		$elements->add_category(
			self::CATEGORY,
			array(
				'title' => __( 'Scroll Craft', 'scroll-craft-wp' ),
				'icon'  => 'eicon-parallax',
			)
		);
	}

	/**
	 * Register the widget.
	 *
	 * @param \Elementor\Widgets_Manager $widgets Widgets manager.
	 */
	public static function register_widget( $widgets ): void {
		require_once __DIR__ . '/class-elementor-widget.php';
		$widgets->register( new Elementor_Widget() );
	}

	/**
	 * Register the small Elementor handler script (mounts, remounts and cleans up
	 * engine instances). It is enqueued only through the widget's dependencies,
	 * so pages without the widget never load it.
	 */
	public static function register_handler(): void {
		wp_register_script(
			self::HANDLER_JS,
			SCROLL_CRAFT_WP_URL . 'assets/elementor.js',
			array( 'jquery', 'elementor-frontend', Assets::FRONT_JS ),
			Assets::version( 'assets/elementor.js' ),
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);
		wp_localize_script(
			self::HANDLER_JS,
			'ScrollCraftElementor',
			array(
				'i18n' => array(
					'container' => __( 'This section cannot stay pinned while it animates, because the Elementor container around it clips scrolling. Click that container, open Advanced → Layout → Overflow and choose "Default". The text is still readable meanwhile.', 'scroll-craft-wp' ),
					'legacy'    => __( 'This section cannot stay pinned while it animates, because the Elementor section or column around it clips scrolling. Click it, open Advanced → Layout → Overflow and choose "Default".', 'scroll-craft-wp' ),
					/* translators: %s: description of the page element, for example "div.site-content". */
					'theme'     => __( 'This section cannot stay pinned while it animates, because your theme or custom CSS (%s) clips scrolling. Try the "Elementor Full Width" or "Elementor Canvas" page layout in Page Settings, or ask the theme author to set that element\'s overflow to "visible" or "clip".', 'scroll-craft-wp' ),
					'dismiss'   => __( 'Dismiss', 'scroll-craft-wp' ),
					'play'      => __( 'Preview the animation', 'scroll-craft-wp' ),
					'stop'      => __( 'Stop the animation preview', 'scroll-craft-wp' ),
					'playHelp'  => __( 'This is a still view of the arrangement. Press to scroll through the real animation here (your choice is remembered in this browser). Press Esc to stop.', 'scroll-craft-wp' ),
					'stopHelp'  => __( 'The animation is playing. This page now scrolls through it. Press Esc or this button to go back to the still view.', 'scroll-craft-wp' ),
				),
			)
		);
	}
}
