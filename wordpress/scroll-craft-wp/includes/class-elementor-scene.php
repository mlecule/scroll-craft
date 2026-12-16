<?php
/**
 * Turns Elementor widget settings into a Scroll Craft scene.
 *
 * Pure logic with no Elementor or WordPress dependency beyond the translation
 * helper, so it is unit tested without a site. The widget is only a friendly
 * form: everything it produces goes through Scene::validate() like a block or
 * shortcode scene does, so there is one schema, one validator and one renderer.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Maps widget settings to a scene plus plain-language notes for the editor.
 */
final class Elementor_Scene {

	/**
	 * Replace colour controls that point at an Elementor global colour by that colour's current value.
	 *
	 * Elementor stores a chosen global as a reference in `__globals__` (for example `globals/colors?id=primary`) and does NOT
	 * resolve it in get_settings_for_display(). The scene needs a plain `#rrggbb`, so the reference is looked up in the palette
	 * the caller reads from the active kit. A reference that is unknown, or whose colour is not a plain hex value (for example
	 * one with transparency), leaves the control's own value untouched.
	 *
	 * @param array<string,mixed>  $settings Widget settings.
	 * @param array<string,string> $palette  Global colour id => colour, from the active kit.
	 * @return array<string,mixed>
	 */
	public static function resolve_global_colors( array $settings, array $palette ): array {
		$globals = isset( $settings['__globals__'] ) && is_array( $settings['__globals__'] ) ? $settings['__globals__'] : array();
		foreach ( array( 'color_canvas', 'color_ink', 'color_accent' ) as $key ) {
			$ref = $globals[ $key ] ?? '';
			if ( ! is_string( $ref ) || 1 !== preg_match( '#^globals/colors\?id=([A-Za-z0-9_-]{1,40})$#D', $ref, $m ) ) {
				continue;
			}
			$hex = $palette[ $m[1] ] ?? '';
			if ( 1 === preg_match( '/^#[0-9a-fA-F]{6}$/D', $hex ) ) {
				$settings[ $key ] = strtolower( $hex );
			}
		}
		return $settings;
	}

