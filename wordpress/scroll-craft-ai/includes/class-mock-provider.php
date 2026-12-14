<?php
/**
 * Deterministic offline provider (no network, no credentials).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Stands in for a real model. Output depends only on the request, so tests are repeatable. It also echoes the person's
 * text into the scene just as a model would, which lets the tests prove that hostile content is caught downstream.
 */
final class Mock_Provider implements Provider {

	public const ID = 'mock';

	private const PALETTES = array(
		array( '#0b0c10', '#f4f2ef', '#d8ff3e' ),
		array( '#f6f3ee', '#1b1b1f', '#e4572e' ),
		array( '#10243a', '#eef3f8', '#ffb703' ),
		array( '#241a2e', '#f7eefb', '#7bdff2' ),
	);

	/**
	 * Id.
	 */
	public function id(): string {
		return self::ID;
	}

	/**
	 * Label.
	 */
	public function label(): string {
		return __( 'Built-in sample provider (offline, no account)', 'scroll-craft-ai' );
	}

	/**
	 * Never needs a credential.
	 */
	public function requires_credentials(): bool {
		return false;
	}

	/**
	 * Nothing to find.
	 */
	public function has_credentials(): bool {
		return true;
	}

	/**
	 * Offline.
	 */
	public function destination(): string {
		return __( 'This server only (nothing leaves your site)', 'scroll-craft-ai' );
	}

	/**
	 * Free.
	 */
	public function estimated_cost(): float {
		return 0.0;
	}

	/**
	 * Build the answer.
	 *
	 * @param array<string,mixed> $request Prepared request.
	 * @return array<string,mixed>
	 */
	public function generate( array $request ): array {
		$data = is_array( $request['data'] ?? null ) ? $request['data'] : array();
		switch ( (string) ( $request['operation'] ?? '' ) ) {
			case 'create_scene':
				$brief = (string) ( $data['brief'] ?? '' );
				return $this->ok(
					array(
						'name'  => $this->title( $brief ),
						'scene' => $this->scene_from_brief( $brief ),
					)
				);
			case 'generate_preset':
				$brief = (string) ( $data['brief'] ?? '' );
				return $this->ok(
					array(
						'name'        => $this->title( $brief ),
						'description' => $this->cut( 'Preset from a brief: ' . $brief, 280 ),
						'scene'       => $this->scene_from_brief( $brief ),
					)
				);
			case 'suggest_animation':
				return $this->ok( $this->suggest( is_array( $data['scene'] ?? null ) ? $data['scene'] : array(), (string) ( $data['goal'] ?? '' ) ) );
			case 'edit_scene':
				return $this->ok( $this->edit( is_array( $data['scene'] ?? null ) ? $data['scene'] : array(), (string) ( $data['instruction'] ?? '' ) ) );
		}
		return array(
			'ok'      => false,
			'code'    => 'unsupported_operation',
			'message' => 'The sample provider does not know that operation.',
		);
	}

	/**
	 * Success wrapper.
	 *
	 * @param array<string,mixed> $data Answer.
	 * @return array<string,mixed>
	 */
	private function ok( array $data ): array {
		return array(
			'ok'   => true,
			'data' => $data,
		);
	}

	/**
	 * Cut to a character count.
	 *
	 * @param string $s   Text.
	 * @param int    $max Maximum characters.
	 */
	private function cut( string $s, int $max ): string {
		$s = trim( preg_replace( '/\s+/u', ' ', $s ) ?? '' );
		return mb_substr( $s, 0, $max, 'UTF-8' );
	}

	/**
	 * A short title from the brief.
	 *
	 * @param string $brief Brief.
	 */
	private function title( string $brief ): string {
		$words = preg_split( '/\s+/u', trim( $brief ), 7 );
		$words = is_array( $words ) ? array_slice( $words, 0, 6 ) : array();
		$t     = $this->cut( implode( ' ', $words ), 60 );
		return '' !== $t ? $t : 'Untitled scene';
	}

	/**
	 * A scene (compact input form) built from the brief.
	 *
	 * @param string $brief Brief.
	 * @return array<string,mixed>
	 */
	private function scene_from_brief( string $brief ): array {
		$pal    = self::PALETTES[ crc32( $brief ) % count( self::PALETTES ) ];
		$layers = array(
			array(
				'type'   => 'heading',
				'text'   => $this->cut( $this->title( $brief ), 160 ),
				'effect' => 1 === preg_match( '/bold|kinetic|punchy/i', $brief ) ? 'kinetic' : 'rise',
				'from'   => 0.05,
				'level'  => 2,
			),
			array(
				'type'   => 'text',
				'text'   => $this->cut( '' !== trim( $brief ) ? $brief : 'Tell your story as the visitor scrolls.', 600 ),
				'effect' => 'rise',
				'from'   => 0.25,
			),
		);
		if ( 1 === preg_match( '/button|cta|call to action|sign ?up|contact/i', $brief ) ) {
			$layers[] = array(
				'type'   => 'button',
				'text'   => 'Get in touch',
				'effect' => 'rise',
				'from'   => 0.5,
				'url'    => '#contact',
			);
		}
		return array(
			'version' => 2,
			'span'    => 3,
			'align'   => 1 === preg_match( '/cent(er|re)/i', $brief ) ? 'center' : 'left',
			'palette' => array(
				'canvas' => $pal[0],
				'ink'    => $pal[1],
				'accent' => $pal[2],
			),
			'layers'  => $layers,
		);
	}

