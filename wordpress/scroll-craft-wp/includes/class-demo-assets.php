<?php
/**
 * Demonstration media for the template gallery.
 *
 * A template can ship with sample pictures and one sample scroll video so that every preview shows what the animation
 * really looks like. Design rules:
 *
 * - The files live inside the plugin (assets/demo, with a provenance and licence manifest) and are never copied anywhere
 *   until a person chooses "Use this template". Then ONLY the files that template needs are added to the Media Library,
 *   once each (a second template that uses the same picture reuses it). The scene that results is an ordinary scene
 *   pointing at ordinary attachments: it saves, exports, migrates and survives plugin upgrades exactly like one made
 *   with the person's own pictures, and replacing a picture is the normal "choose a picture" control.
 * - Imported files carry the meta `_sc_demo_asset` (the manifest slug) so the Studio can say "this is a sample picture".
 * - A preview never touches the Media Library: scenes are rendered with reserved ids above SENTINEL_BASE and
 *   Demo_Media answers those from the plugin's own files.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Demo asset catalogue and import.
 */
final class Demo_Assets {

	/** Preview-only attachment ids start here (the scene validator allows ids up to 2147483647). */
	public const SENTINEL_BASE = 2000000000;

	/** Attachment meta that marks a Media Library file as a Scroll Craft sample. */
	public const META = '_sc_demo_asset';

	/**
	 * Which sample media each template uses. bg: background picture. video: scroll video (its cover picture comes from the
	 * manifest). layers: layer index => picture. overlay: how much a bright background picture is darkened (0 to 0.85).
	 *
	 * @var array<string,array<string,mixed>>
	 */
	private const PLAN = array(
		'hero-banner'            => array( 'bg' => 'ridge-sunrise' ),
		'hero-cinematic-dark'    => array( 'bg' => 'garage-night' ),
		'hero-with-actions'      => array(
			'bg'      => 'resort-sunset',
			'overlay' => 0.5,
		),
		'parallax-imagery'       => array(
			'bg'      => 'lake-peyto',
			'overlay' => 0.5,
		),
		'image-reveal'           => array(
			'bg'      => 'infinity-sea',
			'overlay' => 0.55,
		),
		'product-showcase'       => array( 'bg' => 'headphones-dark' ),
		'product-three-benefits' => array( 'bg' => 'headphones-tan' ),
		'pinned-storytelling'    => array( 'bg' => 'sunrise-hiker' ),
		'story-four-stages'      => array( 'bg' => 'orange-ranges' ),
		'scroll-video'           => array( 'video' => 'summit-ascent' ),
		'video-title-card'       => array( 'video' => 'summit-ascent' ),
		'video-chapters'         => array( 'video' => 'summit-ascent' ),
		'reveal-showcase'        => array( 'layers' => array( 0 => 'tower-sky' ) ),
		'layered-parallax'       => array(
			'layers' => array(
				0 => 'orange-ranges',
				1 => 'peaks-cloud',
				2 => 'snow-trail',
			),
		),
		'photo-gallery'          => array(
			'layers' => array(
				2 => 'room-airy',
				3 => 'room-minimal',
				4 => 'room-meeting',
				5 => 'room-hanover',
			),
		),
		'split-storytelling'     => array(
			'layers' => array(
				0 => 'room-sofa',
				1 => 'ceiling-ribs',
			),
		),
		'product-spotlight'      => array( 'layers' => array( 0 => 'headphones-lee' ) ),
		'gallery-selected-work'  => array(
			'layers' => array(
				1 => 'concrete-wall',
				3 => 'glass-angles',
				5 => 'white-sail',
			),
		),
	);

	/**
	 * The manifest (slug => entry), read once.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function manifest(): array {
		static $cache = null;
		if ( null === $cache ) {
			$cache = array();
			$file  = SCROLL_CRAFT_WP_DIR . 'assets/demo/manifest.json';
			if ( is_readable( $file ) ) {
				$data = json_decode( (string) file_get_contents( $file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local plugin file.
				if ( is_array( $data ) && isset( $data['assets'] ) && is_array( $data['assets'] ) ) {
					$cache = $data['assets'];
				}
			}
		}
		return $cache;
	}

	/**
	 * Whether a template has sample media.
	 *
	 * @param string $template_id Template id.
	 */
	public static function has( string $template_id ): bool {
		return isset( self::PLAN[ $template_id ] );
	}

