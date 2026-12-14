<?php
/**
 * Media lookup contract used by the renderer.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves Media Library attachment IDs to safe markup or URLs. The WordPress
 * implementation is Media; tests supply their own.
 */
interface Media_Source {

	/**
	 * Escaped <img> markup for an image attachment, or '' if the attachment is
	 * missing or is not an allowed image type.
	 *
	 * @param int         $id        Attachment ID.
	 * @param string      $css_class CSS class for the image.
	 * @param string|null $alt       Alternative text. null (the default) is a decorative background
	 *                               image: empty alt. A string is used as the alt text; '' is decorative.
	 */
	public function image_html( int $id, string $css_class, ?string $alt = null ): string;

	/**
	 * Local URL of a video attachment, or null if it is missing or not an
	 * allowed video type.
	 *
	 * @param int $id Attachment ID.
	 */
	public function video_url( int $id ): ?string;
}