	/**
	 * Convert settings.
	 *
	 * @param array<string,mixed> $s Widget settings (Elementor's get_settings_for_display()).
	 * @return array{scene:array<string,mixed>,notes:array<int,string>,spans:array{desktop:float,tablet:float,mobile:float},map:array<int,int>}
	 */
	public static function from_settings( array $s ): array {
		$notes  = array();
		$layers = array();
		$map    = array();

		$raw_layers = isset( $s['layers'] ) && is_array( $s['layers'] ) ? array_values( $s['layers'] ) : array();
		if ( count( $raw_layers ) > Scene::MAX_LAYERS ) {
			$notes[] = sprintf(
				/* translators: %d: maximum number of text items. */
				__( 'A section can hold up to %d text items. The extra ones are not shown.', 'scroll-craft-wp' ),
				Scene::MAX_LAYERS
			);
			$raw_layers = array_slice( $raw_layers, 0, Scene::MAX_LAYERS );
		}

		foreach ( $raw_layers as $i => $l ) {
			if ( ! is_array( $l ) ) {
				continue;
			}
			$n    = $i + 1;
			$type = isset( $l['layer_type'] ) && in_array( $l['layer_type'], Scene::LAYER_TYPES, true ) ? $l['layer_type'] : 'text';
			$text = self::clean_text( isset( $l['layer_text'] ) ? $l['layer_text'] : '', 'text' === $type );
			if ( '' === $text && 'image' !== $type ) {
				/* translators: %d: position of the text item in the list. */
				$notes[] = sprintf( __( 'Item %d is empty, so it is not shown.', 'scroll-craft-wp' ), $n );
				continue;
			}
			$max = 'heading' === $type ? Scene::HEADING_MAX : ( 'button' === $type ? Scene::BUTTON_MAX : ( 'image' === $type ? Scene::CAPTION_MAX : ( 'stat' === $type ? Scene::STAT_LABEL_MAX : Scene::TEXT_MAX ) ) );
			if ( mb_strlen( $text, 'UTF-8' ) > $max ) {
				$text = mb_substr( $text, 0, $max, 'UTF-8' );
				/* translators: 1: position of the text item, 2: maximum characters. */
				$notes[] = sprintf( __( 'Item %1$d was shortened to %2$d characters, the most this kind of item can hold.', 'scroll-craft-wp' ), $n, $max );
			}

			$layer = array(
				'type' => $type,
				'text' => $text,
			);
			$name  = self::clean_text( isset( $l['layer_name'] ) ? $l['layer_name'] : '', false );
			if ( '' !== $name ) {
				$layer['name'] = mb_substr( $name, 0, Scene::NAME_MAX, 'UTF-8' );
			}
			if ( isset( $l['layer_hidden'] ) && 'yes' === $l['layer_hidden'] ) {
				$layer['hidden'] = true;
			}

			if ( 'heading' === $type ) {
				$level           = isset( $l['heading_level'] ) ? (int) $l['heading_level'] : 2;
				$layer['level']  = ( $level >= 2 && $level <= 4 ) ? $level : 2;
				$layer['effect'] = self::pick( isset( $l['effect_heading'] ) ? $l['effect_heading'] : '', array( 'rise', 'reveal', 'kinetic' ) );
			} elseif ( 'text' === $type ) {
				$layer['effect'] = self::pick( isset( $l['effect_text'] ) ? $l['effect_text'] : '', array( 'rise', 'reveal' ) );
			} elseif ( 'stat' === $type ) {
				$value           = isset( $l['stat_value'] ) && is_numeric( $l['stat_value'] ) ? (int) round( (float) $l['stat_value'] ) : 0;
				$layer['value']  = max( 0, min( Scene::STAT_VALUE_MAX, $value ) );
				$layer['effect'] = 'rise';
				$prefix          = self::clean_text( isset( $l['stat_prefix'] ) ? $l['stat_prefix'] : '', false );
				if ( '' !== $prefix ) {
					$layer['prefix'] = mb_substr( $prefix, 0, Scene::SUFFIX_MAX, 'UTF-8' );
				}
				$suffix = self::clean_text( isset( $l['stat_suffix'] ) ? $l['stat_suffix'] : '', false );
				if ( '' !== $suffix ) {
					$layer['suffix'] = mb_substr( $suffix, 0, Scene::SUFFIX_MAX, 'UTF-8' );
				}
			} elseif ( 'image' === $type ) {
				$layer['effect'] = self::pick( isset( $l['effect_image'] ) ? $l['effect_image'] : '', array( 'rise', 'reveal' ) );
				$id              = self::media_id( isset( $l['layer_picture'] ) ? $l['layer_picture'] : null );
				$alt             = self::clean_text( isset( $l['layer_alt'] ) ? $l['layer_alt'] : '', false );
				$decor           = isset( $l['layer_decorative'] ) && 'yes' === $l['layer_decorative'];
				if ( ! $id ) {
					/* translators: %d: position of the item. */
					$notes[]         = sprintf( __( 'Item %d is a picture with no image chosen yet, so it is not shown. Click "Choose picture".', 'scroll-craft-wp' ), $n );
					$layer['hidden'] = true;
				} else {
					$layer['image'] = $id;
					if ( $decor ) {
						$layer['decorative'] = true;
					} elseif ( '' === $alt ) {
						/* translators: %d: position of the item. */
						$notes[]         = sprintf( __( 'Item %d is a picture without a description, so it is not shown. Describe what the picture shows for people who cannot see it, or mark it decorative.', 'scroll-craft-wp' ), $n );
						$layer['hidden'] = true;
					} else {
						$layer['alt'] = mb_substr( $alt, 0, Scene::ALT_MAX, 'UTF-8' );
					}
				}
				if ( 'reveal' === $layer['effect'] ) {
					$dir = self::pick( isset( $l['layer_direction'] ) ? $l['layer_direction'] : '', Scene::DIRECTIONS );
					if ( 'up' !== $dir ) {
						$layer['direction'] = $dir;
					}
				}
				$depth = isset( $l['layer_depth'] ) && is_numeric( $l['layer_depth'] ) ? max( -60, min( 60, (float) $l['layer_depth'] ) ) / 100 : 0;
				if ( 0.0 !== (float) $depth ) {
					$layer['depth'] = round( $depth, 2 );
				}
				$sc = isset( $l['layer_scale_to'] ) && is_numeric( $l['layer_scale_to'] ) ? (float) $l['layer_scale_to'] : 0;
				if ( $sc > 0 ) {
					$layer['scaleTo'] = round( max( 50, min( 250, $sc ) ) / 100, 2 );
				}
				$ro = isset( $l['layer_rotate_to'] ) && is_numeric( $l['layer_rotate_to'] ) ? (float) $l['layer_rotate_to'] : 0.0;
				if ( 0.0 !== $ro ) {
					$layer['rotateTo'] = round( max( -30, min( 30, $ro ) ), 1 );
				}
			} else {
				$url = self::link( $l );
				if ( '' === $url ) {
					/* translators: %d: position of the button in the list. */
					$notes[] = sprintf( __( 'Item %d is a button without a valid link, so it is not shown. Paste a full address that starts with https://, or use a # anchor, mailto: or tel: link.', 'scroll-craft-wp' ), $n );
					continue;
				}
				$layer['url']    = $url;
				$layer['effect'] = 'rise';
			}

			// Advanced options only count while their switch is on, so a stray value never changes a simple piece.
			if ( isset( $l['layer_advanced'] ) && 'yes' === $l['layer_advanced'] ) {
				if ( 'image' !== $type ) {
					if ( isset( $l['layer_together'] ) && 'yes' === $l['layer_together'] && $i > 0 ) {
						$layer['together'] = true;
					}
					$size = self::percent( isset( $l['layer_size'] ) ? $l['layer_size'] : null, 50, 250, 100 );
					if ( abs( $size - 1.0 ) > 0.001 ) {
						$layer['textSize'] = round( $size, 2 );
					}
					$al = isset( $l['layer_align'] ) ? $l['layer_align'] : '';
					if ( is_string( $al ) && in_array( $al, Scene::HALIGN, true ) ) {
						$layer['align'] = $al;
					}
				} else {
					foreach ( array(
						'layer_x' => array( 'x', 0, 100 ),
						'layer_y' => array( 'y', 0, 100 ),
						'layer_w' => array( 'w', 8, 100 ),
					) as $setting => $def ) {
						$raw = isset( $l[ $setting ] ) && is_array( $l[ $setting ] ) ? ( $l[ $setting ]['size'] ?? '' ) : '';
						if ( is_numeric( $raw ) ) {
							$layer[ $def[0] ] = round( max( $def[1], min( $def[2], (float) $raw ) ), 2 );
						}
					}
				}
			}

			$ease = self::pick( isset( $l['layer_ease'] ) ? $l['layer_ease'] : '', Scene::EASES, 'smooth' );
			if ( 'smooth' !== $ease ) {
				$layer['ease'] = $ease;
			}
			$fx = self::pick( isset( $l['layer_fx'] ) ? $l['layer_fx'] : '', Scene::FXS, 'rise' );
			if ( 'rise' !== $fx ) {
				$layer['fx'] = $fx;
			}
			$from          = self::percent( isset( $l['appears_at'] ) ? $l['appears_at'] : null, 0, 95, min( 5 + $i * 15, 90 ) );
			$layer['from'] = $from;
			$until         = self::percent( isset( $l['disappears_at'] ) ? $l['disappears_at'] : null, 0, 100, 0 );
			if ( $until > 0 ) {
				if ( $until > $from && $until >= 0.02 ) {
					$layer['to'] = $until;
				} else {
					/* translators: %d: position of the text item. */
					$notes[] = sprintf( __( 'Item %d is set to disappear before it appears, so it will stay on screen. Set "Disappears at" higher than "Appears at", or 0 to keep it.', 'scroll-craft-wp' ), $n );
				}
			}
			$layers[] = $layer;
			$map[]    = $i;
		}

		$spans = self::spans( $s );

		$scene  = array(
			'version' => Scene::VERSION,
			'span'    => $spans['desktop'],
			'align'   => self::pick( isset( $s['text_position'] ) ? $s['text_position'] : '', array( 'left', 'center', 'right' ), 'left' ),
			'layers'  => $layers,
		);
		$layout = self::pick( isset( $s['scene_layout'] ) ? $s['scene_layout'] : '', array_values( array_diff( Scene::LAYOUTS, array( 'free' ) ) ), 'stage' ); // Free placement is not an Elementor control.
		if ( 'stage' !== $layout ) {
			$scene['layout'] = $layout;
		}
		if ( isset( $s['motion_control'] ) && 'yes' === $s['motion_control'] ) {
			$scene['motionControl'] = true;
		}

		if ( abs( $spans['tablet'] - $spans['desktop'] ) > 0.001 || abs( $spans['mobile'] - $spans['desktop'] ) > 0.001 ) {
			$scene['spans'] = array(
				'tablet' => $spans['tablet'],
				'mobile' => $spans['mobile'],
			);
		}

		$title = self::clean_text( isset( $s['section_label'] ) ? $s['section_label'] : '', false );
		if ( '' !== $title ) {
			$scene['title'] = mb_substr( $title, 0, Scene::TITLE_MAX, 'UTF-8' );
		}

		$design = self::design_from_settings( $s, $layout, $notes );
		if ( $design ) {
			$scene['design'] = $design;
		}

		$palette = array();
		foreach ( array(
			'canvas' => 'color_canvas',
			'ink'    => 'color_ink',
			'accent' => 'color_accent',
		) as $key => $setting ) {
			$hex = self::hex( isset( $s[ $setting ] ) ? $s[ $setting ] : '' );
			if ( '' !== $hex ) {
				$palette[ $key ] = $hex;
			}
		}
		if ( $palette ) {
			$scene['palette'] = $palette;
		}

		$bg = self::background( $s, $notes );
		if ( $bg ) {
			$scene['background'] = $bg;
		}

		return array(
			'scene' => $scene,
			'notes' => $notes,
			'spans' => $spans,
			'map'   => $map,
		);
	}

