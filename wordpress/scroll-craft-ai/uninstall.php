<?php
/**
 * Runs when the add-on is deleted from the Plugins screen.
 *
 * Removes ONLY this add-on's own settings option, its two database tables (limits, spend ledger, authorisation records, audit
 * trail), any transients left by 0.4.0 and its two capabilities. It never touches scenes, presets, pages, posts or the core Scroll Craft plugin's data.
 *
 * @package ScrollCraftAI
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'scroll_craft_ai_settings' );
delete_option( 'scroll_craft_ai_db_version' );

global $wpdb;
// phpcs:disable WordPress.DB.DirectDatabaseQuery
$wpdb->query(
	$wpdb->prepare(
		"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s",
		$wpdb->esc_like( '_transient_scroll_craft_ai_' ) . '%',
		$wpdb->esc_like( '_transient_timeout_scroll_craft_ai_' ) . '%'
	)
);
// The add-on's own two tables (0.5.0+). Names are fixed suffixes on this site's prefix; nothing else is dropped.
foreach ( array( 'scroll_craft_ai_ledger', 'scroll_craft_ai_audit' ) as $scroll_craft_ai_table ) {
	$wpdb->query( 'DROP TABLE IF EXISTS `' . esc_sql( $wpdb->prefix . $scroll_craft_ai_table ) . '`' ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.SchemaChange
}
// phpcs:enable WordPress.DB.DirectDatabaseQuery

if ( function_exists( 'wp_roles' ) ) {
	foreach ( wp_roles()->role_objects as $scroll_craft_ai_role ) {
		$scroll_craft_ai_role->remove_cap( 'scroll_craft_ai_use' );
		$scroll_craft_ai_role->remove_cap( 'scroll_craft_ai_manage' );
	}
}
