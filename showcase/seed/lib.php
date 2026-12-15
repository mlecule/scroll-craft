<?php
/**
 * Helpers for the Scroll Craft showcase seed. Builds Elementor page data (native widgets and the Scroll Craft widget's own
 * settings, exactly as the Elementor editor would save them) and imports the showcase media. No custom JavaScript, no custom
 * animation code: every animation is a setting of the Scroll Craft Elementor widget.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}

final class SCS {
	/** @var array<string,array{id:int,url:string}> */
	public static array $media = array();
	private static int $n = 0;

	public static function id(): string {
		++self::$n;
		return substr( md5( 'sc-showcase-' . self::$n ), 0, 8 );
	}

	/* ---------------------------------------------------------------- media */

	/**
	 * Imports (or reuses) one asset from the showcase assets folder into the Media Library.
	 */
	public static function import( string $dir, string $rel, string $key, string $alt = '' ): void {
		$existing = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'any', 'meta_key' => '_sc_showcase_asset', 'meta_value' => $key, 'numberposts' => 1, 'fields' => 'ids' ) );
		if ( $existing ) {
			self::$media[ $key ] = array( 'id' => (int) $existing[0], 'url' => (string) wp_get_attachment_url( $existing[0] ) );
			return;
		}
		$file = $dir . '/' . $rel;
		if ( ! is_readable( $file ) ) {
			fwrite( STDERR, "missing asset $rel\n" );
			return;
		}
		$tmp = wp_tempnam( basename( $rel ) );
		copy( $file, $tmp );
		$att = media_handle_sideload( array( 'name' => 'sc-showcase-' . basename( $rel ), 'tmp_name' => $tmp ), 0 );
		if ( is_wp_error( $att ) ) {
			fwrite( STDERR, $key . ': ' . $att->get_error_message() . "\n" );
			return;
		}
		update_post_meta( $att, '_sc_showcase_asset', $key );
		if ( '' !== $alt ) {
			update_post_meta( $att, '_wp_attachment_image_alt', $alt );
		}
		self::$media[ $key ] = array( 'id' => (int) $att, 'url' => (string) wp_get_attachment_url( $att ) );
	}

	/** Media control value for a key. */
	public static function m( string $key ): array {
		if ( ! isset( self::$media[ $key ] ) ) {
			fwrite( STDERR, "unknown media key $key\n" );
			return array( 'id' => 0, 'url' => '' );
		}
		return self::$media[ $key ];
	}

	/* ------------------------------------------------------------ primitives */

	public static function pct( $v ): array {
		return array( 'unit' => '%', 'size' => $v );
	}
	public static function size( $v, string $unit = 'px' ): array {
		return array( 'unit' => $unit, 'size' => $v, 'sizes' => array() );
	}
	public static function pad( $t, $r = null, $b = null, $l = null, string $unit = 'px' ): array {
		$r = null === $r ? $t : $r;
		$b = null === $b ? $t : $b;
		$l = null === $l ? $r : $l;
		return array( 'unit' => $unit, 'top' => (string) $t, 'right' => (string) $r, 'bottom' => (string) $b, 'left' => (string) $l, 'isLinked' => false );
	}


	/** A full-bleed, zero-padding, zero-gap container (for stacking Scroll Craft sections). */
	public static function full( array $children, array $extra = array() ): array {
		return self::box( array_merge( array(
			'content_width'  => 'full',
			'flex_direction' => 'column',
			'padding'        => self::pad( 0 ),
			'margin'         => self::pad( 0 ),
			'flex_gap'       => array( 'column' => '0', 'row' => '0', 'isLinked' => true, 'unit' => 'px' ),
		), $extra ), $children );
	}

	/**
	 * A "look": palette and type for the Scroll Craft sections of one concept.
	 * $c = [canvas, ink, accent]; $f = [heading font, heading weight, body font, body weight, heading transform, heading letter-spacing px, heading line-height em].
	 * Returns fn( size, extra ) => widget settings. size: xl | lg | md | sm (headline scale, in vw, with tablet and phone steps).
	 */
	public static function look( array $c, array $f ): callable {
		return static function ( string $size = 'lg', array $extra = array() ) use ( $c, $f ): array {
			$scale = array(
				'xl' => array( 9.5, 12, 15 ),
				'lg' => array( 5.6, 7.6, 11 ),
				'md' => array( 3.8, 5.6, 8.6 ),
				'sm' => array( 2.7, 4.2, 7 ),
			);
			list( $d, $t, $m ) = $scale[ $size ];
			$s = array(
				'color_canvas'  => $c[0],
				'color_ink'     => $c[1],
				'color_accent'  => $c[2],
				'text_align_mobile' => 'left',
			);
			$s = array_merge( $s, self::type( 'heading', $f[0], $f[1], self::size( $d, 'vw' ), array(
				'font_size_tablet' => self::size( $t, 'vw' ),
				'font_size_mobile' => self::size( $m, 'vw' ),
				'line_height'      => self::size( $f[6] ?? 1.04, 'em' ),
				'letter_spacing'   => self::size( $f[5] ?? 0 ),
				'text_transform'   => $f[4] ?? 'none',
			) ) );
			$s = array_merge( $s, self::type( 'text', $f[2], $f[3], self::size( 20 ), array(
				'font_size_tablet' => self::size( 19 ),
				'font_size_mobile' => self::size( 17 ),
				'line_height'      => self::size( 1.6, 'em' ),
			) ) );
			$s = array_merge( $s, self::type( 'button', $f[2], '600', self::size( 15 ), array(
				'letter_spacing' => self::size( 1.6 ),
				'text_transform' => 'uppercase',
			) ) );
			return array_merge( $s, $extra );
		};
	}

	/**
	 * Where centred-style text sits. rc.2 fixed SC-S1 (centred text pushed off-screen at 860 px and below), so the pages use the
	 * centred position they were designed with. SC_SHOWCASE_LEFT=1 rebuilds them with the rc.1 workaround (bottom-left).
	 */
	public static function pos(): string {
		return getenv( 'SC_SHOWCASE_LEFT' ) ? 'left' : 'center';
	}

	/** Merge raw widget-row settings (for example the rc.2 'More options' switch) into a layer. */
	public static function adv( array $layer, array $raw ): array {
		return array_merge( $layer, $raw );
	}

	/** An Elementor container. */
	public static function box( array $settings, array $children, bool $inner = false ): array {
		return array( 'id' => self::id(), 'elType' => 'container', 'isInner' => $inner, 'settings' => $settings, 'elements' => $children );
	}
	/** Any widget. */
	public static function widget( string $type, array $settings = array() ): array {
		return array( 'id' => self::id(), 'elType' => 'widget', 'widgetType' => $type, 'settings' => $settings, 'elements' => array() );
	}

	/** The Scroll Craft widget. */
	public static function sc( array $settings, array $layers ): array {
		$settings['layers'] = $layers;
		return self::widget( 'scroll-craft-section', $settings );
	}

	/* ----------------------------------------------------- Scroll Craft layers */

	private static function timing( array $row, $at, $off ): array {
		$row['appears_at'] = self::pct( $at );
		if ( null !== $off ) {
			$row['disappears_at'] = self::pct( $off );
		}
		$row['_id'] = self::id();
		return $row;
	}
	/** Heading layer. $o: effect (rise|reveal|kinetic), fx, ease, level, name. */
	public static function h( string $text, $at = 5, $off = null, array $o = array() ): array {
		return self::timing( array_filter( array(
			'layer_type'     => 'heading',
			'layer_text'     => $text,
			'heading_level'  => (string) ( $o['level'] ?? '2' ),
			'effect_heading' => $o['effect'] ?? 'rise',
			'layer_fx'       => $o['fx'] ?? null,
			'layer_ease'     => $o['ease'] ?? null,
			'layer_name'     => $o['name'] ?? null,
		), static fn( $v ) => null !== $v ), $at, $off );
	}
	public static function p( string $text, $at = 25, $off = null, array $o = array() ): array {
		return self::timing( array_filter( array(
			'layer_type'  => 'text',
			'layer_text'  => $text,
			'effect_text' => $o['effect'] ?? 'rise',
			'layer_fx'    => $o['fx'] ?? null,
			'layer_ease'  => $o['ease'] ?? null,
			'layer_name'  => $o['name'] ?? null,
		), static fn( $v ) => null !== $v ), $at, $off );
	}
	public static function btn( string $text, string $url, $at = 60, $off = null, array $o = array() ): array {
		return self::timing( array_filter( array(
			'layer_type'  => 'button',
			'layer_text'  => $text,
			'button_link' => array( 'url' => $url ),
			'layer_fx'    => $o['fx'] ?? null,
			'layer_ease'  => $o['ease'] ?? null,
			'layer_name'  => $o['name'] ?? null,
		), static fn( $v ) => null !== $v ), $at, $off );
	}
	/** Picture layer. $o: alt, caption (as $text), effect (rise|reveal), dir, depth, scale, rotate, fx, ease, name. */
	public static function pic( string $key, string $alt, $at = 5, $off = null, array $o = array(), string $caption = '' ): array {
		return self::timing( array_filter( array(
			'layer_type'      => 'image',
			'layer_text'      => $caption,
			'layer_picture'   => self::m( $key ),
			'layer_alt'       => $alt,
			'effect_image'    => $o['effect'] ?? null,
			'layer_direction' => $o['dir'] ?? null,
			'layer_depth'     => $o['depth'] ?? null,
			'layer_scale_to'  => $o['scale'] ?? null,
			'layer_rotate_to' => $o['rotate'] ?? null,
			'layer_fx'        => $o['fx'] ?? null,
			'layer_ease'      => $o['ease'] ?? null,
			'layer_name'      => $o['name'] ?? null,
		), static fn( $v ) => null !== $v ), $at, $off );
	}
	public static function stat( string $label, $value, string $suffix = '', $at = 20, $off = null, array $o = array() ): array {
		return self::timing( array_filter( array(
			'layer_type'  => 'stat',
			'layer_text'  => $label,
			'stat_value'  => $value,
			'stat_suffix' => $suffix,
			'layer_fx'    => $o['fx'] ?? null,
			'layer_ease'  => $o['ease'] ?? null,
			'layer_name'  => $o['name'] ?? null,
		), static fn( $v ) => null !== $v ), $at, $off );
	}

	/** Typography group value (heading, text or button) for the Scroll Craft widget. $which: heading|text|button. */
	public static function type( string $which, string $family, $weight = '', $size = null, array $more = array() ): array {
		$p = 'typo_' . $which . '_';
		$s = array( $p . 'typography' => 'custom', $p . 'font_family' => $family );
		if ( '' !== $weight ) {
			$s[ $p . 'font_weight' ] = (string) $weight;
		}
		if ( null !== $size ) {
			$s[ $p . 'font_size' ] = is_array( $size ) ? $size : self::size( $size );
		}
		foreach ( $more as $k => $v ) {
			$s[ $p . $k ] = $v;
		}
		return $s;
	}

	/* ------------------------------------------------- native Elementor pieces */

	public static function heading( string $text, array $o = array() ): array {
		$s = array( 'title' => $text, 'header_size' => $o['tag'] ?? 'h2' );
		if ( isset( $o['color'] ) ) {
			$s['title_color'] = $o['color'];
		}
		if ( isset( $o['align'] ) ) {
			$s['align'] = $o['align'];
		}
		if ( isset( $o['align_mobile'] ) ) {
			$s['align_mobile'] = $o['align_mobile'];
		}
		$s['typography_typography'] = 'custom';
		$s['typography_font_family'] = $o['font'] ?? 'Inter';
		$s['typography_font_weight'] = (string) ( $o['weight'] ?? '600' );
		$s['typography_font_size']   = self::size( $o['size'] ?? 40 );
		if ( isset( $o['size_tablet'] ) ) {
			$s['typography_font_size_tablet'] = self::size( $o['size_tablet'] );
		}
		if ( isset( $o['size_mobile'] ) ) {
			$s['typography_font_size_mobile'] = self::size( $o['size_mobile'] );
		}
		$s['typography_line_height'] = self::size( $o['lh'] ?? 1.1, 'em' );
		if ( isset( $o['ls'] ) ) {
			$s['typography_letter_spacing'] = self::size( $o['ls'] );
		}
		if ( isset( $o['transform'] ) ) {
			$s['typography_text_transform'] = $o['transform'];
		}
		if ( isset( $o['style'] ) ) {
			$s['typography_font_style'] = $o['style'];
		}
		return self::widget( 'heading', $s );
	}
	public static function text( string $html, array $o = array() ): array {
		$s = array( 'editor' => $html );
		if ( isset( $o['color'] ) ) {
			$s['text_color'] = $o['color'];
		}
		if ( isset( $o['align'] ) ) {
			$s['align'] = $o['align'];
		}
		$s['typography_typography']  = 'custom';
		$s['typography_font_family'] = $o['font'] ?? 'Inter';
		$s['typography_font_weight'] = (string) ( $o['weight'] ?? '400' );
		$s['typography_font_size']   = self::size( $o['size'] ?? 18 );
		if ( isset( $o['size_mobile'] ) ) {
			$s['typography_font_size_mobile'] = self::size( $o['size_mobile'] );
		}
		$s['typography_line_height'] = self::size( $o['lh'] ?? 1.65, 'em' );
		if ( isset( $o['ls'] ) ) {
			$s['typography_letter_spacing'] = self::size( $o['ls'] );
		}
		if ( isset( $o['transform'] ) ) {
			$s['typography_text_transform'] = $o['transform'];
		}
		return self::widget( 'text-editor', $s );
	}
	public static function button( string $text, string $url, array $o = array() ): array {
		return self::widget( 'button', array(
			'text'                    => $text,
			'link'                    => array( 'url' => $url ),
			'align'                   => $o['align'] ?? 'left',
			'background_color'        => $o['bg'] ?? '#111111',
			'button_text_color'       => $o['color'] ?? '#ffffff',
			'border_radius'           => array( 'unit' => 'px', 'top' => (string) ( $o['radius'] ?? 0 ), 'right' => (string) ( $o['radius'] ?? 0 ), 'bottom' => (string) ( $o['radius'] ?? 0 ), 'left' => (string) ( $o['radius'] ?? 0 ), 'isLinked' => true ),
			'text_padding'            => self::pad( $o['py'] ?? 16, $o['px'] ?? 34 ),
			'typography_typography'   => 'custom',
			'typography_font_family'  => $o['font'] ?? 'Inter',
			'typography_font_weight'  => (string) ( $o['weight'] ?? '600' ),
			'typography_font_size'    => self::size( $o['size'] ?? 14 ),
			'typography_letter_spacing' => self::size( $o['ls'] ?? 1.5 ),
			'typography_text_transform' => $o['transform'] ?? 'uppercase',
		) );
	}
	public static function image( string $key, array $o = array() ): array {
		$s = array( 'image' => self::m( $key ), 'image_size' => 'large' );
		if ( isset( $o['radius'] ) ) {
			$s['image_border_radius'] = array( 'unit' => 'px', 'top' => (string) $o['radius'], 'right' => (string) $o['radius'], 'bottom' => (string) $o['radius'], 'left' => (string) $o['radius'], 'isLinked' => true );
		}
		if ( isset( $o['link'] ) ) {
			$s['link_to'] = 'custom';
			$s['link']    = array( 'url' => $o['link'] );
		}
		return self::widget( 'image', $s );
	}
	public static function spacer( $h = 60, string $unit = 'px' ): array {
		return self::widget( 'spacer', array( 'space' => self::size( $h, $unit ) ) );
	}
	public static function divider( string $color = '#888888', int $w = 60 ): array {
		return self::widget( 'divider', array( 'style' => 'solid', 'weight' => self::size( 2 ), 'color' => $color, 'width' => self::size( $w ) ) );
	}

	/** Full-bleed section container with a colour (and optional photo + dark overlay). */
	public static function band( array $children, array $o = array() ): array {
		$s = array(
			'content_width'  => 'full',
			'flex_direction' => $o['dir'] ?? 'column',
			'padding'        => self::pad( $o['pt'] ?? 110, $o['pr'] ?? 40, $o['pb'] ?? 110, $o['pl'] ?? 40 ),
			'padding_tablet' => self::pad( $o['pt_t'] ?? 80, 32, $o['pb_t'] ?? 80, 32 ),
			'padding_mobile' => self::pad( $o['pt_m'] ?? 60, 22, $o['pb_m'] ?? 60, 22 ),
		);
		if ( isset( $o['bg'] ) ) {
			$s['background_background'] = 'classic';
			$s['background_color']      = $o['bg'];
		}
		if ( isset( $o['photo'] ) ) {
			$s['background_background']   = 'classic';
			$s['background_image']        = self::m( $o['photo'] );
			$s['background_position']     = 'center center';
			$s['background_size']         = 'cover';
			$s['background_overlay_background'] = 'classic';
			$s['background_overlay_color']      = $o['overlay'] ?? '#000000';
			$s['background_overlay_opacity']    = array( 'unit' => 'px', 'size' => $o['opacity'] ?? 0.5, 'sizes' => array() );
		}
		if ( isset( $o['minh'] ) ) {
			$s['min_height'] = self::size( $o['minh'], 'vh' );
		}
		if ( isset( $o['justify'] ) ) {
			$s['flex_justify_content'] = $o['justify'];
		}
		if ( isset( $o['align'] ) ) {
			$s['flex_align_items'] = $o['align'];
		}
		if ( isset( $o['gap'] ) ) {
			$s['flex_gap'] = array( 'column' => (string) $o['gap'], 'row' => (string) $o['gap'], 'isLinked' => true, 'unit' => 'px' );
		}
		return self::box( $s, $children );
	}
	/** A centred max-width column inside a band. */
	public static function col( array $children, int $max = 1180, array $o = array() ): array {
		$s = array(
			'content_width'  => 'boxed',
			'boxed_width'    => self::size( $max ),
			'flex_direction' => $o['dir'] ?? 'column',
			'width'          => self::size( 100, '%' ),
		);
		if ( isset( $o['gap'] ) ) {
			$s['flex_gap'] = array( 'column' => (string) $o['gap'], 'row' => (string) $o['gap'], 'isLinked' => true, 'unit' => 'px' );
		}
		if ( isset( $o['align'] ) ) {
			$s['flex_align_items'] = $o['align'];
		}
		if ( isset( $o['justify'] ) ) {
			$s['flex_justify_content'] = $o['justify'];
		}
		if ( ! empty( $o['row'] ) ) {
			$s['flex_direction']        = 'row';
			$s['flex_direction_mobile'] = 'column';
			$s['flex_direction_tablet'] = $o['tablet_row'] ?? 'column';
			$s['flex_wrap']             = 'wrap';
		}
		return self::box( $s, $children, true );
	}
	/** A flex child with a width (% desktop, 100% on tablet/mobile). */
	public static function cell( array $children, $w = 50, array $o = array() ): array {
		$s = array(
			'content_width'  => 'full',
			'width'          => self::size( $w, '%' ),
			'width_tablet'   => self::size( $o['w_t'] ?? 100, '%' ),
			'width_mobile'   => self::size( 100, '%' ),
			'flex_direction' => 'column',
		);
		if ( isset( $o['gap'] ) ) {
			$s['flex_gap'] = array( 'column' => (string) $o['gap'], 'row' => (string) $o['gap'], 'isLinked' => true, 'unit' => 'px' );
		}
		if ( isset( $o['bg'] ) ) {
			$s['background_background'] = 'classic';
			$s['background_color']      = $o['bg'];
		}
		if ( isset( $o['pad'] ) ) {
			$s['padding'] = self::pad( $o['pad'] );
		}
		if ( isset( $o['justify'] ) ) {
			$s['flex_justify_content'] = $o['justify'];
		}
		return self::box( $s, $children, true );
	}

	/* -------------------------------------------------------------- publishing */

	/**
	 * Creates one page. $def: title, slug, parent (id), template, content (elements), excerpt, order.
	 */
	public static function page( array $def ): int {
		$meta = array(
			'_sc_showcase'              => $def['key'],
			'_elementor_edit_mode'      => 'builder',
			'_elementor_template_type'  => 'wp-page',
			'_elementor_version'        => ELEMENTOR_VERSION,
			'_wp_page_template'         => $def['template'] ?? 'elementor_header_footer',
			'_elementor_page_settings'  => array( 'hide_title' => 'yes' ),
		);
		$pid = wp_insert_post( array(
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'post_author'  => 1,
			'post_title'   => $def['title'],
			'post_name'    => $def['slug'],
			'post_parent'  => $def['parent'] ?? 0,
			'menu_order'   => $def['order'] ?? 0,
			'post_excerpt' => $def['excerpt'] ?? '',
			'post_content' => '',
			'meta_input'   => $meta,
		), true );
		if ( is_wp_error( $pid ) ) {
			fwrite( STDERR, $pid->get_error_message() . "\n" );
			exit( 1 );
		}
		update_post_meta( $pid, '_elementor_data', wp_slash( wp_json_encode( $def['content'] ) ) );
		return (int) $pid;
	}
}