	/**
	 * The reverse mapping: widget settings that reproduce a validated scene.
	 *
	 * This is what lets a preset, a saved scene (shortcode or Gutenberg) or an
	 * imported file be loaded into an Elementor widget. Media are set only when the
	 * scene holds attachment IDs of this site; `$media_url` resolves the preview URL.
	 *
	 * @param array<string,mixed>       $scene     Validated scene.
	 * @param callable(int):string|null $media_url Returns a URL for an attachment ID.
	 * @return array<string,mixed>
	 */
	public static function to_settings( array $scene, ?callable $media_url = null ): array {
		$layers = array();
		foreach ( $scene['layers'] as $i => $l ) {
			$row = array(
				'_id'           => substr( md5( 'sc-layer-' . $i . '-' . $l['text'] ), 0, 7 ),
				'layer_type'    => $l['type'],
				'layer_text'    => $l['text'],
				'layer_name'    => (string) ( $l['name'] ?? '' ),
				'layer_hidden'  => ! empty( $l['hidden'] ) ? 'yes' : '',
				'layer_ease'    => (string) ( $l['ease'] ?? 'smooth' ),
				'layer_fx'      => (string) ( $l['fx'] ?? 'rise' ),
				'appears_at'    => array(
					'unit' => '%',
					'size' => (int) round( $l['from'] * 100 ),
				),
				'disappears_at' => array(
					'unit' => '%',
					'size' => null !== $l['to'] ? (int) round( $l['to'] * 100 ) : 0,
				),
			);
			if ( 'heading' === $l['type'] ) {
				$row['heading_level']  = (string) $l['level'];
				$row['effect_heading'] = $l['effect'];
			} elseif ( 'text' === $l['type'] ) {
				$row['effect_text'] = $l['effect'];
			} elseif ( 'stat' === $l['type'] ) {
				$row['stat_value']  = (int) $l['value'];
				$row['stat_suffix'] = (string) $l['suffix'];
				$row['stat_prefix'] = (string) ( $l['prefix'] ?? '' );
			} elseif ( 'image' === $l['type'] ) {
				$row['effect_image']     = $l['effect'];
				$row['layer_alt']        = (string) $l['alt'];
				$row['layer_decorative'] = ! empty( $l['decorative'] ) ? 'yes' : '';
				$row['layer_direction']  = (string) $l['direction'];
				$row['layer_depth']      = (int) round( (float) $l['depth'] * 100 );
				$row['layer_scale_to']   = null !== $l['scaleTo'] ? (int) round( (float) $l['scaleTo'] * 100 ) : '';
				$row['layer_rotate_to']  = null !== $l['rotateTo'] ? (float) $l['rotateTo'] : '';
				if ( ! empty( $l['image'] ) ) {
					$row['layer_picture'] = array(
						'id'  => (int) $l['image'],
						'url' => null !== $media_url ? $media_url( (int) $l['image'] ) : '',
					);
				}
			} else {
				$row['button_link'] = array(
					'url'               => (string) $l['url'],
					'is_external'       => '',
					'nofollow'          => '',
					'custom_attributes' => '',
				);
			}
			$adv = ! empty( $l['together'] ) || isset( $l['textSize'] ) || ! empty( $l['align'] ) || isset( $l['x'] ) || isset( $l['y'] ) || isset( $l['w'] );
			if ( $adv ) {
				$row['layer_advanced'] = 'yes';
				$row['layer_together'] = ! empty( $l['together'] ) ? 'yes' : '';
				$row['layer_align']    = (string) ( $l['align'] ?? '' );
				if ( isset( $l['textSize'] ) ) {
					$row['layer_size'] = array(
						'unit' => '%',
						'size' => (int) round( (float) $l['textSize'] * 100 ),
					);
				}
				foreach ( array(
					'x' => 'layer_x',
					'y' => 'layer_y',
					'w' => 'layer_w',
				) as $k => $setting ) {
					if ( isset( $l[ $k ] ) ) {
						$row[ $setting ] = array(
							'unit' => '%',
							'size' => $l[ $k ],
						);
					}
				}
			}
			$layers[] = $row;
		}
		$bg       = $scene['background'];
		$settings = array(
			'layers'               => $layers,
			'section_label'        => $scene['title'],
			'scroll_length'        => $scene['span'],
			'scroll_length_tablet' => $scene['spans']['tablet'] ?? '',
			'scroll_length_mobile' => $scene['spans']['mobile'] ?? '',
			'text_position'        => $scene['align'],
			'scene_layout'         => (string) ( $scene['layout'] ?? 'stage' ),
			'motion_control'       => ! empty( $scene['motionControl'] ) ? 'yes' : '',
			'color_canvas'         => $scene['palette']['canvas'],
			'color_ink'            => $scene['palette']['ink'],
			'color_accent'         => $scene['palette']['accent'],
			'bg_type'              => $bg['type'],
			'bg_overlay'           => array(
				'unit' => '%',
				'size' => (int) round( $bg['overlay'] * 100 ),
			),
		);
		$settings = array_merge( $settings, self::design_to_settings( isset( $scene['design'] ) && is_array( $scene['design'] ) ? $scene['design'] : array() ) );
		if ( ! empty( $bg['want'] ) && 'color' === $bg['type'] ) {
			// The intent survives: the panel shows the type again and asks for the file.
			$settings['bg_type'] = $bg['want'];
		}
		$media = static function ( $id ) use ( $media_url ): array {
			return array(
				'id'  => (int) $id,
				'url' => null !== $media_url ? $media_url( (int) $id ) : '',
			);
		};
		if ( ! empty( $bg['image'] ) ) {
			$settings['bg_image'] = $media( $bg['image'] );
		}
		if ( ! empty( $bg['video'] ) ) {
			$settings['bg_video'] = $media( $bg['video'] );
		}
		if ( ! empty( $bg['poster'] ) ) {
			$settings['bg_poster'] = $media( $bg['poster'] );
		}
		return $settings;
	}

