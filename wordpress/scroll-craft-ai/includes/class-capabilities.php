<?php
/**
 * Capabilities of the add-on.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * The add-on's two capabilities. scroll_craft_ai_use may use the abilities, the REST routes and the AI preview/send
 * screens; scroll_craft_ai_manage may change the add-on's settings. Both are granted to administrators only, on activation.
 */
final class Capabilities {

	public const USE    = 'scroll_craft_ai_use';
	public const MANAGE = 'scroll_craft_ai_manage';

	/**
	 * Give administrators both capabilities.
	 */
	public static function grant_defaults(): void {
		$role = function_exists( 'get_role' ) ? get_role( 'administrator' ) : null;
		if ( $role ) {
			$role->add_cap( self::USE );
			$role->add_cap( self::MANAGE );
		}
	}
}
