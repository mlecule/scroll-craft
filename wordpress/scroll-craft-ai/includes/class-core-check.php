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
	 * Status.
	 *
	 * @return array{ok:bool,code:string,message:string}
	 */
	public static function status(): array {
		if ( ! defined( 'SCROLL_CRAFT_WP_VERSION' ) ) {
			return array(
				'ok'      => false,
				'code'    => 'core_missing',
				'message' => __( 'Scroll Craft AI needs the Scroll Craft plugin. Install and activate Scroll Craft first. Until then this add-on does nothing.', 'scroll-craft-ai' ),
			);
		}
		$version = (string) constant( 'SCROLL_CRAFT_WP_VERSION' );
		if ( version_compare( $version, self::MIN_VERSION, '<' ) ) { // @phpstan-ignore if.alwaysFalse (the real constant comes from the installed core plugin)
			return array(
				'ok'      => false,
				'code'    => 'core_too_old',
				/* translators: 1: required Scroll Craft version, 2: installed version. */
				'message' => sprintf( __( 'Scroll Craft AI needs Scroll Craft %1$s or newer. Version %2$s is installed. Until it is updated this add-on does nothing.', 'scroll-craft-ai' ), self::MIN_VERSION, $version ),
			);
		}
		foreach ( self::CLASSES as $class ) {
			if ( ! class_exists( $class ) ) {
				return array(
					'ok'      => false,
					'code'    => 'core_incomplete',
					'message' => __( 'Scroll Craft AI could not find the Scroll Craft classes it needs. Reinstall or update Scroll Craft. Until then this add-on does nothing.', 'scroll-craft-ai' ),
				);
			}
		}
		foreach ( array( array( 'ScrollCraftWP\\Scene', 'validate' ), array( 'ScrollCraftWP\\Scene', 'to_input' ), array( 'ScrollCraftWP\\Presets', 'create' ), array( 'ScrollCraftWP\\Library', 'create_scene_post' ) ) as $m ) {
			if ( ! method_exists( $m[0], $m[1] ) ) {
				return array(
					'ok'      => false,
					'code'    => 'core_incomplete',
					'message' => __( 'The installed Scroll Craft does not provide the API this add-on needs. Update Scroll Craft. Until then this add-on does nothing.', 'scroll-craft-ai' ),
				);
			}
		}
		return array(
			'ok'      => true,
			'code'    => 'ok',
			'message' => '',
		);
	}
}
