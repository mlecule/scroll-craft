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
	 * Whether the scene being rendered allows the two inline marks (bold and italic).
	 *
	 * @var bool
	 */
	private static bool $inline = false;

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
		self::$inline = ! empty( $scene['inlineFormat'] );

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
		$layout     = self::layout_of( $scene );
		$panelled   = in_array( $layout, array( 'gallery', 'horizontal' ), true );

		// Hidden layers stay in the saved scene (so they can be switched back on) but are never rendered.
		$visible = array();
		foreach ( $scene['layers'] as $layer ) {
			if ( empty( $layer['hidden'] ) ) {
				$visible[] = $layer;
			}
		}

		if ( $panelled ) {
			$body = self::rail_html( $layout, $visible, $media );
		} else {
			$figs  = '';
			$copy  = '';
			foreach ( $visible as $layer ) {
				if ( 'image' === $layer['type'] ) {
					$figs .= self::figure_html( $layer, $media, true );
				} else {
					$copy .= self::layer_html( $layer );
				}
			}
			$body = ( '' !== $figs ? '<div class="scroll-craft__figures">' . $figs . '</div>' : '' ) .
				( '' !== $copy ? '<div class="' . esc_attr( $copy_class ) . '">' . $copy . '</div>' : '' );
		}
		if ( '' === $body && '' === $media_html ) {
			// Nothing renderable (every image missing, say): emit nothing rather than a blank, tall section.
			return '';
		}

		$controls = ! empty( $scene['motionControl'] ) ? self::motion_control_html() : '';

		$root = array(
			'id'                => 'scroll-craft-' . self::$counter,
			// The default stage layout keeps the exact class string of earlier versions.
			'class'             => 'sc-root scroll-craft' . ( 'stage' !== $layout ? ' scroll-craft--layout-' . $layout : '' ) . ( '' !== $media_html ? ' scroll-craft--media' : '' ),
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
		$act = $panelled ? 'pan' : 'pin';
		return '<section ' . $attr_string . '>' .
			'<div data-sc-act="' . $act . '" data-sc-span="' . esc_attr( self::num( $scene['span'] ) ) . '">' .
			'<div class="sc-stage">' . $media_html . $controls . $body . '</div>' .
			'</div></section>';
	}

	/**
	 * The layout of a validated scene (stage when absent: scenes from before 0.4.0).
	 *
	 * @param array<string,mixed> $scene Validated scene.
	 */
	private static function layout_of( array $scene ): string {
		$layout = isset( $scene['layout'] ) && is_string( $scene['layout'] ) ? $scene['layout'] : 'stage';
		return in_array( $layout, Scene::LAYOUTS, true ) ? $layout : 'stage';
	}

	/**
	 * The visible "pause animation" switch (only when the scene asks for it).
	 * frontend.js wires it to ScrollCraft.setMotion; without JavaScript it is hidden by CSS.
	 */
	private static function motion_control_html(): string {
		return '<button type="button" class="scroll-craft__motion" aria-pressed="false" data-sc-motion-toggle data-label-off="' .
			esc_attr__( 'Pause animation', 'scroll-craft-wp' ) . '" data-label-on="' . esc_attr__( 'Resume animation', 'scroll-craft-wp' ) . '">' .
			esc_html__( 'Pause animation', 'scroll-craft-wp' ) . '</button>';
	}

	/**
	 * The horizontal rail (gallery and horizontal layouts): one panel per picture or per layer.
	 *
	 * @param string                           $layout  gallery or horizontal.
	 * @param array<int,array<string,mixed>>   $visible Visible layers.
	 * @param Media_Source                     $media   Media lookup.
	 * @return string Escaped HTML ('' when nothing renders).
	 */
	private static function rail_html( string $layout, array $visible, Media_Source $media ): string {
		$panels = '';
		if ( 'gallery' === $layout ) {
			$intro = '';
			foreach ( $visible as $layer ) {
				if ( 'image' !== $layer['type'] ) {
					$intro .= self::layer_html( $layer, false );
				}
			}
			if ( '' !== $intro ) {
				$panels .= '<div class="scroll-craft__panel scroll-craft__panel--intro">' . $intro . '</div>';
			}
			foreach ( $visible as $layer ) {
				if ( 'image' === $layer['type'] ) {
					$fig = self::figure_html( $layer, $media, false );
					if ( '' !== $fig ) {
						$panels .= '<div class="scroll-craft__panel scroll-craft__panel--figure">' . $fig . '</div>';
					}
				}
			}
		} else {
			foreach ( $visible as $layer ) {
				$inner = 'image' === $layer['type'] ? self::figure_html( $layer, $media, false ) : self::layer_html( $layer, false );
				if ( '' !== $inner ) {
					$panels .= '<div class="scroll-craft__panel scroll-craft__panel--' . esc_attr( 'image' === $layer['type'] ? 'figure' : 'text' ) . '">' . $inner . '</div>';
				}
			}
		}
		if ( '' === $panels ) {
			return '';
		}
		return '<div class="scroll-craft__rail sc-track" data-sc-pan="0.1">' . $panels . '</div>';
	}

	/**
	 * Motion attributes shared by every layer type: easing and entrance.
	 *
	 * @param array<string,mixed> $l Normalised layer.
	 */
	private static function motion_attrs( array $l ): string {
		$a = '';
		if ( ! empty( $l['ease'] ) && 'smooth' !== $l['ease'] && in_array( $l['ease'], Scene::EASES, true ) ) {
			$a .= ' data-sc-ease="' . esc_attr( $l['ease'] ) . '"';
		}
		if ( ! empty( $l['fx'] ) && 'rise' !== $l['fx'] && 'kinetic' !== $l['effect'] && in_array( $l['fx'], Scene::FXS, true ) ) {
			$a .= ' data-sc-fx="' . esc_attr( $l['fx'] ) . '"';
		}
		return $a;
	}

	/**
	 * An image layer: a figure with a real <img> (alternative text from the scene), optional caption,
	 * reveal wipe, parallax depth and scale / rotate motion.
	 *
	 * @param array<string,mixed> $l     Normalised image layer.
	 * @param Media_Source        $media Media lookup.
	 * @param bool                $cued  Whether the figure fades in and out on its own timing.
	 * @return string Escaped HTML, or '' when the attachment is missing or not an allowed image.
	 */
	private static function figure_html( array $l, Media_Source $media, bool $cued ): string {
		$alt = ! empty( $l['decorative'] ) ? '' : (string) $l['alt'];
		$img = $media->image_html( (int) $l['image'], 'scroll-craft__img', $alt );
		if ( '' === $img ) {
			return '';
		}
		$from = (float) $l['from'];
		$to   = null !== $l['to'] ? (float) $l['to'] : 1.0;
		$attrs = '';
		if ( $cued ) {
			$cue    = self::num( $from ) . ( null !== $l['to'] ? ' ' . self::num( $to ) : '' );
			$attrs .= ' data-sc-cue="' . esc_attr( $cue ) . '"' . self::motion_attrs( $l );
		}
		$inner = $img;
		if ( null !== $l['scaleTo'] || null !== $l['rotateTo'] ) {
			$inner = '<div class="scroll-craft__motion-wrap" data-sc-scale="1 ' . esc_attr( self::num( $l['scaleTo'] ?? 1 ) ) . '"' .
				( null !== $l['rotateTo'] ? ' data-sc-rotate="0 ' . esc_attr( self::num( $l['rotateTo'] ) ) . '"' : '' ) .
				' data-sc-motion-at="' . esc_attr( self::num( $from ) . ' ' . self::num( $to ) ) . '"' .
				( ! empty( $l['ease'] ) && 'smooth' !== $l['ease'] ? ' data-sc-ease="' . esc_attr( $l['ease'] ) . '"' : '' ) . '>' . $img . '</div>';
		}
		$frame = '';
		if ( 'reveal' === $l['effect'] ) {
			$end    = min( $to, $from + max( 0.12, ( $to - $from ) * 0.5 ) );
			$frame .= ' data-sc-reveal="' . esc_attr( in_array( $l['direction'], Scene::DIRECTIONS, true ) ? $l['direction'] : 'up' ) . '"' .
				' data-sc-reveal-at="' . esc_attr( self::num( $from ) . ' ' . self::num( $end ) ) . '"';
			if ( ! empty( $l['ease'] ) && 'smooth' !== $l['ease'] ) {
				$frame .= ' data-sc-ease="' . esc_attr( $l['ease'] ) . '"';
			}
		}
		if ( 0.0 !== (float) $l['depth'] ) {
			$frame .= ' data-sc-parallax="' . esc_attr( self::num( $l['depth'] ) ) . '"';
		}
		$caption = '' !== $l['text'] ? '<figcaption class="scroll-craft__caption">' . esc_html( $l['text'] ) . '</figcaption>' : '';
		return '<figure class="scroll-craft__figure"' . $attrs . '><div class="scroll-craft__frame"' . $frame . '>' . $inner . '</div>' . $caption . '</figure>';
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
	 * Escaped text with, when the scene allows it, the two inline marks: **bold** and *italic*.
	 * The text is escaped first and only these two tags are ever added, so no other markup can result.
	 *
	 * @param string $text Plain text.
	 */
	private static function inline( string $text ): string {
		$html = esc_html( $text );
		if ( ! self::$inline || false === strpos( $html, '*' ) ) {
			return $html;
		}
		$html = (string) preg_replace( '/\*\*(?=\S)(.+?)(?<=\S)\*\*/u', '<strong>$1</strong>', $html );
		return (string) preg_replace( '/(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/u', '<em>$1</em>', $html );
	}

	/**
	 * One layer.
	 *
	 * @param array<string,mixed> $l     Normalised layer.
	 * @param bool                $cued  Whether it carries animation attributes.
	 * @return string Escaped HTML.
	 */
	private static function layer_html( array $l, bool $cued = true ): string {
		$attrs = '';
		if ( $cued ) {
			$cue    = self::num( $l['from'] ) . ( null !== $l['to'] ? ' ' . self::num( $l['to'] ) : '' );
			$attrs  = ' data-sc-cue="' . esc_attr( $cue ) . '"' . self::motion_attrs( $l );
			if ( 'reveal' === $l['effect'] ) {
				$attrs .= ' data-sc-reveal="up"';
			} elseif ( 'kinetic' === $l['effect'] ) {
				$attrs .= ' data-sc-kinetic="words"';
			}
		}

		if ( 'stat' === $l['type'] ) {
			// The final number is in the HTML: search engines, no-JS visitors and reduced motion all see it.
			$from  = (float) $l['from'];
			$count = 'data-sc-count="0 ' . esc_attr( number_format( (int) $l['value'] ) ) . '"' . ( $cued ? ' data-sc-count-at="' . esc_attr( self::num( $from ) . ' ' . self::num( min( 1, $from + 0.25 ) ) ) . '"' : '' );
			return '<p class="scroll-craft__stat"' . $attrs . '><span class="scroll-craft__stat-number"><span ' . $count . '>' . esc_html( number_format( (int) $l['value'] ) ) . '</span>' .
				esc_html( (string) $l['suffix'] ) . '</span> <span class="scroll-craft__stat-label">' . esc_html( $l['text'] ) . '</span></p>';
		}

		if ( 'heading' === $l['type'] ) {
			$tag  = 'h' . (int) $l['level'];
			$html = 'kinetic' === $l['effect'] ? esc_html( $l['text'] ) : self::inline( $l['text'] );
			return '<' . $tag . ' class="sc-display sc-display--md"' . $attrs . '>' . $html . '</' . $tag . '>';
		}
		if ( 'button' === $l['type'] ) {
			return '<p class="scroll-craft__action"' . $attrs . '><a class="scroll-craft__button" href="' . esc_url( $l['url'] ) . '">' . esc_html( $l['text'] ) . '</a></p>';
		}
		$lines = array_map( array( self::class, 'inline' ), explode( "\n", $l['text'] ) );
		return '<p class="sc-body"' . $attrs . '>' . implode( '<br>', $lines ) . '</p>';
	}
}
