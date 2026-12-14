<?php
/**
 * Detects whether the core Scroll Craft plugin is present and new enough.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * The add-on needs the core's public PHP API. When it is missing or too old the add-on does nothing but show a notice.
 */
final class Core_Check {

	public const MIN_VERSION = '0.3.0';

	private const CLASSES = array(
		'ScrollCraftWP\\Scene',
		'ScrollCraftWP\\Scenes',
		'ScrollCraftWP\\Library',
		'ScrollCraftWP\\Presets',
		'ScrollCraftWP\\Scene_Exchange',
	);

	/**
	 * Why the core is not usable, without translating anything (safe to call before `init`): ok, core_missing, core_too_old or core_incomplete.
	 */
	public static function code(): string {
		if ( ! defined( 'SCROLL_CRAFT_WP_VERSION' ) ) {
			return 'core_missing';
		}
		if ( version_compare( (string) constant( 'SCROLL_CRAFT_WP_VERSION' ), self::MIN_VERSION, '<' ) ) { // @phpstan-ignore if.alwaysFalse (the real constant comes from the installed core plugin)
			return 'core_too_old';
		}
		foreach ( self::CLASSES as $class ) {
			if ( ! class_exists( $class ) ) {
				return 'core_incomplete';
			}
		}
		foreach ( array( array( 'ScrollCraftWP\\Scene', 'validate' ), array( 'ScrollCraftWP\\Scene', 'to_input' ), array( 'ScrollCraftWP\\Presets', 'create' ), array( 'ScrollCraftWP\\Library', 'create_scene_post' ) ) as $m ) {
			if ( ! method_exists( $m[0], $m[1] ) ) {
				return 'core_incomplete';
			}
		}
		return 'ok';
	}

	/**
	 * Status with a translated message. Call this at `init` or later (translations are not loadable earlier).
	 *
	 * @return array{ok:bool,code:string,message:string}
	 */
	public static function status(): array {
		$code    = self::code();
		$version = defined( 'SCROLL_CRAFT_WP_VERSION' ) ? (string) constant( 'SCROLL_CRAFT_WP_VERSION' ) : '';
		switch ( $code ) {
			case 'ok':
				$message = '';
				break;
			case 'core_missing':
				$message = __( 'Scroll Craft AI needs the Scroll Craft plugin. Install and activate Scroll Craft first. Until then this add-on does nothing.', 'scroll-craft-ai' );
				break;
			case 'core_too_old':
				/* translators: 1: required Scroll Craft version, 2: installed version. */
				$message = sprintf( __( 'Scroll Craft AI needs Scroll Craft %1$s or newer. Version %2$s is installed. Until it is updated this add-on does nothing.', 'scroll-craft-ai' ), self::MIN_VERSION, $version );
				break;
			default:
				$message = __( 'The installed Scroll Craft does not provide what this add-on needs. Reinstall or update Scroll Craft. Until then this add-on does nothing.', 'scroll-craft-ai' );
		}
		return array(
			'ok'      => 'ok' === $code,
			'code'    => $code,
			'message' => $message,
		);
	}
}
