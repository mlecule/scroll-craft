<?php
/**
 * Runs when the plugin is deleted from the Plugins screen.
 *
 * By default this removes ONLY the plugin's own bookkeeping option. The scenes
 * and every page or post that uses a Scroll Craft section are the site owner's
 * content and are never deleted unless the owner opts in explicitly by adding
 *
 *     define( 'SCROLL_CRAFT_WP_DELETE_DATA', true );
 *
 * to wp-config.php BEFORE deleting the plugin. Even then only saved scenes are
 * removed; blocks inside pages are left alone (they simply stop rendering).
 *
 * @package ScrollCraftWP
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'scroll_craft_wp_version' );
delete_transient( 'scroll_craft_wp_activated' );

if ( defined( 'SCROLL_CRAFT_WP_DELETE_DATA' ) && true === SCROLL_CRAFT_WP_DELETE_DATA ) {
	$scroll_craft_wp_scene_ids = get_posts(
		array(
			'post_type'      => 'scroll_craft_scene',
			'post_status'    => 'any',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'no_found_rows'  => true,
		)
	);
	foreach ( $scroll_craft_wp_scene_ids as $scroll_craft_wp_scene_id ) {
		wp_delete_post( (int) $scroll_craft_wp_scene_id, true );
	}
	// The owner's own saved presets are scenes in all but name: removed on the same opt-in.
	$scroll_craft_wp_preset_ids = get_posts(
		array(
			'post_type'      => 'scroll_craft_preset',
			'post_status'    => 'any',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'no_found_rows'  => true,
		)
	);
	foreach ( $scroll_craft_wp_preset_ids as $scroll_craft_wp_preset_id ) {
		wp_delete_post( (int) $scroll_craft_wp_preset_id, true );
	}
}