	/**
	 * The slugs a template uses (for the "sample media" notice and the manifest report).
	 *
	 * @param string $template_id Template id.
	 * @return string[]
	 */
	public static function slugs_for( string $template_id ): array {
		$plan  = self::PLAN[ $template_id ] ?? array();
		$slugs = array();
		if ( isset( $plan['bg'] ) ) {
			$slugs[] = $plan['bg'];
		}
		if ( isset( $plan['video'] ) ) {
			$slugs[] = $plan['video'];
			$slugs[] = (string) ( self::manifest()[ $plan['video'] ]['poster'] ?? '' );
		}
		foreach ( (array) ( $plan['layers'] ?? array() ) as $s ) {
			$slugs[] = $s;
		}
		return array_values( array_filter( array_unique( $slugs ), static fn( $s ) => isset( self::manifest()[ $s ] ) ) );
	}

	/**
	 * Every template id that has sample media.
	 *
	 * @return string[]
	 */
	public static function template_ids(): array {
		return array_keys( self::PLAN );
	}

	/**
	 * Public URL of a sample file.
	 *
	 * @param string $slug Manifest slug.
	 */
	public static function url( string $slug ): string {
		$m = self::manifest();
		return isset( $m[ $slug ] ) ? SCROLL_CRAFT_WP_URL . 'assets/demo/' . $m[ $slug ]['file'] : '';
	}

	/**
	 * The reserved preview id of a slug (stable: position in the manifest).
	 *
	 * @param string $slug Manifest slug.
	 */
	public static function sentinel( string $slug ): int {
		$i = array_search( $slug, array_keys( self::manifest() ), true );
		return false === $i ? 0 : self::SENTINEL_BASE + (int) $i;
	}

	/**
	 * The manifest slug behind a reserved preview id, or ''.
	 *
	 * @param int $id Reserved id.
	 */
	public static function slug_of_sentinel( int $id ): string {
		if ( $id < self::SENTINEL_BASE ) {
			return '';
		}
		$keys = array_keys( self::manifest() );
		return $keys[ $id - self::SENTINEL_BASE ] ?? '';
	}

	/**
	 * A template's scene with its sample media filled in. $resolve turns a slug into an attachment id (or a reserved
	 * preview id); a slug that cannot be resolved leaves that slot as the template had it.
	 *
	 * @param string               $template_id Template id.
	 * @param array<string,mixed>  $scene       The template's scene (input form).
	 * @param callable(string):int $resolve     Slug to id.
	 * @return array<string,mixed>
	 */
	public static function fill( string $template_id, array $scene, callable $resolve ): array {
		$plan = self::PLAN[ $template_id ] ?? null;
		if ( null === $plan ) {
			return $scene;
		}
		$m = self::manifest();
		if ( isset( $plan['bg'] ) ) {
			$id = (int) $resolve( $plan['bg'] );
			if ( $id > 0 ) {
				$scene['background'] = array_merge(
					(array) ( $scene['background'] ?? array() ),
					array(
						'type'  => 'image',
						'image' => $id,
					)
				);
				unset( $scene['background']['want'] );
				if ( isset( $plan['overlay'] ) ) {
					$scene['background']['overlay'] = (float) $plan['overlay']; // A bright sample picture is darkened so the words stay readable.
				}
			}
		}
		if ( isset( $plan['video'] ) ) {
			$vid    = (int) $resolve( $plan['video'] );
			$poster = (string) ( $m[ $plan['video'] ]['poster'] ?? '' );
			$pid    = '' !== $poster ? (int) $resolve( $poster ) : 0;
			if ( $vid > 0 ) {
				$bg = array_merge(
					(array) ( $scene['background'] ?? array() ),
					array(
						'type'  => 'video',
						'video' => $vid,
					)
				);
				unset( $bg['want'], $bg['image'] );
				if ( $pid > 0 ) {
					$bg['poster'] = $pid;
				}
				$scene['background'] = $bg;
			}
		}
		foreach ( (array) ( $plan['layers'] ?? array() ) as $i => $slug ) {
			$id = (int) $resolve( (string) $slug );
			if ( $id > 0 && isset( $scene['layers'][ $i ] ) && 'image' === ( $scene['layers'][ $i ]['type'] ?? '' ) ) {
				$scene['layers'][ $i ]['image'] = $id;
				$scene['layers'][ $i ]['alt']   = (string) ( $m[ $slug ]['alt'] ?? '' );
				unset( $scene['layers'][ $i ]['hidden'] );
			}
		}
		return $scene;
	}

	/**
	 * The template's scene with reserved preview ids (nothing is written anywhere).
	 *
	 * @param string              $template_id Template id.
	 * @param array<string,mixed> $scene       Scene.
	 * @return array<string,mixed>
	 */
	public static function for_preview( string $template_id, array $scene ): array {
		return self::fill( $template_id, $scene, array( self::class, 'sentinel' ) );
	}

	/**
	 * The template's scene with its sample files added to the Media Library (only these files, each once).
	 *
	 * @param string              $template_id Template id.
	 * @param array<string,mixed> $scene       Scene.
	 * @return array<string,mixed>
	 */
	public static function for_use( string $template_id, array $scene ): array {
		return self::fill( $template_id, $scene, array( self::class, 'import' ) );
	}

