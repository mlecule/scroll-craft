<?php
/**
 * Plugin bootstrap.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Decides what to register. Order: core present and new enough, else a notice only; kill switch, else a notice only;
 * the settings screen (so an administrator can switch it on); and, only while switched on, the REST routes and abilities.
 */
final class Plugin {

	/**
	 * Run on plugins_loaded.
	 */
	public static function boot(): void {
		// Runs on plugins_loaded, before translations can load: nothing is translated here; messages are built when the notice prints.
		if ( 'ok' !== Core_Check::code() ) {
			self::notice_later( 'error', static fn(): string => Core_Check::status()['message'] );
			return;
		}
		if ( Settings::kill_switch() ) {
			self::notice_later( 'warning', static fn(): string => __( 'Scroll Craft AI is switched off by the SCROLL_CRAFT_AI_DISABLED constant or environment variable.', 'scroll-craft-ai' ) );
			return;
		}
		Admin::init();
		if ( Settings::enabled() ) {
			Rest::init();
			Abilities::init();
		}
	}

	/**
	 * Show a notice to people who can manage plugins.
	 *
	 * @param string   $type    error|warning.
	 * @param callable $message Builds the (translated) message when the notice prints.
	 */
	private static function notice_later( string $type, callable $message ): void {
		add_action(
			'admin_notices',
			static function () use ( $type, $message ): void {
				if ( ! current_user_can( 'activate_plugins' ) ) {
					return;
				}
				echo '<div class="notice notice-' . esc_attr( $type ) . '"><p>' . esc_html( (string) $message() ) . '</p></div>';
			}
		);
	}
}
