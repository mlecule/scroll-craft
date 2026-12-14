<?php
/**
 * Upgrade-matrix content, created while an OLD plugin version is active, checked after upgrade/rollback.
 *   wp eval-file upgrade-content.php create <scene-schema-version 1|2|3> <elementor 0|1>   prints UPG_JSON:{ids}
 *   wp eval-file upgrade-content.php check  <ids-json>                                       prints UPG_JSON:{result}
 * Synthetic content only. Creates posts tagged _sc_upgrade_matrix (never _sc_widget_demo / _sc_lab_demo); `clean` removes them.
 * Local/disposable environments only.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( 'local' !== wp_get_environment_type() ) {
	fwrite( STDERR, "refusing: not a local environment\n" );
	exit( 1 );
}
$mode = $args[0] ?? '';
$tag  = '_sc_upgrade_matrix';
$out  = array();

if ( 'clean' === $mode ) {
	foreach ( get_posts( array( 'post_type' => 'any', 'meta_key' => $tag, 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $old ) {
		wp_delete_post( $old, true );
	}
	echo 'UPG_JSON:' . wp_json_encode( array( 'cleaned' => true ) ) . "\n";
	return;
}

if ( 'create' === $mode ) {
	$schema = (int) ( $args[1] ?? 1 );
	$elem   = (int) ( $args[2] ?? 0 );
	$scene  = array(
		'version' => $schema,
		'span'    => 3,
		'align'   => 'left',
		'palette' => array( 'canvas' => '#101820', 'ink' => '#f5f5f5', 'accent' => '#e0a030' ),
		'layers'  => array(
			array( 'type' => 'heading', 'text' => 'Matrix headline v' . $schema, 'level' => 2, 'effect' => 'rise', 'from' => 0.05 ),
			array( 'type' => 'text', 'text' => 'Matrix body copy', 'effect' => 'rise', 'from' => 0.3 ),
			array( 'type' => 'button', 'text' => 'Matrix go', 'url' => 'https://example.com/go', 'from' => 0.55 ),
		),
	);
	if ( $schema >= 2 ) {
		$scene['layers'][0]['name'] = 'Main title';
		$scene['spans']             = array( 'tablet' => 2.5, 'mobile' => 2 );
	}
	if ( $schema >= 3 ) {
		$scene['layout'] = 'stage';
		$scene['layers'][] = array( 'type' => 'stat', 'text' => 'Matrix stat', 'value' => 42, 'suffix' => '%', 'from' => 0.7 );
	}
	$block = '<!-- wp:scroll-craft/section ' . wp_json_encode( array( 'scene' => $scene ) ) . ' /-->';
	$mk    = static function ( array $a ) use ( $tag ): int {
		$id = wp_insert_post( wp_slash( $a + array( 'post_status' => 'publish' ) ), true );
		if ( is_wp_error( $id ) ) {
			fwrite( STDERR, $id->get_error_message() . "\n" );
			exit( 1 );
		}
		update_post_meta( $id, $tag, 1 );
		return (int) $id;
	};
	$out['block_page'] = $mk( array( 'post_type' => 'page', 'post_title' => 'Upg block page', 'post_content' => $block ) );
	$out['scene']      = $mk( array( 'post_type' => 'scroll_craft_scene', 'post_title' => 'Upg scene', 'post_content' => $block ) );
	$out['code_page']  = $mk( array( 'post_type' => 'page', 'post_title' => 'Upg shortcode page', 'post_content' => '[scroll_craft id="' . $out['scene'] . '"]' ) );
	if ( $elem && defined( 'ELEMENTOR_VERSION' ) ) {
		$id    = static fn( string $n ): string => substr( md5( 'upg-' . $n ), 0, 8 );
		$data  = array(
			array(
				'id'       => $id( 'c' ),
				'elType'   => 'container',
				'isInner'  => false,
				'settings' => array( 'content_width' => 'full' ),
				'elements' => array(
					array(
						'id'         => $id( 'w' ),
						'elType'     => 'widget',
						'widgetType' => 'scroll-craft-section',
						'settings'   => array(
							'layers'        => array(
								array( 'layer_type' => 'heading', 'layer_text' => 'Matrix elementor headline', 'heading_level' => '2', 'effect_heading' => 'rise', 'appears_at' => array( 'unit' => '%', 'size' => 5 ), '_id' => $id( 'l1' ) ),
								array( 'layer_type' => 'text', 'layer_text' => 'Matrix elementor body', 'effect_text' => 'rise', 'appears_at' => array( 'unit' => '%', 'size' => 30 ), '_id' => $id( 'l2' ) ),
							),
							'scroll_length' => 3,
						),
						'elements'   => array(),
					),
				),
			),
		);
		$out['elementor_page'] = $mk( array( 'post_type' => 'page', 'post_title' => 'Upg elementor page', 'post_content' => '' ) );
		update_post_meta( $out['elementor_page'], '_elementor_edit_mode', 'builder' );
		update_post_meta( $out['elementor_page'], '_elementor_template_type', 'wp-page' );
		update_post_meta( $out['elementor_page'], '_elementor_version', ELEMENTOR_VERSION );
		update_post_meta( $out['elementor_page'], '_elementor_data', wp_slash( wp_json_encode( $data ) ) );
	}
	$out['schema']  = $schema;
	$out['version'] = defined( 'SCROLL_CRAFT_WP_VERSION' ) ? SCROLL_CRAFT_WP_VERSION : null;
	echo 'UPG_JSON:' . wp_json_encode( $out ) . "\n";
	return;
}

if ( 'check' === $mode ) {
	// Rendering is checked over HTTP by upgrade-matrix.mjs (the block and shortcode only render in a real front-end request).
	$ids = json_decode( (string) ( $args[1] ?? '{}' ), true );
	$res = array( 'version' => defined( 'SCROLL_CRAFT_WP_VERSION' ) ? SCROLL_CRAFT_WP_VERSION : null, 'active' => is_plugin_active( 'scroll-craft-wp/scroll-craft-wp.php' ), 'problems' => array() );
	if ( ! $res['active'] ) {
		$res['problems'][] = 'plugin not active';
	}
	if ( isset( $ids['scene'] ) && 'scroll_craft_scene' !== get_post_type( (int) $ids['scene'] ) ) {
		$res['problems'][] = 'scene post lost its type';
	}
	if ( isset( $ids['scene'] ) && 'publish' !== get_post_status( (int) $ids['scene'] ) ) {
		$res['problems'][] = 'scene is no longer published';
	}
	$res['ok'] = array() === $res['problems'];
	echo 'UPG_JSON:' . wp_json_encode( $res ) . "\n";
	return;
}
fwrite( STDERR, "usage: create|check|clean\n" );
exit( 1 );