	/**
	 * The attachment of a sample file, created on first use. 0 when it cannot be imported (the scene then keeps its
	 * placeholder and the person simply chooses their own picture).
	 *
	 * @param string $slug Manifest slug.
	 */
	public static function import( string $slug ): int {
		$m = self::manifest();
		if ( ! isset( $m[ $slug ] ) ) {
			return 0;
		}
		$found = get_posts(
			array(
				'post_type'      => 'attachment',
				'post_status'    => 'inherit',
				'posts_per_page' => 1,
				'fields'         => 'ids',
				'meta_key'       => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- one small lookup on a user action.
				'meta_value'     => $slug, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
			)
		);
		if ( ! empty( $found ) ) {
			return (int) $found[0];
		}
		$src = SCROLL_CRAFT_WP_DIR . 'assets/demo/' . $m[ $slug ]['file'];
		if ( ! is_readable( $src ) || ! function_exists( 'wp_upload_bits' ) ) {
			return 0;
		}
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';
		$tmp = wp_tempnam( $m[ $slug ]['file'] );
		if ( ! $tmp || ! copy( $src, $tmp ) ) {
			return 0;
		}
		$id = media_handle_sideload(
			array(
				'name'     => 'scroll-craft-demo-' . $m[ $slug ]['file'],
				'tmp_name' => $tmp,
			),
			0,
			/* translators: %s: name of a sample picture */
			sprintf( __( 'Scroll Craft sample: %s', 'scroll-craft-wp' ), (string) ( $m[ $slug ]['title'] ?? $slug ) )
		);
		if ( is_wp_error( $id ) ) {
			if ( file_exists( $tmp ) ) {
				wp_delete_file( $tmp );
			}
			return 0;
		}
		update_post_meta( $id, self::META, $slug );
		if ( 'image' === ( $m[ $slug ]['kind'] ?? '' ) ) {
			update_post_meta( $id, '_wp_attachment_image_alt', (string) ( $m[ $slug ]['alt'] ?? '' ) );
		}
		return (int) $id;
	}

	/**
	 * Attachment ids of sample files currently in the Media Library, id => slug.
	 *
	 * @return array<int,string>
	 */
	public static function imported(): array {
		$ids = get_posts(
			array(
				'post_type'      => 'attachment',
				'post_status'    => 'inherit',
				'posts_per_page' => 100,
				'fields'         => 'ids',
				'meta_key'       => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- small, on a user action.
			)
		);
		$out = array();
		foreach ( $ids as $id ) {
			$out[ (int) $id ] = (string) get_post_meta( (int) $id, self::META, true );
		}
		return $out;
	}
}

// phpcs:disable Generic.Files.OneObjectStructurePerFile.MultipleFound -- the preview source belongs with the sample-asset class it serves.
/**
 * Media source for previews: answers the reserved ids from the plugin's sample files and hands every other id to the
 * real Media class.
 */
final class Demo_Media implements Media_Source {

	/**
	 * The real source.
	 *
	 * @var Media_Source
	 */
	private Media_Source $inner;

	/**
	 * Constructor.
	 *
	 * @param Media_Source $inner Real media source.
	 */
	public function __construct( Media_Source $inner ) {
		$this->inner = $inner;
	}

	/**
	 * Image markup.
	 *
	 * @param int         $id        Id.
	 * @param string      $css_class Class.
	 * @param string|null $alt       Alt.
	 */
	public function image_html( int $id, string $css_class, ?string $alt = null ): string {
		$slug = Demo_Assets::slug_of_sentinel( $id );
		if ( '' === $slug ) {
			return $this->inner->image_html( $id, $css_class, $alt );
		}
		$m = Demo_Assets::manifest()[ $slug ] ?? array();
		if ( 'image' !== ( $m['kind'] ?? '' ) ) {
			return '';
		}
		return '<img src="' . esc_url( Demo_Assets::url( $slug ) ) . '" class="' . esc_attr( $css_class ) . '" alt="' . esc_attr( null === $alt ? '' : $alt ) . '"' .
			( isset( $m['width'], $m['height'] ) ? ' width="' . (int) $m['width'] . '" height="' . (int) $m['height'] . '"' : '' ) . ' loading="eager" decoding="async" />';
	}

	/**
	 * Video URL.
	 *
	 * @param int $id Id.
	 */
	public function video_url( int $id ): ?string {
		$slug = Demo_Assets::slug_of_sentinel( $id );
		if ( '' === $slug ) {
			return $this->inner->video_url( $id );
		}
		return 'video' === ( Demo_Assets::manifest()[ $slug ]['kind'] ?? '' ) ? Demo_Assets::url( $slug ) : null;
	}
}