	/**
	 * Scroll length per device, falling back from mobile to tablet to desktop.
	 *
	 * @param array<string,mixed> $s Settings.
	 * @return array{desktop:float,tablet:float,mobile:float}
	 */
	public static function spans( array $s ): array {
		$clamp   = static function ( $v, float $fallback ): float {
			if ( ! is_numeric( $v ) ) {
				return $fallback;
			}
			return max( Scene::SPAN_MIN, min( Scene::SPAN_MAX, round( (float) $v, 2 ) ) );
		};
		$desktop = $clamp( isset( $s['scroll_length'] ) ? $s['scroll_length'] : null, 3.0 );
		$tablet  = $clamp( isset( $s['scroll_length_tablet'] ) ? $s['scroll_length_tablet'] : null, $desktop );
		$mobile  = $clamp( isset( $s['scroll_length_mobile'] ) ? $s['scroll_length_mobile'] : null, $tablet );
		return array(
			'desktop' => $desktop,
			'tablet'  => $tablet,
			'mobile'  => $mobile,
		);
	}

	/**
	 * Background settings to a scene background, or null for a plain colour.
	 *
	 * @param array<string,mixed> $s     Settings.
	 * @param array<int,string>   $notes Notes (appended to).
	 * @return array<string,mixed>|null
	 */
	private static function background( array $s, array &$notes ): ?array {
		$type    = isset( $s['bg_type'] ) ? $s['bg_type'] : 'color';
		$overlay = round( self::percent( isset( $s['bg_overlay'] ) ? $s['bg_overlay'] : null, 0, 85, 35 ), 2 );

		if ( 'image' === $type ) {
			$id = self::media_id( isset( $s['bg_image'] ) ? $s['bg_image'] : null );
			if ( ! $id ) {
				$notes[] = __( 'Background is set to Image, but no image is chosen yet. Click "Choose image" in the Background section.', 'scroll-craft-wp' );
				return array(
					'type'    => 'color',
					'overlay' => $overlay,
					'want'    => 'image',
				);
			}
			return array(
				'type'    => 'image',
				'image'   => $id,
				'overlay' => $overlay,
			);
		}
		if ( 'video' === $type ) {
			$id = self::media_id( isset( $s['bg_video'] ) ? $s['bg_video'] : null );
			if ( ! $id ) {
				$notes[] = __( 'Background is set to Video, but no video is chosen yet. Click "Choose video" in the Background section.', 'scroll-craft-wp' );
				return array(
					'type'    => 'color',
					'overlay' => $overlay,
					'want'    => 'video',
				);
			}
			$bg     = array(
				'type'    => 'video',
				'video'   => $id,
				'overlay' => $overlay,
			);
			$poster = self::media_id( isset( $s['bg_poster'] ) ? $s['bg_poster'] : null );
			if ( $poster ) {
				$bg['poster'] = $poster;
			} else {
				$notes[] = __( 'Tip: add a cover image for the video. Visitors see it while the video loads, with reduced motion, or if scripts are blocked.', 'scroll-craft-wp' );
			}
			return $bg;
		}
		// A plain colour keeps a non-default overlay so it is still there when a picture is added later.
		if ( abs( $overlay - 0.35 ) > 0.001 ) {
			return array(
				'type'    => 'color',
				'overlay' => $overlay,
			);
		}
		return null;
	}

