<?php
/**
 * Media source used by the HTML export.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Media source that names files instead of looking them up, and remembers which it used.
 */
final class Html_Media implements Media_Source {

	/**
	 * Resolver.
	 *
	 * @var callable(int,string):?array<string,string>
	 */
	private $describe;

	/**
	 * Placeholder path prefix.
	 *
	 * @var string
	 */
	private string $prefix;

	/**
	 * ID => export file name.
	 *
	 * @var array<int,string>
	 */
	private array $names = array();

	/**
	 * Lower-cased names already taken.
	 *
	 * @var array<string,bool>
	 */
	private array $taken = array();

	/**
	 * Constructor.
	 *
	 * @param callable $describe Resolver.
	 * @phpstan-param callable(int,string):?array<string,string> $describe
	 * @param string   $prefix   Placeholder path prefix.
	 */
	public function __construct( callable $describe, string $prefix ) {
		$this->describe = $describe;
		$this->prefix   = $prefix;
	}

	/**
	 * Export file name for an attachment, unique within the page.
	 *
	 * @param int    $id   Attachment ID.
	 * @param string $kind image|video.
	 */
	private function name_for( int $id, string $kind ): ?string {
		if ( isset( $this->names[ $id ] ) ) {
			return $this->names[ $id ];
		}
		$info = ( $this->describe )( $id, $kind );
		if ( ! is_array( $info ) || empty( $info['filename'] ) ) {
			return null;
		}
		$base = str_replace( ' ', '-', Scene_Exchange::safe_filename( (string) $info['filename'] ) );
		$name = $base;
		$n    = 1;
		while ( isset( $this->taken[ strtolower( $name ) ] ) ) {
			++$n;
			$dot  = strrpos( $base, '.' );
			$name = false === $dot ? $base . '-' . $n : substr( $base, 0, $dot ) . '-' . $n . substr( $base, $dot );
		}
		$this->taken[ strtolower( $name ) ] = true;
		$this->names[ $id ]                 = $name;
		return $name;
	}

	/**
	 * Whether this attachment was resolved.
	 *
	 * @param int $id Attachment ID.
	 */
	public function has( int $id ): bool {
		return isset( $this->names[ $id ] );
	}

	/**
	 * Media used so far.
	 *
	 * @return array<int,array{id:int,role:string,filename:string}>
	 */
	public function used(): array {
		$out = array();
		foreach ( $this->names as $id => $filename ) {
			$out[] = array(
				'id'       => $id,
				'role'     => '',
				'filename' => $filename,
			);
		}
		return $out;
	}

	/**
	 * Implements Media_Source.
	 *
	 * @param int         $id        Attachment ID.
	 * @param string      $css_class Class for the image.
	 * @param string|null $alt       Alternative text; null or empty marks the image decorative.
	 */
	public function image_html( int $id, string $css_class, ?string $alt = null ): string {
		$name = $this->name_for( $id, 'image' );
		if ( null === $name ) {
			return '';
		}
		return '<img class="' . esc_attr( $css_class ) . '" src="' . esc_attr( $this->prefix . rawurlencode( $name ) ) . '" alt="' . esc_attr( null === $alt ? '' : $alt ) . '" loading="lazy" decoding="async">';
	}

	/**
	 * Implements Media_Source.
	 *
	 * @param int $id Attachment ID.
	 */
	public function video_url( int $id ): ?string {
		$name = $this->name_for( $id, 'video' );
		return null === $name ? null : $this->prefix . rawurlencode( $name );
	}
}
