<?php
/**
 * Media Library integration.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves attachment IDs from the Media Library. Scenes never hold media URLs:
 * an ID is looked up here, checked for type, and turned into a URL on this site.
 */
final class Media implements Media_Source {

	private const IMAGE_TYPES = array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif' );
	private const VIDEO_TYPES = array( 'video/mp4', 'video/webm' );

	/**
	 * Is this a real attachment of one of the allowed MIME types?
	 *
	 * @param int           $id    Attachment ID.
	 * @param array<string> $types Allowed MIME types.
	 */
	private function is_allowed( int $id, array $types ): bool {
		if ( $id < 1 || 'attachment' !== get_post_type( $id ) ) {
			return false;
		}
		return in_array( get_post_mime_type( $id ), $types, true );
	}

	/**
	 * {@inheritdoc}
	 *
	 * @param int         $id    Attachment ID.
	 * @param string      $css_class CSS class.
	 * @param string|null $alt   Alternative text (null: decorative).
	 */
	public function image_html( int $id, string $css_class, ?string $alt = null ): string {
		if ( ! $this->is_allowed( $id, self::IMAGE_TYPES ) ) {
			return '';
		}
		// Background imagery is decorative (null alt: empty). An image layer passes the author's alt text.
		// WordPress escapes the output.
		return (string) wp_get_attachment_image(
			$id,
			'full',
			false,
			array(
				'class'    => $css_class,
				'alt'      => null === $alt ? '' : $alt,
				'loading'  => 'lazy',
				'decoding' => 'async',
			)
		);
	}

	/**
	 * {@inheritdoc}
	 *
	 * @param int $id Attachment ID.
	 */
	public function video_url( int $id ): ?string {
		if ( ! $this->is_allowed( $id, self::VIDEO_TYPES ) ) {
			return null;
		}
		$url = wp_get_attachment_url( $id );
		return $url ? $url : null;
	}
}