	/**
	 * A number from an Elementor slider or number setting ({unit,size} or a plain value), or null.
	 *
	 * @param mixed $v Setting.
	 */
	private static function slider( $v ): ?float {
		if ( is_array( $v ) ) {
			$v = $v['size'] ?? null;
		}
		return is_numeric( $v ) ? (float) $v : null;
	}

	/**
	 * The unit of an Elementor slider setting.
	 *
	 * @param mixed  $v        Setting.
	 * @param string $fallback Unit when none is stored.
	 */
	private static function unit_of( $v, string $fallback ): string {
		return ( is_array( $v ) && isset( $v['unit'] ) && is_string( $v['unit'] ) && '' !== $v['unit'] ) ? $v['unit'] : $fallback;
	}

	/**
	 * Design (version 4) from widget settings: vertical position, responsive alignment, text width, relative scale, statistics,
	 * picture proportions and portable typography. Anything that has no portable form is reported in $notes, never dropped silently.
	 *
	 * @param array<string,mixed> $s      Settings.
	 * @param string              $layout Layout.
	 * @param array<int,string>   $notes  Notes (appended to).
	 * @return array<string,mixed>
	 */
	private static function design_from_settings( array $s, string $layout, array &$notes ): array {
		$d = array();
		foreach ( array(
			'vpos'       => 'text_vpos',
			'vposTablet' => 'text_vpos_tablet',
			'vposMobile' => 'text_vpos_mobile',
		) as $key => $setting ) {
			$v = isset( $s[ $setting ] ) ? $s[ $setting ] : '';
			if ( is_string( $v ) && in_array( $v, Scene::VPOS, true ) ) {
				$d[ $key ] = $v;
			}
		}
		foreach ( array(
			'alignTablet' => 'text_position_tablet',
			'alignMobile' => 'text_position_mobile',
		) as $key => $setting ) {
			$v = isset( $s[ $setting ] ) ? $s[ $setting ] : '';
			if ( is_string( $v ) && in_array( $v, Scene::HALIGN, true ) ) {
				$d[ $key ] = $v;
			}
		}
		$scale = self::slider( isset( $s['type_scale'] ) ? $s['type_scale'] : null );
		if ( null !== $scale && abs( $scale - 100 ) > 0.5 ) {
			$d['scale'] = round( max( 50, min( 160, $scale ) ) / 100, 2 );
		}
		$stats = isset( $s['stats_layout'] ) ? $s['stats_layout'] : 'stack';
		if ( is_string( $stats ) && in_array( $stats, Scene::STATS, true ) && 'stack' !== $stats ) {
			$d['stats'] = $stats;
			$cols       = isset( $s['stats_cols'] ) && is_numeric( $s['stats_cols'] ) ? (int) $s['stats_cols'] : 2;
			if ( 'grid' === $stats ) {
				$d['statCols'] = max( 1, min( 4, $cols ) );
			}
		}
		$split = self::slider( isset( $s['split_picture'] ) ? $s['split_picture'] : null );
		if ( 'split' === $layout && null !== $split && abs( $split - 50 ) > 0.5 ) {
			$d['split'] = round( max( 25, min( 75, $split ) ), 1 );
		}
		$ratio = isset( $s['media_ratio'] ) ? $s['media_ratio'] : 'auto';
		if ( is_string( $ratio ) && in_array( $ratio, Scene::RATIOS, true ) && 'auto' !== $ratio ) {
			$d['ratio'] = $ratio;
			$fit        = isset( $s['media_fit'] ) ? $s['media_fit'] : 'cover';
			if ( is_string( $fit ) && 'contain' === $fit ) {
				$d['fit'] = 'contain';
			}
		}
		$mh = self::slider( isset( $s['media_height'] ) ? $s['media_height'] : null );
		if ( null !== $mh && $mh >= 30 ) {
			$d['mediaHeight'] = round( min( 90, $mh ), 1 );
		}

		// Text block width: the scene keeps rem. Pixels convert exactly; percentages and viewport widths are
		// converted for a 1440 px wide screen and reported as approximate.
		$tw = isset( $s['text_width'] ) ? $s['text_width'] : null;
		$tv = self::slider( $tw );
		if ( null !== $tv && $tv > 0 ) {
			$unit = self::unit_of( $tw, 'px' );
			$rem  = 'px' === $unit ? $tv / 16 : ( ( '%' === $unit || 'vw' === $unit ) ? $tv * 0.9 : $tv );
			if ( '%' === $unit || 'vw' === $unit ) {
				$notes[] = __( 'The text block width is set in % or vw. It is exported as an approximate width for a 1440 px screen; use px for an exact width.', 'scroll-craft-wp' );
			}
			$d['measure'] = round( max( 16, min( 80, $rem ) ), 1 );
		}
		if ( isset( $s['text_width_tablet'] ) || isset( $s['text_width_mobile'] ) ) {
			if ( null !== self::slider( isset( $s['text_width_tablet'] ) ? $s['text_width_tablet'] : null ) || null !== self::slider( isset( $s['text_width_mobile'] ) ? $s['text_width_mobile'] : null ) ) {
				$notes[] = __( 'Tablet and mobile text block widths only exist in Elementor; exported scenes use one width (below 860 px the text always spans the screen).', 'scroll-craft-wp' );
			}
		}

		foreach ( array(
			'heading' => 'typo_heading',
			'body'    => 'typo_text',
		) as $key => $prefix ) {
			$t = self::typography_from_settings( $s, $prefix, $notes );
			if ( $t ) {
				$d[ $key ] = $t;
			}
		}
		return $d;
	}

