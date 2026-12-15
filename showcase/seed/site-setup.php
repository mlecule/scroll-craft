<?php
/**
 * Site-level setup for the Plugin Lab showcase: front page, navigation, Elementor kit, Hello Elementor footer text and the
 * header/footer styling (WordPress "Additional CSS"; site chrome only, there is no animation code in it).
 *   wp eval-file showcase/seed/site-setup.php        (run after seed-showcase.php)
 * Idempotent. Touches nothing tagged _sc_widget_demo / _sc_lab_demo (the regression fixtures) and no other plugin's content.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
if ( 'local' !== wp_get_environment_type() ) {
	fwrite( STDERR, "refusing: not a local environment\n" );
	exit( 1 );
}
$find = static function ( string $key ): int {
	$p = get_posts( array( 'post_type' => 'page', 'meta_key' => '_sc_showcase', 'meta_value' => $key, 'post_status' => 'publish', 'numberposts' => 1, 'fields' => 'ids' ) );
	return $p ? (int) $p[0] : 0;
};
$home = $find( 'home' );
if ( ! $home ) {
	fwrite( STDERR, "run seed-showcase.php first\n" );
	exit( 1 );
}

// Identity and front page.
update_option( 'blogname', 'Plugin Lab' );
update_option( 'blogdescription', 'A demonstration studio for WordPress plugins' );
update_option( 'show_on_front', 'page' );
update_option( 'page_on_front', $home );
update_option( 'page_for_posts', 0 );
update_option( 'permalink_structure', '/%postname%/' );

// Navigation.
$name = 'Plugin Lab navigation';
$menu = wp_get_nav_menu_object( $name );
if ( $menu ) {
	wp_delete_nav_menu( $menu->term_id );
}
$mid   = wp_create_nav_menu( $name );
$order = 0;
$item  = static function ( int $mid, int $page, string $title, int $parent = 0 ) use ( &$order ): int {
	return (int) wp_update_nav_menu_item( $mid, 0, array(
		'menu-item-type'      => 'post_type',
		'menu-item-object'    => 'page',
		'menu-item-object-id' => $page,
		'menu-item-title'     => $title,
		'menu-item-parent-id' => $parent,
		'menu-item-position'  => ++$order,
		'menu-item-status'    => 'publish',
	) );
};
$item( $mid, $home, 'Home' );
$item( $mid, $find( 'plugins' ), 'Plugins' );
$sc = $item( $mid, $find( 'sc-hub' ), 'Scroll Craft' );
$item( $mid, $find( 'sc-hub' ), 'Overview', $sc );
foreach ( array( 'auto' => 'Aurelio: Automotive', 'arch' => 'Atelier Nord: Architecture', 'adventure' => 'Northbound: Adventure', 'tech' => 'Halden: Technology', 'fitness' => 'Tempo: Fitness', 'hotel' => 'Casa Lumina: Hospitality' ) as $k => $t ) {
	$item( $mid, $find( $k ), $t, $sc );
}
$about = $find( 'about' );
if ( $about ) {
	$item( $mid, $about, 'About the lab' );
}
// Footer menu.
$fname = 'Plugin Lab footer';
$fm    = wp_get_nav_menu_object( $fname );
if ( $fm ) {
	wp_delete_nav_menu( $fm->term_id );
}
$fid = wp_create_nav_menu( $fname );
$order = 0;
$item( $fid, $find( 'plugins' ), 'Plugins' );
$item( $fid, $find( 'sc-hub' ), 'Scroll Craft' );
if ( $about ) {
	$item( $fid, $about, 'About the lab' );
}
set_theme_mod( 'nav_menu_locations', array( 'menu-1' => $mid, 'menu-2' => $fid ) );

// Hello Elementor header/footer (theme settings are theme mods).
set_theme_mod( 'hello_header_logo_display', true );
set_theme_mod( 'hello_header_tagline_display', false );
set_theme_mod( 'hello_header_menu_layout', 'horizontal' );
set_theme_mod( 'hello_footer_copyright_display', true );
set_theme_mod( 'hello_footer_copyright_text', 'Plugin Lab: a local demonstration site. Fictional brands, CC0 photography, no real customer data.' );

// Elementor kit: palette and fonts, so new content starts on-brand.
$kit = (int) get_option( 'elementor_active_kit' );
if ( $kit ) {
	$s = get_post_meta( $kit, '_elementor_page_settings', true );
	$s = is_array( $s ) ? $s : array();
	$s['system_colors'] = array(
		array( '_id' => 'primary', 'title' => 'Primary', 'color' => '#0E1116' ),
		array( '_id' => 'secondary', 'title' => 'Secondary', 'color' => '#4A5058' ),
		array( '_id' => 'text', 'title' => 'Text', 'color' => '#0E1116' ),
		array( '_id' => 'accent', 'title' => 'Accent', 'color' => '#D8FF3E' ),
	);
	$s['system_typography'] = array(
		array( '_id' => 'primary', 'title' => 'Primary', 'typography_typography' => 'custom', 'typography_font_family' => 'Space Grotesk', 'typography_font_weight' => '600' ),
		array( '_id' => 'secondary', 'title' => 'Secondary', 'typography_typography' => 'custom', 'typography_font_family' => 'Inter', 'typography_font_weight' => '400' ),
		array( '_id' => 'text', 'title' => 'Text', 'typography_typography' => 'custom', 'typography_font_family' => 'Inter', 'typography_font_weight' => '400' ),
		array( '_id' => 'accent', 'title' => 'Accent', 'typography_typography' => 'custom', 'typography_font_family' => 'Inter', 'typography_font_weight' => '600' ),
	);
	update_post_meta( $kit, '_elementor_page_settings', $s );
}

// Header and footer styling (Additional CSS for the active theme; site chrome only).
$css = <<<'CSS'
/* Plugin Lab site chrome (header, footer). No animation code. */
body { background: #0e1116; margin: 0; }
#site-header.site-header { background: #0e1116; padding: 16px 0; position: relative; z-index: 20; border-bottom: 1px solid #1d222b; }
#site-header .header-inner { max-width: 1320px; margin: 0 auto; padding: 0 32px; width: 100%; align-items: center; }
#site-header .site-title { font-size: 1.35rem; font-weight: 600; letter-spacing: -0.02em; }
#site-header .site-title a { color: #f6f4ef; text-decoration: none; font-family: "Space Grotesk", system-ui, sans-serif; }
#site-header .site-title a::before { content: ""; display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: #d8ff3e; margin-right: 10px; }
#site-header .site-navigation ul.menu > li > a { color: #cfd3da; font: 500 15px/1 "Inter", system-ui, sans-serif; padding: 10px 16px; text-decoration: none; }
#site-header .site-navigation ul.menu > li > a:hover, #site-header .site-navigation ul.menu > li.current-menu-item > a, #site-header .site-navigation ul.menu > li.current-menu-ancestor > a { color: #d8ff3e; }
#site-header .site-navigation ul.menu li.menu-item-has-children:after { color: #8a919b; font-size: 1.1em; }
#site-header .site-navigation ul.menu li ul { background: #161a21; border: 1px solid #262c36; border-radius: 6px; padding: 6px 0; min-width: 260px; }
#site-header .site-navigation ul.menu li ul li { border: 0; }
#site-header .site-navigation ul.menu li ul a { color: #cfd3da; font: 500 14px/1.3 "Inter", system-ui, sans-serif; padding: 10px 18px; }
#site-header .site-navigation ul.menu li ul a:hover { color: #d8ff3e; background: #1d222b; }
#site-header .site-navigation-toggle-holder .site-navigation-toggle { background: #1d222b; color: #f6f4ef; }
#site-header .site-navigation-dropdown ul.menu li a { background: #161a21; color: #cfd3da; box-shadow: inset 0 -1px 0 #262c36; }
#site-header .site-navigation-dropdown ul.menu li.current-menu-item a { background: #d8ff3e; color: #0e1116; }
#site-footer.site-footer { background: #0e1116; padding: 40px 0; border-top: 1px solid #1d222b; }
#site-footer .footer-inner { max-width: 1320px; margin: 0 auto; padding: 0 32px; width: 100%; align-items: center; gap: 16px; }
#site-footer .copyright p, #site-footer .site-navigation a { color: #8a919b; font: 400 14px/1.5 "Inter", system-ui, sans-serif; }
#site-footer .site-navigation a:hover { color: #d8ff3e; }
/* Links inside content use the lab accent, not the theme's default pink. */
.elementor-widget-text-editor a { color: #4d5f00; text-decoration: underline; text-underline-offset: 3px; }
.elementor-widget-text-editor a:hover { color: #0e1116; }
@media (max-width: 576px) { #site-header .header-inner, #site-footer .footer-inner { padding: 0 20px; } #site-header .site-title { font-size: 1.15rem; } }
CSS;
wp_update_custom_css_post( $css, array( 'stylesheet' => 'hello-elementor' ) );

if ( class_exists( '\Elementor\Plugin' ) ) {
	\Elementor\Plugin::$instance->files_manager->clear_cache();
}
echo "\nSETUP_OK home={$home} menu={$mid}\n";
