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
		$design     = self::design_attrs( isset( $scene['design'] ) && is_array( $scene['design'] ) ? $scene['design'] : array() );
		$style     .= $design['style'];

		$media_html = self::background_html( $bg, $media );
		$layout     = self::layout_of( $scene );
		$panelled   = in_array( $layout, array( 'gallery', 'horizontal' ), true );

		// Hidden layers stay in the saved scene (so they can be switched back on) but are never rendered.
		$visible = array();
		foreach ( $scene['layers'] as $idx => $layer ) {
			if ( empty( $layer['hidden'] ) ) {
				$layer['_i'] = $idx; // Position in the saved scene: the editor's selection overlay finds a piece by it.
				$visible[]   = $layer;
			}
		}

		if ( 'free' === $layout ) {
			$body = self::free_html( $visible, $media );
		} elseif ( $panelled ) {
			$body = self::rail_html( $layout, $visible, $media );
		} else {
			$figs = '';
			$copy = '';
			$text = array();
			foreach ( $visible as $layer ) {
				if ( 'image' === $layer['type'] ) {
					$figs .= self::figure_html( $layer, $media, true, 'parallax' === $layout );
				} else {
					$text[] = $layer;
				}
			}
			$copy = self::copy_html( $text, $layout, $design['stats'] );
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
			'class'             => 'sc-root scroll-craft' . ( 'stage' !== $layout ? ' scroll-craft--layout-' . $layout : '' ) . ( '' !== $media_html ? ' scroll-craft--media' : '' ) . $design['class'],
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
	 * Root classes and custom properties for the scene's design (version 4). Every value is re-checked here
	 * against the same limits the validator enforces, so the renderer never trusts its caller.
	 *
	 * @param array<string,mixed> $d Normalised design (may be empty).
	 * @return array{class:string,style:string,stats:array{mode:string,cols:int}}
	 */
	private static function design_attrs( array $d ): array {
		$class = '';
		$style = '';
		$in    = static function ( $v, array $allowed ): ?string {
			return ( is_string( $v ) && in_array( $v, $allowed, true ) ) ? $v : null;
		};
		$rng   = static function ( $v, float $min, float $max ): ?float {
			return ( is_int( $v ) || is_float( $v ) ) && is_finite( (float) $v ) && $v >= $min && $v <= $max ? (float) $v : null;
		};

		$placed = false;
		foreach ( array(
			'vpos'       => 'v',
			'vposTablet' => 'vt',
			'vposMobile' => 'vm',
		) as $key => $abbr ) {
			$v = $in( $d[ $key ] ?? null, Scene::VPOS );
			if ( null !== $v ) {
				$class .= ' scroll-craft--' . $abbr . '-' . $v;
				$placed = true;
			}
		}
		foreach ( array(
			'alignTablet' => 'at',
			'alignMobile' => 'am',
		) as $key => $abbr ) {
			$v = $in( $d[ $key ] ?? null, Scene::HALIGN );
			if ( null !== $v ) {
				$class .= ' scroll-craft--' . $abbr . '-' . $v;
				$placed = true;
			}
		}
		if ( $placed ) {
			$class .= ' scroll-craft--placed';
		}

		$m = $rng( $d['measure'] ?? null, 16, 80 );
		if ( null !== $m ) {
			$class .= ' scroll-craft--measure';
			$style .= '--sc-copy-w:' . self::num( $m ) . 'rem;';
		}
		$sc = $rng( $d['scale'] ?? null, 0.5, 1.6 );
		if ( null !== $sc ) {
			$class .= ' scroll-craft--scaled';
			$style .= '--sc-scale:' . self::num( $sc ) . ';';
		}
		$sp = $rng( $d['split'] ?? null, 25, 75 );
		if ( null !== $sp ) {
			$style .= '--sc-split-a:' . self::num( $sp ) . 'fr;--sc-split-b:' . self::num( 100 - $sp ) . 'fr;';
		}
		$ratio = $in( $d['ratio'] ?? null, Scene::RATIOS );
		if ( null !== $ratio && 'auto' !== $ratio ) {
			$class .= ' scroll-craft--ratio';
			$style .= '--sc-ratio:' . str_replace( ':', ' / ', $ratio ) . ';';
		}
		$mh = $rng( $d['mediaHeight'] ?? null, 30, 90 );
		if ( null !== $mh ) {
			$class .= ' scroll-craft--media-h';
			$style .= '--sc-media-h:' . self::num( $mh ) . 'svh;';
		}
		$fit = $in( $d['fit'] ?? null, Scene::FITS );
		if ( null !== $fit ) {
			$class .= ' scroll-craft--fit-' . $fit;
		}
		$stats = array(
			'mode' => $in( $d['stats'] ?? null, Scene::STATS ) ?? 'stack',
			'cols' => 0,
		);
		if ( isset( $d['statCols'] ) && is_int( $d['statCols'] ) && $d['statCols'] >= 1 && $d['statCols'] <= 4 ) {
			$stats['cols'] = $d['statCols'];
			$style        .= '--sc-stat-cols:' . $d['statCols'] . ';';
		}

		foreach ( array(
			'heading' => 'h',
			'body'    => 'b',
		) as $key => $abbr ) {
			$t = isset( $d[ $key ] ) && is_array( $d[ $key ] ) ? $d[ $key ] : array();
			if ( isset( $t['font'] ) && is_string( $t['font'] ) && 1 === preg_match( Scene::FONT_RE, $t['font'] ) ) {
				// A family NAME only. It is quoted, followed by a generic fallback, and never fetched: the font must already be on the site.
				$class .= ' scroll-craft--' . $abbr . '-font';
				$style .= '--sc-' . $abbr . '-font:"' . $t['font'] . '",system-ui,sans-serif;';
			}
			$w = $t['weight'] ?? null;
			if ( is_int( $w ) && $w >= 100 && $w <= 900 && 0 === $w % 100 ) {
				$class .= ' scroll-craft--' . $abbr . '-weight';
				$style .= '--sc-' . $abbr . '-weight:' . $w . ';';
			}
			$unit = $in( $t['unit'] ?? null, Scene::SIZE_UNIT ) ?? 'rem';
			foreach ( array(
				'size'       => '',
				'sizeTablet' => '-t',
				'sizeMobile' => '-m',
			) as $sk => $suffix ) {
				$sv = $rng( $t[ $sk ] ?? null, 0.5, 24 );
				if ( null !== $sv ) {
					$style .= '--sc-' . $abbr . '-size' . $suffix . ':' . self::num( $sv ) . $unit . ';';
					if ( '' === $suffix ) {
						$class .= ' scroll-craft--' . $abbr . '-size';
					} else {
						$class .= ' scroll-craft--' . $abbr . '-size' . $suffix;
					}
				}
			}
			$lh = $rng( $t['lh'] ?? null, 0.8, 2.5 );
			if ( null !== $lh ) {
				$class .= ' scroll-craft--' . $abbr . '-lh';
				$style .= '--sc-' . $abbr . '-lh:' . self::num( $lh ) . ';';
			}
			$ls = $rng( $t['ls'] ?? null, -0.1, 0.5 );
			if ( null !== $ls ) {
				$class .= ' scroll-craft--' . $abbr . '-ls';
				$style .= '--sc-' . $abbr . '-ls:' . self::num( $ls ) . 'em;';
			}
			$tt = $in( $t['transform'] ?? null, Scene::TRANSFORM );
			if ( null !== $tt ) {
				$class .= ' scroll-craft--' . $abbr . '-tt';
				$style .= '--sc-' . $abbr . '-tt:' . $tt . ';';
			}
		}
		return array(
			'class' => $class,
			'style' => $style,
			'stats' => $stats,
		);
	}

	/**
	 * The text of a stage: pieces in order. In the sequence layout, pieces marked "together" share the previous
	 * piece's step (one block, each keeping its own timing). In the other layouts all pieces already share one block.
	 * Consecutive statistics are wrapped in a row or grid when the scene asks for one.
	 *
	 * @param array<int,array<string,mixed>> $layers Visible non-picture layers.
	 * @param string                         $layout Layout.
	 * @param array{mode:string,cols:int}    $stats  Statistic layout.
	 * @return string Escaped HTML.
	 */
	private static function copy_html( array $layers, string $layout, array $stats ): string {
		$out = '';
		if ( 'sequence' === $layout ) {
			$steps = array();
			foreach ( $layers as $layer ) {
				if ( ! empty( $layer['together'] ) && $steps ) {
					$steps[ count( $steps ) - 1 ][] = $layer;
				} else {
					$steps[] = array( $layer );
				}
			}
			foreach ( $steps as $step ) {
				if ( 1 === count( $step ) ) {
					$out .= self::layer_html( $step[0] );
					continue;
				}
				$inner = '';
				foreach ( $step as $layer ) {
					$inner .= self::layer_html( $layer );
				}
				$out .= '<div class="scroll-craft__step">' . $inner . '</div>';
			}
			return $out;
		}
		$wrap = 'stack' !== $stats['mode'] && 'product' !== $layout;
		$run  = '';
		foreach ( $layers as $layer ) {
			if ( $wrap && 'stat' === $layer['type'] ) {
				$run .= self::layer_html( $layer );
				continue;
			}
			if ( '' !== $run ) {
				$out .= self::stats_wrap( $run, $stats );
				$run  = '';
			}
			$out .= self::layer_html( $layer );
		}
		if ( '' !== $run ) {
			$out .= self::stats_wrap( $run, $stats );
		}
		return $out;
	}

	/**
	 * A row or grid of statistics.
	 *
	 * @param string                      $html  Escaped statistic markup.
	 * @param array{mode:string,cols:int} $stats Statistic layout.
	 */
	private static function stats_wrap( string $html, array $stats ): string {
		return '<div class="scroll-craft__stats scroll-craft__stats--' . esc_attr( 'grid' === $stats['mode'] ? 'grid' : 'row' ) . '">' . $html . '</div>';
	}

	/**
	 * The free layout: every piece sits in its own slot, placed by percentages of the stage (x, y, width), turned by
	 * rot, anchored by `anchor` (which point of the piece x and y refer to) and faded by opacity. Tablet and mobile
	 * can override x, y, width, rotation and size; the stylesheet picks the override by screen width. The slot only
	 * positions: the piece inside keeps its own animation, so placing never fights the engine.
	 *
	 * @param array<int,array<string,mixed>> $layers Visible layers in stacking order (later is on top).
	 * @param Media_Source                   $media  Media lookup.
	 * @return string Escaped HTML.
	 */
	private static function free_html( array $layers, Media_Source $media ): string {
		$out = '';
		foreach ( $layers as $l ) {
			$piece = $l;
			unset( $piece['textSize'] ); // The slot carries the size (it has tablet and mobile variants); the piece must not set its own.
			$inner = 'image' === $l['type'] ? self::figure_html( $piece, $media, true, false ) : self::layer_html( $piece );
			if ( '' === $inner ) {
				continue;
			}
			$slot = self::slot_attrs( $l );
			$out .= '<div class="scroll-craft__slot' . $slot['class'] . '" data-sc-slot="' . (int) ( $l['_i'] ?? 0 ) . '" style="' . esc_attr( $slot['style'] ) . '">' . $inner . '</div>';
		}
		return '' === $out ? '' : '<div class="scroll-craft__free">' . $out . '</div>';
	}

	/**
	 * Slot class and custom properties for one piece of the free layout. Every number is re-checked against the same
	 * limits the validator enforces; nothing the person typed reaches the markup unchecked.
	 *
	 * @param array<string,mixed> $l Normalised layer.
	 * @return array{class:string,style:string}
	 */
	private static function slot_attrs( array $l ): array {
		$num  = static function ( $v, float $min, float $max ): ?string {
			return ( is_int( $v ) || is_float( $v ) ) && is_finite( (float) $v ) && $v >= $min && $v <= $max ? self::num( $v ) : null;
		};
		$type = (string) $l['type'];
		$def  = array(
			'heading' => 60,
			'text'    => 42,
			'button'  => 24,
			'stat'    => 30,
			'image'   => 30,
		);
		$anch = isset( $l['anchor'] ) && is_string( $l['anchor'] ) && in_array( $l['anchor'], Scene::ANCHORS, true ) ? $l['anchor'] : 'c';
		$ax   = array(
			'l' => 0,
			'c' => 50,
			'r' => 100,
		);
		$ay   = array(
			't' => 0,
			'm' => 50,
			'b' => 100,
		);
		$hx   = 'c' === $anch ? 'c' : substr( $anch, 1, 1 );
		$vy   = 'c' === $anch ? 'm' : substr( $anch, 0, 1 );
		$s    = '--sc-ax:' . $ax[ 'c' === $anch ? 'c' : $hx ] . ';--sc-ay:' . $ay[ $vy ] . ';';
		$s   .= '--sc-x:' . ( $num( $l['x'] ?? null, 0, 100 ) ?? '50' ) . ';--sc-y:' . ( $num( $l['y'] ?? null, 0, 100 ) ?? '50' ) . ';';
		$s   .= '--sc-w:' . ( $num( $l['w'] ?? null, 8, 100 ) ?? (string) ( $def[ $type ] ?? 40 ) ) . ';';
		$s   .= '--sc-rot:' . ( $num( $l['rot'] ?? null, -180, 180 ) ?? '0' ) . ';';
		$op   = $num( $l['opacity'] ?? null, 0.05, 1 );
		if ( null !== $op ) {
			$s .= '--sc-op:' . $op . ';';
		}
		if ( 'image' !== $type && isset( $l['color'] ) && is_string( $l['color'] ) && 1 === preg_match( '/^#[0-9a-f]{6}$/i', $l['color'] ) ) {
			$s .= '--sc-lc:' . strtolower( $l['color'] ) . ';';
		}
		$base = $num( $l['textSize'] ?? null, 0.5, 2.5 );
		if ( null !== $base && 'image' !== $type ) {
			$s .= '--sc-ls-d:' . $base . ';';
		}
		$dc = '';
		foreach ( array(
			'tablet' => 't',
			'mobile' => 'm',
		) as $dev => $sfx ) {
			$o = isset( $l[ $dev ] ) && is_array( $l[ $dev ] ) ? $l[ $dev ] : array();
			foreach ( array(
				'x'   => array( 0, 100 ),
				'y'   => array( 0, 100 ),
				'w'   => array( 8, 100 ),
				'rot' => array( -180, 180 ),
			) as $k => $r ) {
				$v = $num( $o[ $k ] ?? null, $r[0], $r[1] );
				if ( null !== $v ) {
					$s .= '--sc-' . $k . '-' . $sfx . ':' . $v . ';';
				}
			}
			$ts = $num( $o['textSize'] ?? null, 0.5, 2.5 );
			if ( null !== $ts ) {
				$s .= '--sc-ls-' . $sfx . ':' . $ts . ';';
			}
			if ( isset( $o['anchor'] ) && is_string( $o['anchor'] ) && in_array( $o['anchor'], Scene::ANCHORS, true ) ) {
				$dh  = 'c' === $o['anchor'] ? 'c' : substr( $o['anchor'], 1, 1 );
				$dv  = 'c' === $o['anchor'] ? 'm' : substr( $o['anchor'], 0, 1 );
				$s  .= '--sc-ax-' . $sfx . ':' . $ax[ $dh ] . ';--sc-ay-' . $sfx . ':' . $ay[ $dv ] . ';';
				$dc .= ' scroll-craft__slot--h' . $sfx . '-' . $dh;
			}
		}
		return array(
			'class' => ' scroll-craft__slot--' . $type . ' scroll-craft__slot--h-' . ( 'c' === $anch ? 'c' : $hx ) . $dc . ( isset( $l['color'] ) && 'image' !== $type ? ' scroll-craft__slot--tinted' : '' ),
			'style' => $s,
		);
	}

	/**
	 * Per-piece class and custom property (relative size, alignment).
	 *
	 * @param array<string,mixed> $l Normalised layer.
	 * @return array{class:string,style:string}
	 */
	private static function layer_mods( array $l ): array {
		$class = '';
		$style = '';
		if ( isset( $l['textSize'] ) && ( is_int( $l['textSize'] ) || is_float( $l['textSize'] ) ) && $l['textSize'] >= 0.5 && $l['textSize'] <= 2.5 ) {
			$class .= ' scroll-craft__sized';
			$style  = ' style="--sc-ls:' . esc_attr( self::num( $l['textSize'] ) ) . '"';
		}
		if ( isset( $l['align'] ) && is_string( $l['align'] ) && in_array( $l['align'], Scene::HALIGN, true ) ) {
			$class .= ' scroll-craft__a-' . $l['align'];
		}
		return array(
			'class' => $class,
			'style' => $style,
		);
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
	 * @param string                         $layout  gallery or horizontal.
	 * @param array<int,array<string,mixed>> $visible Visible layers.
	 * @param Media_Source                   $media   Media lookup.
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
	 * @param bool                $cued      Whether the figure fades in and out on its own timing.
	 * @param bool                $placeable Whether the layer may carry its own parallax position and width (rc.2).
	 * @return string Escaped HTML, or '' when the attachment is missing or not an allowed image.
	 */
	private static function figure_html( array $l, Media_Source $media, bool $cued, bool $placeable = false ): string {
		$alt = ! empty( $l['decorative'] ) ? '' : (string) $l['alt'];
		$img = $media->image_html( (int) $l['image'], 'scroll-craft__img', $alt );
		if ( '' === $img ) {
			return '';
		}
		$from  = (float) $l['from'];
		$to    = null !== $l['to'] ? (float) $l['to'] : 1.0;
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
		$fig_attrs = '';
		if ( $placeable && ( isset( $l['x'] ) || isset( $l['y'] ) || isset( $l['w'] ) ) ) {
			$vars = '';
			foreach ( array(
				'x' => array( 0, 100 ),
				'y' => array( 0, 100 ),
				'w' => array( 8, 100 ),
			) as $k => $range ) {
				if ( isset( $l[ $k ] ) && ( is_int( $l[ $k ] ) || is_float( $l[ $k ] ) ) && $l[ $k ] >= $range[0] && $l[ $k ] <= $range[1] ) {
					$vars .= '--sc-' . $k . ':' . self::num( $l[ $k ] ) . ';';
				}
			}
			if ( '' !== $vars ) {
				$fig_attrs = ' style="' . esc_attr( $vars ) . '"';
				$attrs    .= ' data-sc-placed="1"';
			}
		}
		$caption = '' !== $l['text'] ? '<figcaption class="scroll-craft__caption">' . esc_html( $l['text'] ) . '</figcaption>' : '';
		return '<figure class="scroll-craft__figure' . ( '' !== $fig_attrs ? ' scroll-craft__figure--placed' : '' ) . '"' . $fig_attrs . $attrs . '><div class="scroll-craft__frame"' . $frame . '>' . $inner . '</div>' . $caption . '</figure>';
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
		$mods  = self::layer_mods( $l );
		if ( $cued ) {
			$cue   = self::num( $l['from'] ) . ( null !== $l['to'] ? ' ' . self::num( $l['to'] ) : '' );
			$attrs = ' data-sc-cue="' . esc_attr( $cue ) . '"' . self::motion_attrs( $l );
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
			return '<p class="scroll-craft__stat' . $mods['class'] . '"' . $mods['style'] . $attrs . '><span class="scroll-craft__stat-number">' . esc_html( (string) ( $l['prefix'] ?? '' ) ) . '<span ' . $count . '>' . esc_html( number_format( (int) $l['value'] ) ) . '</span>' .
				esc_html( (string) $l['suffix'] ) . '</span> <span class="scroll-craft__stat-label">' . esc_html( $l['text'] ) . '</span></p>';
		}

		if ( 'heading' === $l['type'] ) {
			$tag  = 'h' . (int) $l['level'];
			$html = 'kinetic' === $l['effect'] ? esc_html( $l['text'] ) : self::inline( $l['text'] );
			return '<' . $tag . ' class="sc-display sc-display--md' . $mods['class'] . '"' . $mods['style'] . $attrs . '>' . $html . '</' . $tag . '>';
		}
		if ( 'button' === $l['type'] ) {
			return '<p class="scroll-craft__action' . $mods['class'] . '"' . $mods['style'] . $attrs . '><a class="scroll-craft__button" href="' . esc_url( $l['url'] ) . '">' . esc_html( $l['text'] ) . '</a></p>';
		}
		$lines = array_map( array( self::class, 'inline' ), explode( "\n", $l['text'] ) );
		return '<p class="sc-body' . $mods['class'] . '"' . $mods['style'] . $attrs . '>' . implode( '<br>', $lines ) . '</p>';
	}
}