	/**
	 * One Elementor typography group as a portable typography block.
	 *
	 * @param array<string,mixed> $s      Settings.
	 * @param string              $prefix Group name (typo_heading or typo_text).
	 * @param array<int,string>   $notes  Notes (appended to).
	 * @return array<string,mixed>
	 */
	private static function typography_from_settings( array $s, string $prefix, array &$notes ): array {
		$t       = array();
		$globals = isset( $s['__globals__'] ) && is_array( $s['__globals__'] ) ? $s['__globals__'] : array();
		if ( ! empty( $globals[ $prefix . '_typography' ] ) ) {
			$notes[] = __( 'A global typography style is chosen. Global styles live in the Elementor site settings, so their fonts and sizes are not exported; set the typography directly to export it.', 'scroll-craft-wp' );
		}
		$family = isset( $s[ $prefix . '_font_family' ] ) ? $s[ $prefix . '_font_family' ] : '';
		if ( is_string( $family ) && '' !== $family ) {
			if ( 1 === preg_match( Scene::FONT_RE, $family ) ) {
				$t['font'] = $family;
			} else {
				$notes[] = __( 'A font family name has characters scenes do not accept, so the font is not exported.', 'scroll-craft-wp' );
			}
		}
		$w = isset( $s[ $prefix . '_font_weight' ] ) ? $s[ $prefix . '_font_weight' ] : '';
		if ( is_string( $w ) || is_int( $w ) ) {
			$w = strtolower( (string) $w );
			if ( 'normal' === $w ) {
				$w = '400';
			} elseif ( 'bold' === $w ) {
				$w = '700';
			}
			if ( is_numeric( $w ) && (int) $w >= 100 && (int) $w <= 900 && 0 === (int) $w % 100 ) {
				$t['weight'] = (int) $w;
			}
		}
		// Size: the desktop unit decides the scene unit (rem or vw); other devices are converted to it (1440 px reference).
		$desk = isset( $s[ $prefix . '_font_size' ] ) ? $s[ $prefix . '_font_size' ] : null;
		$dv   = self::slider( $desk );
		$px   = null;
		if ( null !== $dv && $dv > 0 ) {
			$du = self::unit_of( $desk, 'px' );
			if ( 'vw' === $du ) {
				$t['unit'] = 'vw';
				$px        = $dv * 14.4;
			} else {
				$t['unit'] = 'rem';
				$px        = ( 'px' === $du ) ? $dv : $dv * 16;
			}
			$t['size'] = round( max( 0.5, min( 24, 'vw' === $du ? $dv : $px / 16 ) ), 2 );
			foreach ( array(
				'sizeTablet' => '_tablet',
				'sizeMobile' => '_mobile',
			) as $key => $suffix ) {
				$raw = isset( $s[ $prefix . '_font_size' . $suffix ] ) ? $s[ $prefix . '_font_size' . $suffix ] : null;
				$v   = self::slider( $raw );
				if ( null === $v || $v <= 0 ) {
					continue;
				}
				$u    = self::unit_of( $raw, $du );
				$pxv  = 'vw' === $u ? $v * 14.4 : ( 'px' === $u ? $v : $v * 16 );
				$conv = 'vw' === $t['unit'] ? $pxv / 14.4 : $pxv / 16;
				if ( $u !== $du && ( 'vw' === $u || 'vw' === $du ) ) {
					$notes[] = __( 'A tablet or mobile font size uses a different unit from the desktop size. It is exported converted for a 1440 px screen.', 'scroll-craft-wp' );
				}
				$t[ $key ] = round( max( 0.5, min( 24, $conv ) ), 2 );
			}
		}
		$lh = isset( $s[ $prefix . '_line_height' ] ) ? $s[ $prefix . '_line_height' ] : null;
		$lv = self::slider( $lh );
		if ( null !== $lv && $lv > 0 ) {
			$lu = self::unit_of( $lh, 'em' );
			if ( 'px' === $lu && null !== $px ) {
				$lv = $lv / $px;
			} elseif ( 'px' === $lu || ( 'rem' === $lu && null === $px ) ) {
				$lv = 0;
			} elseif ( 'rem' === $lu && null !== $px ) {
				$lv = ( $lv * 16 ) / $px;
			}
			if ( $lv > 0 ) {
				$t['lh'] = round( max( 0.8, min( 2.5, $lv ) ), 2 );
			}
		}
		$ls = isset( $s[ $prefix . '_letter_spacing' ] ) ? $s[ $prefix . '_letter_spacing' ] : null;
		$sv = self::slider( $ls );
		if ( null !== $sv && abs( $sv ) > 0.0001 ) {
			$su = self::unit_of( $ls, 'px' );
			$em = null;
			if ( 'em' === $su ) {
				$em = $sv;
			} elseif ( 'px' === $su ) {
				$em = $sv / ( null !== $px ? $px : 16 );
			}
			if ( null !== $em ) {
				$t['ls'] = round( max( -0.1, min( 0.5, $em ) ), 3 );
			}
		}
		$tt = isset( $s[ $prefix . '_text_transform' ] ) ? $s[ $prefix . '_text_transform' ] : '';
		if ( is_string( $tt ) && in_array( $tt, Scene::TRANSFORM, true ) && 'none' !== $tt ) {
			$t['transform'] = $tt;
		}
		return $t;
	}

