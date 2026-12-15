<?php
/**
 * Exports every Scroll Craft section of the showcase pages as a standard Scroll Craft scene exchange file (.json), using the
 * plugin's own exporter. Media are listed by role and file name, never by ID or URL (see docs/SCENE-EXCHANGE.md).
 *   SC_SHOWCASE_SCENES=<repo>/showcase/scenes wp eval-file showcase/seed/export-scenes.php
 * Note: Elementor typography (fonts, sizes) and text width are Elementor styling, not scene data, so they are not in an exchange file.
 */
if ( ! defined( 'ABSPATH' ) || ! class_exists( '\ScrollCraftWP\Scene_Exchange' ) ) {
	exit( 1 );
}
wp_set_current_user( 1 ); // describe_media() checks capabilities; the exporter itself reads only the scene and media metadata.
$out = getenv( 'SC_SHOWCASE_SCENES' ) ? getenv( 'SC_SHOWCASE_SCENES' ) : dirname( __DIR__ ) . '/scenes';
if ( ! is_dir( $out ) ) {
	mkdir( $out, 0777, true );
}
$walk = static function ( array $els, callable $f ) use ( &$walk ): void {
	foreach ( $els as $e ) {
		if ( isset( $e['widgetType'] ) && 'scroll-craft-section' === $e['widgetType'] ) {
			$f( $e );
		}
		if ( ! empty( $e['elements'] ) ) {
			$walk( $e['elements'], $f );
		}
	}
};
$count = 0;
$index = array();
foreach ( get_posts( array( 'post_type' => 'page', 'meta_key' => '_sc_showcase', 'post_status' => 'publish', 'numberposts' => -1, 'orderby' => 'ID', 'order' => 'ASC' ) ) as $page ) {
	$key  = get_post_meta( $page->ID, '_sc_showcase', true );
	$data = json_decode( (string) get_post_meta( $page->ID, '_elementor_data', true ), true );
	if ( ! is_array( $data ) ) {
		continue;
	}
	$n = 0;
	$walk( $data, static function ( array $w ) use ( $key, $page, &$n, &$count, &$index, $out ) {
		++$n;
		$conv  = \ScrollCraftWP\Elementor_Scene::from_settings( $w['settings'] );
		$scene = \ScrollCraftWP\Scene::validate( $conv["scene"] );
		if ( empty( $scene['ok'] ) ) {
			fwrite( STDERR, "invalid scene $key #$n: " . wp_json_encode( $scene['errors'] ?? array() ) . "\n" );
			return;
		}
		$label = $w['settings']['section_label'] ?? ( 'Section ' . $n );
		$name  = sprintf( '%s %02d: %s', $page->post_title, $n, $label );
		$env   = \ScrollCraftWP\Library::export_envelope( $scene["scene"], mb_substr( $name, 0, 80 ), 'Showcase scene from the page "' . $page->post_title . '".' );
		$file  = sprintf( '%s-%02d-%s.json', $key, $n, sanitize_title( $label ) );
		file_put_contents( $out . '/' . $file, \ScrollCraftWP\Scene_Exchange::to_json( $env ) );
		$index[] = $file;
		++$count;
	} );
}
file_put_contents( $out . '/INDEX.txt', implode( "\n", $index ) . "\n" );
echo "EXPORTED $count scenes to $out\n";
