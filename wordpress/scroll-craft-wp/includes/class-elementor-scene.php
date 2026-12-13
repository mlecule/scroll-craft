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
	 * Convert settings.
	 *
	 * @param array<string,mixed> $s Widget settings (Elementor's get_settings_for_display()).
	 * @return array{scene:array<string,mixed>,notes:array<int,string>,spans:array{desktop:float,tablet:float,mobile:float}}
	 */
	public static function from_settings( array $s ): array {
		$notes  = array();
		$layers = array();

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
			$type = isset( $l['layer_type'] ) && in_array( $l['layer_type'], array( 'heading', 'text', 'button' ), true ) ? $l['layer_type'] : 'text';
			$text = self::clean_text( isset( $l['layer_text'] ) ? $l['layer_text'] : '', 'text' === $type );
			if ( '' === $text ) {
				/* translators: %d: position of the text item in the list. */
				$notes[] = sprintf( __( 'Item %d is empty, so it is not shown.', 'scroll-craft-wp' ), $n );
				continue;
			}
			$max = 'heading' === $type ? Scene::HEADING_MAX : ( 'button' === $type ? Scene::BUTTON_MAX : Scene::TEXT_MAX );
			if ( mb_strlen( $text, 'UTF-8' ) > $max ) {
				$text = mb_substr( $text, 0, $max, 'UTF-8' );
				/* translators: 1: position of the text item, 2: maximum characters. */
				$notes[] = sprintf( __( 'Item %1$d was shortened to %2$d characters, the most this kind of item can hold.', 'scroll-craft-wp' ), $n, $max );
			}

			$layer = array(
				'type' => $type,
				'text' => $text,
			);

			if ( 'heading' === $type ) {
				$level           = isset( $l['heading_level'] ) ? (int) $l['heading_level'] : 2;
				$layer['level']  = ( $level >= 2 && $level <= 4 ) ? $level : 2;
				$layer['effect'] = self::pick( isset( $l['effect_heading'] ) ? $l['effect_heading'] : '', array( 'rise', 'reveal', 'kinetic' ) );
			} elseif ( 'text' === $type ) {
				$layer['effect'] = self::pick( isset( $l['effect_text'] ) ? $l['effect_text'] : '', array( 'rise', 'reveal' ) );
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
		}

		$spans = self::spans( $s );

		$scene = array(
			'version' => Scene::VERSION,
			'span'    => $spans['desktop'],
			'align'   => self::pick( isset( $s['text_position'] ) ? $s['text_position'] : '', array( 'left', 'center', 'right' ), 'left' ),
			'layers'  => $layers,
		);

		$title = self::clean_text( isset( $s['section_label'] ) ? $s['section_label'] : '', false );
		if ( '' !== $title ) {
			$scene['title'] = mb_substr( $title, 0, Scene::TITLE_MAX, 'UTF-8' );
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
		);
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
				return null;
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
				return null;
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
		return null;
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