	/**
	 * The widget settings for a scene's design (the inverse of design_from_settings()).
	 *
	 * @param array<string,mixed> $d Normalised design.
	 * @return array<string,mixed>
	 */
	private static function design_to_settings( array $d ): array {
		$o = array();
		foreach ( array(
			'vpos'        => 'text_vpos',
			'vposTablet'  => 'text_vpos_tablet',
			'vposMobile'  => 'text_vpos_mobile',
			'alignTablet' => 'text_position_tablet',
			'alignMobile' => 'text_position_mobile',
		) as $key => $setting ) {
			if ( ! empty( $d[ $key ] ) ) {
				$o[ $setting ] = $d[ $key ];
			}
		}
		if ( isset( $d['scale'] ) ) {
			$o['type_scale'] = array(
				'unit' => '%',
				'size' => (int) round( (float) $d['scale'] * 100 ),
			);
		}
		if ( ! empty( $d['stats'] ) ) {
			$o['stats_layout'] = $d['stats'];
		}
		if ( ! empty( $d['statCols'] ) ) {
			$o['stats_cols'] = (int) $d['statCols'];
		}
		if ( isset( $d['split'] ) ) {
			$o['split_picture'] = array(
				'unit' => '%',
				'size' => $d['split'],
			);
		}
		if ( ! empty( $d['ratio'] ) ) {
			$o['media_ratio'] = $d['ratio'];
		}
		if ( ! empty( $d['fit'] ) ) {
			$o['media_fit'] = $d['fit'];
		}
		if ( isset( $d['mediaHeight'] ) ) {
			$o['media_height'] = array(
				'unit' => '%',
				'size' => $d['mediaHeight'],
			);
		}
		if ( isset( $d['measure'] ) ) {
			$o['text_width'] = array(
				'unit' => 'px',
				'size' => (int) round( (float) $d['measure'] * 16 ),
			);
		}
		foreach ( array(
			'heading' => 'typo_heading',
			'body'    => 'typo_text',
		) as $key => $prefix ) {
			$t = isset( $d[ $key ] ) && is_array( $d[ $key ] ) ? $d[ $key ] : array();
			if ( ! array_filter( $t, static fn( $v ) => null !== $v ) ) {
				continue;
			}
			$o[ $prefix . '_typography' ] = 'custom';
			if ( ! empty( $t['font'] ) ) {
				$o[ $prefix . '_font_family' ] = $t['font'];
			}
			if ( ! empty( $t['weight'] ) ) {
				$o[ $prefix . '_font_weight' ] = (string) $t['weight'];
			}
			$unit = ( isset( $t['unit'] ) && 'vw' === $t['unit'] ) ? 'vw' : 'rem';
			foreach ( array(
				'size'       => '',
				'sizeTablet' => '_tablet',
				'sizeMobile' => '_mobile',
			) as $k => $suffix ) {
				if ( isset( $t[ $k ] ) ) {
					$o[ $prefix . '_font_size' . $suffix ] = array(
						'unit'  => $unit,
						'size'  => $t[ $k ],
						'sizes' => array(),
					);
				}
			}
			if ( isset( $t['lh'] ) ) {
				$o[ $prefix . '_line_height' ] = array(
					'unit'  => 'em',
					'size'  => $t['lh'],
					'sizes' => array(),
				);
			}
			if ( isset( $t['ls'] ) ) {
				$o[ $prefix . '_letter_spacing' ] = array(
					'unit'  => 'em',
					'size'  => $t['ls'],
					'sizes' => array(),
				);
			}
			if ( ! empty( $t['transform'] ) && 'none' !== $t['transform'] ) {
				$o[ $prefix . '_text_transform' ] = $t['transform'];
			}
		}
		return $o;
	}

