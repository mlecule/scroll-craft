<?php
/**
 * Test double for the Media Library.
 */

use ScrollCraftWP\Media_Source;

final class Stub_Media implements Media_Source {
	/** @var array<int,string> */
	public array $images = array();
	/** @var array<int,string> */
	public array $videos = array();

	public function image_html( int $id, string $css_class, ?string $alt = null ): string {
		return isset( $this->images[ $id ] )
			? '<img class="' . esc_attr( $css_class ) . '" src="' . esc_url( $this->images[ $id ] ) . '" alt="' . esc_attr( null === $alt ? '' : $alt ) . '">'
			: '';
	}

	public function video_url( int $id ): ?string {
		return $this->videos[ $id ] ?? null;
	}
}