	/**
	 * Suggest staggered timing and sensible effects for an existing scene.
	 *
	 * @param array<string,mixed> $scene Scene (compact form).
	 * @param string              $goal  Optional goal text.
	 * @return array<string,mixed>
	 */
	private function suggest( array $scene, string $goal ): array {
		$subtle = 1 === preg_match( '/subtle|gentle|calm/i', $goal );
		$ops    = array();
		$layers = is_array( $scene['layers'] ?? null ) ? array_values( $scene['layers'] ) : array();
		$n      = count( $layers );
		$step   = $n > 1 ? min( 0.18, 0.8 / $n ) : 0.18;
		$first  = true;
		foreach ( $layers as $i => $l ) {
			$type   = (string) ( $l['type'] ?? 'text' );
			$effect = 'rise';
			if ( ! $subtle && 'heading' === $type && $first && mb_strlen( (string) ( $l['text'] ?? '' ), 'UTF-8' ) <= 40 ) {
				$effect = 'kinetic';
			} elseif ( ! $subtle && 'text' === $type ) {
				$effect = 'reveal';
			}
			if ( 'heading' === $type ) {
				$first = false;
			}
			$ops[] = array(
				'op'    => 'set_layer',
				'index' => $i,
				'set'   => array(
					'effect' => $effect,
					'from'   => round( min( 0.05 + $i * $step, 0.9 ), 2 ),
					'to'     => null,
				),
			);
		}
		return array(
			'summary' => $subtle ? 'Staggered every layer with a gentle rise.' : 'Staggered the layers and used kinetic text for the headline and a reveal for body text.',
			'patch'   => $ops,
		);
	}

	/**
	 * Interpret a plain-language instruction into a few safe operations.
	 *
	 * @param array<string,mixed> $scene       Scene (compact form).
	 * @param string              $instruction Instruction.
	 * @return array<string,mixed>
	 */
	private function edit( array $scene, string $instruction ): array {
		$ops    = array();
		$layers = is_array( $scene['layers'] ?? null ) ? array_values( $scene['layers'] ) : array();
		$head   = null;
		foreach ( $layers as $i => $l ) {
			if ( 'heading' === ( $l['type'] ?? '' ) ) {
				$head = $i;
				break;
			}
		}
		if ( null !== $head && 1 === preg_match( '/kinetic/i', $instruction ) ) {
			$ops[] = array(
				'op'    => 'set_layer',
				'index' => $head,
				'set'   => array( 'effect' => 'kinetic' ),
			);
		}
		if ( null !== $head && 1 === preg_match( '/(?:headline|heading|title)[^"]*"([^"]{1,160})"/i', $instruction, $m ) ) {
			$ops[] = array(
				'op'    => 'set_layer',
				'index' => $head,
				'set'   => array( 'text' => $m[1] ),
			);
		}
		if ( 1 === preg_match( '/\b(cent(?:er|re)|left|right)\b/i', $instruction, $m ) ) {
			$align = strtolower( $m[1] );
			$ops[] = array(
				'op'  => 'set_scene',
				'set' => array( 'align' => str_starts_with( $align, 'cent' ) ? 'center' : $align ),
			);
		}
		if ( 1 === preg_match( '/add (?:a )?button(?: "([^"]{1,60})")?/i', $instruction, $m ) ) {
			$ops[] = array(
				'op'    => 'add_layer',
				'layer' => array(
					'type'   => 'button',
					'text'   => $m[1] ?? 'Learn more',
					'effect' => 'rise',
					'url'    => '#contact',
				),
			);
		}
		if ( count( $layers ) > 1 && 1 === preg_match( '/remove (?:the )?last layer/i', $instruction ) ) {
			$ops[] = array(
				'op'    => 'remove_layer',
				'index' => count( $layers ) - 1,
			);
		}
		if ( 1 === preg_match( '/\b(slower|longer)\b/i', $instruction ) ) {
			$ops[] = array(
				'op'  => 'set_scene',
				'set' => array( 'span' => min( 8, (float) ( $scene['span'] ?? 3 ) + 1 ) ),
			);
		} elseif ( 1 === preg_match( '/\b(faster|shorter)\b/i', $instruction ) ) {
			$ops[] = array(
				'op'  => 'set_scene',
				'set' => array( 'span' => max( 1.5, (float) ( $scene['span'] ?? 3 ) - 1 ) ),
			);
		}
		if ( 1 === preg_match( '/\bdark\b/i', $instruction ) ) {
			$ops[] = array(
				'op'  => 'set_scene',
				'set' => array(
					'palette' => array(
						'canvas' => '#0b0c10',
						'ink'    => '#f4f2ef',
					),
				),
			);
		} elseif ( 1 === preg_match( '/\blight\b/i', $instruction ) ) {
			$ops[] = array(
				'op'  => 'set_scene',
				'set' => array(
					'palette' => array(
						'canvas' => '#f6f3ee',
						'ink'    => '#1b1b1f',
					),
				),
			);
		}
		return array(
			'summary' => array() === $ops ? 'The sample provider found nothing to change.' : 'Applied ' . count( $ops ) . ' change(s) from your instruction.',
			'patch'   => $ops,
		);
	}
}