	/**
	 * Attachment ID from an Elementor media value.
	 *
	 * @param mixed $v Media control value ('id' and 'url').
	 */
	private static function media_id( $v ): int {
		if ( is_array( $v ) && isset( $v['id'] ) && is_numeric( $v['id'] ) && (int) $v['id'] > 0 ) {
			return (int) $v['id'];
		}
		return 0;
	}

	/**
	 * Percentage control (0 to 100) to a 0..1 fraction, bounded.
	 *
	 * @param mixed $v        Value, a number or Elementor slider array ('size').
	 * @param float $min      Minimum percent.
	 * @param float $max      Maximum percent.
	 * @param float $fallback Percent when empty or invalid.
	 */
	private static function percent( $v, float $min, float $max, float $fallback ): float {
		if ( is_array( $v ) ) {
			$v = isset( $v['size'] ) ? $v['size'] : null;
		}
		$p = is_numeric( $v ) ? (float) $v : $fallback;
		$p = max( $min, min( $max, $p ) );
		return round( $p / 100, 4 );
	}

	/**
	 * One of the allowed values, else the first allowed (or the given default).
	 *
	 * @param mixed             $v       Candidate.
	 * @param array<int,string> $allowed Allowed values.
	 * @param string|null       $fallback Fallback.
	 */
	private static function pick( $v, array $allowed, ?string $fallback = null ): string {
		if ( is_string( $v ) && in_array( $v, $allowed, true ) ) {
			return $v;
		}
		return null !== $fallback ? $fallback : $allowed[0];
	}

	/**
	 * Plain text: markup stripped, control characters removed, trimmed.
	 * Newlines are kept only where allowed (paragraph text).
	 *
	 * @param mixed $v         Value.
	 * @param bool  $multiline Keep line breaks.
	 */
	private static function clean_text( $v, bool $multiline ): string {
		if ( ! is_string( $v ) ) {
			return '';
		}
		$v = str_replace( array( "\r\n", "\r" ), "\n", $v );
		// The scene format is plain text and rejects anything that looks like a tag. Elementor users
		// may paste markup; drop the tags and keep the words instead of failing the whole section.
		$v = preg_replace( '/<[^>]*>?/', '', $v ) ?? '';
		$v = preg_replace( $multiline ? '/[\x00-\x09\x0B-\x1F\x7F]/' : '/[\x00-\x1F\x7F]/', $multiline ? '' : ' ', $v ) ?? '';
		if ( ! $multiline ) {
			$v = preg_replace( '/\s+/u', ' ', $v ) ?? '';
		}
		if ( ! mb_check_encoding( $v, 'UTF-8' ) ) {
			return '';
		}
		return trim( $v );
	}

	/**
	 * Colour to #rrggbb, or '' when it is not a plain hex colour.
	 *
	 * @param mixed $v Value.
	 */
	private static function hex( $v ): string {
		if ( ! is_string( $v ) ) {
			return '';
		}
		$v = strtolower( trim( $v ) );
		if ( 1 === preg_match( '/^#[0-9a-f]{3}$/D', $v ) ) {
			return '#' . $v[1] . $v[1] . $v[2] . $v[2] . $v[3] . $v[3];
		}
		if ( 1 === preg_match( '/^#[0-9a-f]{6}$/D', $v ) ) {
			return $v;
		}
		if ( 1 === preg_match( '/^#[0-9a-f]{8}$/D', $v ) ) {
			return substr( $v, 0, 7 );
		}
		return '';
	}

	/**
	 * Link from Elementor's URL control ('url').
	 *
	 * @param array<string,mixed> $l Layer.
	 */
	private static function link( array $l ): string {
		$v = isset( $l['button_link'] ) ? $l['button_link'] : '';
		if ( is_array( $v ) ) {
			$v = isset( $v['url'] ) ? $v['url'] : '';
		}
		$v = is_string( $v ) ? trim( $v ) : '';
		if ( '' === $v ) {
			return '';
		}
		$probe = Scene::validate(
			array(
				'version' => Scene::VERSION,
				'layers'  => array(
					array(
						'type' => 'button',
						'text' => 'x',
						'url'  => $v,
					),
				),
			)
		);
		return $probe['ok'] ? $v : '';
	}
}
