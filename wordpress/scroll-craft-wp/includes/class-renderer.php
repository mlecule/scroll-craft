<?php
/**
 * Server-side scene renderer.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Turns a VALIDATED scene into semantic markup carrying the data-sc-* attributes
 * the shared engine reads. The engine never builds DOM: everything a visitor,
 * a search engine or a screen reader needs is here, in the HTML, whether or not
 * any script runs.
 *
 * Every dynamic value is escaped at the point of output. Scenes are validated
 * first, but escaping does not rely on that.
 */
final class Renderer {

	/**
	 * Count of sections rendered in this request, for unique IDs.
	 *
	 * @var int
	 */
	private static int $counter = 0;

	/**
	 * Reset the counter (tests only).
	 */
	public static function reset_counter(): void {
		self::$counter = 0;
	}

	/**
	 * Format a 0..1 number for a data attribute.
	 *
	 * @param float|int $n Number.
	 */
	private static function num( $n ): string {
		$s = rtrim( rtrim( number_format( (float) $n, 4, '.', '' ), '0' ), '.' );
		return '' === $s ? '0' : $s;
	}

	/**
	 * Build an attribute string from an array, escaping every value. Used when
	 * no WordPress block context supplies its own builder.
	 *
	 * @param array<string,string> $attrs Attributes.
	 */
	private static function attribute_string( array $attrs ): string {
		$out = '';
		foreach ( $attrs as $name => $value ) {
			$out .= ' ' . $name . '="' . esc_attr( $value ) . '"';
		}
		return ltrim( $out );
	}

	/**
	 * A colour that is safe inside a style attribute. The validator already
	 * guarantees this; the renderer enforces it again so it never relies on its caller.
	 *
	 * @param mixed  $value    Candidate.
	 * @param string $fallback Used when the candidate is not #rrggbb.
	 */
	private static function colour( $value, string $fallback ): string {
		return ( is_string( $value ) && 1 === preg_match( '/^#[0-9a-f]{6}$/Di', $value ) ) ? strtolower( $value ) : $fallback;
	}

	/**
	 * Render a scene.
	 *
	 * @param array<string,mixed> $scene      A scene returned by Scene::validate().
	 * @param Media_Source        $media      Media lookup.
	 * @param callable|null       $attributes Receives the root element's attributes (array) and
	 *                                        returns an ESCAPED attribute string. The block passes
	 *                                        get_block_wrapper_attributes() so core's alignment and
	 *                                        class supports are merged in one class attribute.
	 * @return string HTML.
	 */
	public static function render( array $scene, Media_Source $media, ?callable $attributes = null ): string {
		++self::$counter;

		$palette = $scene['palette'];
		$bg      = $scene['background'];
		$style   = sprintf(
			'--sc-canvas:%1$s;--sc-ink:%2$s;--sc-accent:%3$s;--sc-overlay:%4$s;',
			self::colour( $palette['canvas'], '#0b0c10' ),
			self::colour( $palette['ink'], '#f4f2ef' ),
			self::colour( $palette['accent'], '#d8ff3e' ),
			self::num( $bg['overlay'] )
		);

		$copy_class = 'sc-copy sc-copy--' . ( 'center' === $scene['align'] ? 'center' : ( 'right' === $scene['align'] ? 'trail' : 'lead' ) );

		$media_html = self::background_html( $bg, $media );

		$layers = '';
		foreach ( $scene['layers'] as $layer ) {
			// Hidden layers stay in the saved scene (so they can be switched back on) but are never rendered.
			if ( ! empty( $layer['hidden'] ) ) {
				continue;
			}
			$layers .= self::layer_html( $layer );
		}

		$root = array(
			'id'                => 'scroll-craft-' . self::$counter,
			'class'             => 'sc-root scroll-craft' . ( '' !== $media_html ? ' scroll-craft--media' : '' ),
			'style'             => $style,
			'data-scroll-craft' => '1',
		);
		if ( '' !== $scene['title'] ) {
			$root['aria-label'] = $scene['title'];
		}
		$spans = isset( $scene['spans'] ) && is_array( $scene['spans'] ) ? $scene['spans'] : array();
		if ( isset( $spans['tablet'] ) || isset( $spans['mobile'] ) ) {
			// Per-device scroll length. frontend.js copies the right one onto the pinned act and remounts
			// when the window crosses a breakpoint. Elementor overrides the breakpoints with its own.
			$tablet                       = isset( $spans['tablet'] ) ? (float) $spans['tablet'] : (float) $scene['span'];
			$mobile                       = isset( $spans['mobile'] ) ? (float) $spans['mobile'] : $tablet;
			$root['data-sc-span-desktop'] = self::num( $scene['span'] );
			$root['data-sc-span-tablet']  = self::num( $tablet );
			$root['data-sc-span-mobile']  = self::num( $mobile );
			$root['data-sc-bp-tablet']    = '1024';
			$root['data-sc-bp-mobile']    = '767';
		}
		$attr_string = null !== $attributes ? (string) $attributes( $root ) : self::attribute_string( $root );

		// $attr_string is escaped by WordPress or attribute_string(); $media_html by Media /
		// background_html(); $layers per element in layer_html().
		return '<section ' . $attr_string . '>' .
			'<div data-sc-act="pin" data-sc-span="' . esc_attr( self::num( $scene['span'] ) ) . '">' .
			'<div class="sc-stage">' . $media_html . '<div class="' . esc_attr( $copy_class ) . '">' . $layers . '</div></div>' .
			'</div></section>';
	}

