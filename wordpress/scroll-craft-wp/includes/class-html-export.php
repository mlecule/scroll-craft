<?php
/**
 * Export a scene as a standalone HTML Edition page.
 *
 * The page is made from exactly what the WordPress plugin ships and runs: the same
 * PHP renderer (so the markup, `data-sc-*` attributes and headings are identical),
 * the same scoped stylesheet and the same engine build. It needs no WordPress, no
 * network and no build step; open it, or drop it on any static host.
 *
 * Nothing is dropped silently. Everything the conversion cannot carry over is
 * returned as a note, written into the HTML as a comment and shown to the person.
 *
 * Pure logic: assets are passed in as strings and media through Media_Source, so
 * it is unit tested without WordPress.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Standalone page builder.
 */
final class Html_Export {

	/**
	 * Path prefix the renderer sees. esc_url() would turn a relative "media/x.jpg" into "http://media/x.jpg",
	 * so the renderer is given an absolute-looking path and the prefix is swapped for "media/" afterwards.
	 */
	private const PLACEHOLDER = '/__sc_media__/';

	/**
	 * Build the page.
	 *
	 * @param array<string,mixed>                                                            $scene    Validated scene.
	 * @param string                                                                         $name     Page title.
	 * @param array{engine_js:string,engine_css:string,plugin_css:string,frontend_js:string} $assets Asset sources.
	 * @param callable                                                                       $describe Returns {filename} for an attachment ID and kind, or null when it cannot be used.
	 * @phpstan-param callable(int,string):?array<string,string>                                     $describe
	 * @param string                                                                         $version  Plugin version, for the header comment.
	 * @return array{html:string,media:array<int,array{id:int,role:string,filename:string}>,notes:array<int,string>}
	 */
	public static function build( array $scene, string $name, array $assets, callable $describe, string $version ): array {
		$notes = array();

		$hidden = 0;
		foreach ( $scene['layers'] as $l ) {
			if ( ! empty( $l['hidden'] ) ) {
				++$hidden;
			}
		}
		if ( $hidden > 0 ) {
			/* translators: %d: number of hidden text pieces. */
			$notes[] = sprintf( _n( '%d hidden text piece was left out of the page (it stays in your WordPress scene).', '%d hidden text pieces were left out of the page (they stay in your WordPress scene).', $hidden, 'scroll-craft-wp' ), $hidden );
		}
		if ( Renderer::visible_layers( $scene ) === 0 ) {
			$notes[] = __( 'Every text piece is hidden, so the page would be empty. Show at least one piece before exporting.', 'scroll-craft-wp' );
		}
		$named = 0;
		foreach ( $scene['layers'] as $l ) {
			if ( '' !== ( $l['name'] ?? '' ) ) {
				++$named;
			}
		}
		if ( $named > 0 ) {
			$notes[] = __( 'Layer names are editor labels and are not part of the page.', 'scroll-craft-wp' );
		}

		$source = new Html_Media( $describe, self::PLACEHOLDER );
		Renderer::reset_counter();
		$section = Renderer::render( $scene, $source );
		$section = str_replace( self::PLACEHOLDER, 'media/', $section );

		$media = $source->used();
		$bg    = $scene['background'];
		foreach ( array(
			'background.image'  => $bg['image'] ?? null,
			'background.video'  => $bg['video'] ?? null,
			'background.poster' => $bg['poster'] ?? null,
		) as $role => $id ) {
			if ( $id && ! $source->has( (int) $id ) ) {
				/* translators: %s: media role such as background.image. */
				$notes[] = sprintf( __( 'The %s file is missing or not a supported type, so the page uses a plain colour there.', 'scroll-craft-wp' ), $role );
			}
		}
		foreach ( $media as $i => $m ) {
			$media[ $i ]['role'] = self::role_for( $scene, $m['id'] );
		}
		if ( 'video' === $bg['type'] && $source->has( (int) $bg['video'] ) ) {
			$notes[] = __( 'Scroll-controlled video loads its clip with the browser fetch API, which browsers block for files opened straight from disk (file://). Open the page through a web server, or any static host, for the video to move.', 'scroll-craft-wp' );
		}
		if ( $media ) {
			$notes[] = __( 'Copy the files listed under "Media" into a folder called "media" next to the page. The page does not contain or download them.', 'scroll-craft-wp' );
		}
		$notes[] = __( 'Reduced motion, JavaScript-off and engine-failure fallbacks work exactly as on your site: the text is real HTML.', 'scroll-craft-wp' );

		$title = '' !== $name ? $name : ( '' !== $scene['title'] ? $scene['title'] : 'Scroll Craft scene' );

		$list = '';
		foreach ( $notes as $n ) {
			$list .= '  - ' . self::comment_safe( $n ) . "\n";
		}
		$mlist = '';
		foreach ( $media as $m ) {
			$mlist .= '  - media/' . self::comment_safe( $m['filename'] ) . ' (' . $m['role'] . ")\n";
		}

		$html  = "<!DOCTYPE html>\n";
		$html .= '<!-- Exported by Scroll Craft ' . self::comment_safe( $version ) . ". Self-contained: no WordPress, network or build step needed.\n";
		$html .= "     Notes:\n" . $list;
		$html .= '     Media:' . ( '' === $mlist ? " none\n" : "\n" . $mlist );
		$html .= "-->\n";
		$html .= '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
		$html .= '<title>' . esc_html( $title ) . '</title>';
		$html .= '<style>' . self::style_safe( $assets['engine_css'] ) . "\n" . self::style_safe( $assets['plugin_css'] ) . "\nbody{margin:0}</style>";
		$html .= '</head><body>' . "\n" . $section . "\n";
		$html .= '<script>' . self::script_safe( $assets['engine_js'] ) . '</script>' . "\n";
		$html .= '<script>' . self::script_safe( $assets['frontend_js'] ) . '</script>' . "\n";
		$html .= '</body></html>' . "\n";

		return array(
			'html'  => $html,
			'media' => $media,
			'notes' => $notes,
		);
	}

	/**
	 * Which role an attachment plays in the scene.
	 *
	 * @param array<string,mixed> $scene Scene.
	 * @param int                 $id    Attachment ID.
	 */
	private static function role_for( array $scene, int $id ): string {
		foreach ( array( 'image', 'video', 'poster' ) as $k ) {
			if ( isset( $scene['background'][ $k ] ) && (int) $scene['background'][ $k ] === $id ) {
				return 'background.' . $k;
			}
		}
		foreach ( $scene['layers'] as $layer ) {
			if ( 'image' === $layer['type'] && (int) $layer['image'] === $id ) {
				return 'picture layer';
			}
		}
		return 'background';
	}

	/**
	 * Text for an HTML comment: no "--" and no ">" sequences that could end it.
	 *
	 * @param string $s Text.
	 */
	private static function comment_safe( string $s ): string {
		$s = preg_replace( '/[\x00-\x1F\x7F]+/', ' ', $s ) ?? '';
		return str_replace( array( '--', '>', '<' ), array( '- -', '&gt;', '&lt;' ), $s );
	}

	/**
	 * Our own bundled script, made safe to sit inside a script element.
	 *
	 * @param string $js JavaScript.
	 */
	private static function script_safe( string $js ): string {
		return str_ireplace( '</script', '<\/script', $js );
	}

	/**
	 * Our own bundled CSS, made safe to sit inside a style element.
	 *
	 * @param string $css CSS.
	 */
	private static function style_safe( string $css ): string {
		return str_ireplace( '</style', '<\/style', $css );
	}
}