	/**
	 * Number of layers that will be shown.
	 *
	 * @param array<string,mixed> $scene Validated scene.
	 */
	public static function visible_layers( array $scene ): int {
		$n = 0;
		foreach ( $scene['layers'] as $layer ) {
			if ( empty( $layer['hidden'] ) ) {
				++$n;
			}
		}
		return $n;
	}

	/**
	 * Background markup: poster image and/or scrub video, plus the overlay.
	 *
	 * @param array<string,mixed> $bg    Normalised background.
	 * @param Media_Source        $media Media lookup.
	 * @return string Escaped HTML ('' for a plain colour).
	 */
	private static function background_html( array $bg, Media_Source $media ): string {
		$html = '';
		if ( 'image' === $bg['type'] && $bg['image'] ) {
			$html = $media->image_html( (int) $bg['image'], 'sc-stage__poster' );
		} elseif ( 'video' === $bg['type'] && $bg['video'] ) {
			$url = $media->video_url( (int) $bg['video'] );
			if ( null !== $url ) {
				if ( $bg['poster'] ) {
					$html .= $media->image_html( (int) $bg['poster'], 'sc-stage__poster' );
				}
				// The engine fetches the clip itself (blob URL, scrubbed by scroll). Without
				// JavaScript or under reduced motion it is never loaded and the poster holds.
				$html .= '<video data-sc-scrub data-sc-src="' . esc_url( $url ) . '" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video>';
			}
		}
		if ( '' === $html ) {
			return '';
		}
		return $html . '<div class="scroll-craft__overlay" aria-hidden="true"></div>';
	}

	/**
	 * One layer.
	 *
	 * @param array<string,mixed> $l Normalised layer.
	 * @return string Escaped HTML.
	 */
	private static function layer_html( array $l ): string {
		$cue = self::num( $l['from'] ) . ( null !== $l['to'] ? ' ' . self::num( $l['to'] ) : '' );

		$attrs = ' data-sc-cue="' . esc_attr( $cue ) . '"';
		if ( 'reveal' === $l['effect'] ) {
			$attrs .= ' data-sc-reveal="up"';
		} elseif ( 'kinetic' === $l['effect'] ) {
			$attrs .= ' data-sc-kinetic="words"';
		}

		if ( 'heading' === $l['type'] ) {
			$tag = 'h' . (int) $l['level'];
			return '<' . $tag . ' class="sc-display sc-display--md"' . $attrs . '>' . esc_html( $l['text'] ) . '</' . $tag . '>';
		}
		if ( 'button' === $l['type'] ) {
			return '<p class="scroll-craft__action"' . $attrs . '><a class="scroll-craft__button" href="' . esc_url( $l['url'] ) . '">' . esc_html( $l['text'] ) . '</a></p>';
		}
		$lines = array_map( 'esc_html', explode( "\n", $l['text'] ) );
		return '<p class="sc-body"' . $attrs . '>' . implode( '<br>', $lines ) . '</p>';
	}
}
