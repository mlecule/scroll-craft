<?php
/**
 * The template gallery's data: the built-in presets filed under plain-language categories, plus templates adapted
 * from the structure of the showcase sections.
 *
 * A template is a preset (same scene format, same validator, same "needs" list), so nothing new is stored and every
 * template can be saved, exported and edited like any scene. No template bundles a photograph or a video: a template
 * that needs a picture says so in plain words and the person chooses one from their own Media Library, so there is
 * nothing to license and nothing downloaded. Text in templates is original and generic (no brand, person or place).
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Template catalogue.
 */
final class Templates {

	/**
	 * Which gallery category each built-in preset belongs to (presets keep their own older category for the Library page).
	 */
	private const FILE_UNDER = array(
		'fade-in-content'       => 'type',
		'slide-in-content'      => 'type',
		'parallax-imagery'      => 'parallax',
		'pinned-storytelling'   => 'story',
		'product-showcase'      => 'product',
		'image-reveal'          => 'parallax',
		'animated-typography'   => 'type',
		'scroll-video'          => 'video',
		'multi-layer-story'     => 'story',
		'hero-banner'           => 'hero',
		'call-to-action'        => 'hero',
		'photo-gallery'         => 'gallery',
		'split-storytelling'    => 'story',
		'product-spotlight'     => 'product',
		'typographic-poster'    => 'type',
		'layered-parallax'      => 'parallax',
		'sequential-chapters'   => 'story',
		'horizontal-journey'    => 'gallery',
		'reveal-showcase'       => 'parallax',
		'hero-with-actions'     => 'hero',
		'impact-call-to-action' => 'stats',
	);

	/**
	 * Gallery categories in display order: id => label, with a one-line explanation shown under the tab.
	 *
	 * @return array<string,array{label:string,hint:string}>
	 */
	public static function categories(): array {
		return array(
			'hero'     => array(
				'label' => __( 'Hero banners', 'scroll-craft-wp' ),
				'hint'  => __( 'A big opening screen for the top of a page: a headline, a line of text and a button.', 'scroll-craft-wp' ),
			),
			'video'    => array(
				'label' => __( 'Scroll-controlled video', 'scroll-craft-wp' ),
				'hint'  => __( 'A short video that plays forwards and backwards as the visitor scrolls. You choose the clip.', 'scroll-craft-wp' ),
			),
			'parallax' => array(
				'label' => __( 'Parallax images', 'scroll-craft-wp' ),
				'hint'  => __( 'Pictures that drift, zoom or are revealed as the page moves. You choose the pictures.', 'scroll-craft-wp' ),
			),
			'type'     => array(
				'label' => __( 'Animated typography', 'scroll-craft-wp' ),
				'hint'  => __( 'Words that arrive one by one. Needs no pictures at all.', 'scroll-craft-wp' ),
			),
			'product'  => array(
				'label' => __( 'Product showcases', 'scroll-craft-wp' ),
				'hint'  => __( 'Show one product or service with its name, a benefit and a button.', 'scroll-craft-wp' ),
			),
			'gallery'  => array(
				'label' => __( 'Image galleries', 'scroll-craft-wp' ),
				'hint'  => __( 'Several pictures, each with a caption, shown one after another.', 'scroll-craft-wp' ),
			),
			'stats'    => array(
				'label' => __( 'Animated statistics', 'scroll-craft-wp' ),
				'hint'  => __( 'Numbers that count up as they appear. Needs no pictures at all.', 'scroll-craft-wp' ),
			),
			'story'    => array(
				'label' => __( 'Storytelling', 'scroll-craft-wp' ),
				'hint'  => __( 'A few short chapters that follow one another as the visitor scrolls.', 'scroll-craft-wp' ),
			),
			'blank'    => array(
				'label' => __( 'Blank', 'scroll-craft-wp' ),
				'hint'  => __( 'Start from almost nothing and build it yourself.', 'scroll-craft-wp' ),
			),
		);
	}

	/**
	 * A text layer row in the compact scene form.
	 *
	 * @param string              $type  heading|text|button|stat.
	 * @param string              $text  Text.
	 * @param float               $from  Start (0..1).
	 * @param float|null          $to    End (0..1) or null to stay.
	 * @param array<string,mixed> $extra Extra keys.
	 * @return array<string,mixed>
	 */
	private static function layer( string $type, string $text, float $from, ?float $to = null, array $extra = array() ): array {
		$row = array(
			'type'   => $type,
			'text'   => $text,
			'effect' => 'rise',
			'from'   => $from,
		);
		if ( null !== $to ) {
			$row['to'] = $to;
		}
		if ( 'heading' === $type ) {
			$row['level'] = 2;
		}
		return array_merge( $row, $extra );
	}

	/**
	 * A hidden picture placeholder (it shows itself once the person chooses a picture and describes it).
	 *
	 * @param string $name Editor label.
	 * @param float  $from Start.
	 * @param string $text Caption.
	 * @return array<string,mixed>
	 */
	private static function picture( string $name, float $from, string $text ): array {
		return array(
			'type'   => 'image',
			'text'   => $text,
			'effect' => 'rise',
			'from'   => $from,
			'hidden' => true,
			'name'   => $name,
		);
	}

	/**
	 * Templates written for the gallery (adapted from the structure of the showcase sections; wording is generic).
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function extra(): array {
		$pal  = static fn( string $canvas, string $ink, string $accent ): array => array(
			'canvas' => $canvas,
			'ink'    => $ink,
			'accent' => $accent,
		);
		$bg   = array(
			'type'    => 'color',
			'overlay' => 0.45,
		);
		$list = array(
			array(
				'id'          => 'blank-scene',
				'name'        => __( 'Blank scene', 'scroll-craft-wp' ),
				'description' => __( 'A free canvas: a headline and a line of text you can drag anywhere. Delete them, add pictures, buttons and numbers, and arrange everything your own way.', 'scroll-craft-wp' ),
				'category'    => 'blank',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 5,
					'layout'     => 'free',
					'span'       => 3,
					'align'      => 'left',
					'palette'    => $pal( '#101114', '#f5f3ee', '#7aa2ff' ),
					'background' => $bg,
					'layers'     => array(
						self::layer(
							'heading',
							'Your headline here',
							0.05,
							null,
							array(
								'name'   => 'Headline',
								'x'      => 50,
								'y'      => 42,
								'w'      => 70,
								'anchor' => 'c',
							)
						),
						self::layer(
							'text',
							'Tell people what this is about in one or two sentences.',
							0.3,
							null,
							array(
								'name'   => 'Text',
								'x'      => 50,
								'y'      => 58,
								'w'      => 46,
								'anchor' => 'c',
							)
						),
					),
				),
			),
			array(
				'id'          => 'hero-cinematic-dark',
				'name'        => __( 'Cinematic opening', 'scroll-craft-wp' ),
				'description' => __( 'A dark, dramatic opening: the headline arrives word by word, then a line of text and a button.', 'scroll-craft-wp' ),
				'category'    => 'hero',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'span'       => 3,
					'align'      => 'left',
					'layout'     => 'hero',
					'palette'    => $pal( '#09090a', '#f2ede4', '#c8a45d' ),
					'background' => $bg,
					'layers'     => array(
						self::layer(
							'heading',
							'Make a first impression.',
							0.04,
							0.9,
							array(
								'effect' => 'kinetic',
								'name'   => 'Headline',
							)
						),
						self::layer( 'text', 'One sentence that says who you are and why it matters.', 0.34, 0.9, array( 'name' => 'Sub-line' ) ),
						self::layer(
							'button',
							'Get started',
							0.52,
							0.94,
							array(
								'url'  => '#contact',
								'name' => 'Button',
							)
						),
					),
				),
			),
			array(
				'id'          => 'hero-bright-statement',
				'name'        => __( 'Bright statement', 'scroll-craft-wp' ),
				'description' => __( 'A light, friendly opening with big dark type and one clear button.', 'scroll-craft-wp' ),
				'category'    => 'hero',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'span'       => 3,
					'align'      => 'center',
					'layout'     => 'hero',
					'palette'    => $pal( '#f6f2ea', '#161616', '#d4472b' ),
					'background' => array(
						'type'    => 'color',
						'overlay' => 0.2,
					),
					'layers'     => array(
						self::layer( 'heading', 'Good things, made simply.', 0.04, null, array( 'name' => 'Headline' ) ),
						self::layer( 'text', 'A short, warm sentence about what you offer.', 0.3, null, array( 'name' => 'Sub-line' ) ),
						self::layer(
							'button',
							'See how it works',
							0.5,
							null,
							array(
								'url'  => '#how',
								'name' => 'Button',
							)
						),
					),
				),
			),
			array(
				'id'          => 'video-title-card',
				'name'        => __( 'Video title card', 'scroll-craft-wp' ),
				'description' => __( 'A scroll-controlled video with a big title that leaves as the film moves on.', 'scroll-craft-wp' ),
				'category'    => 'video',
				'needs'       => array(
					array(
						'role'  => 'background.video',
						'kind'  => 'video',
						'label' => __( 'Choose a short MP4 or WebM clip (5 to 15 seconds)', 'scroll-craft-wp' ),
					),
					array(
						'role'  => 'background.poster',
						'kind'  => 'image',
						'label' => __( 'Choose a cover image (shown while the video loads)', 'scroll-craft-wp' ),
					),
				),
				'scene'       => array(
					'version'    => 2,
					'span'       => 5,
					'align'      => 'left',
					'palette'    => $pal( '#0b0c10', '#ffffff', '#ffd23f' ),
					'background' => $bg,
					'layers'     => array(
						self::layer( 'heading', 'The title of your film', 0.03, 0.45, array( 'name' => 'Title' ) ),
						self::layer( 'text', 'Keep scrolling to play it.', 0.12, 0.45, array( 'name' => 'Hint' ) ),
					),
				),
			),
			array(
				'id'          => 'video-chapters',
				'name'        => __( 'Video with three captions', 'scroll-craft-wp' ),
				'description' => __( 'A scroll-controlled video with three short captions that take turns on top of it.', 'scroll-craft-wp' ),
				'category'    => 'video',
				'needs'       => array(
					array(
						'role'  => 'background.video',
						'kind'  => 'video',
						'label' => __( 'Choose a short MP4 or WebM clip (5 to 15 seconds)', 'scroll-craft-wp' ),
					),
					array(
						'role'  => 'background.poster',
						'kind'  => 'image',
						'label' => __( 'Choose a cover image (shown while the video loads)', 'scroll-craft-wp' ),
					),
				),
				'scene'       => array(
					'version'    => 2,
					'span'       => 6,
					'align'      => 'left',
					'palette'    => $pal( '#0b0c10', '#f5f3ee', '#7ddc9a' ),
					'background' => $bg,
					'layers'     => array(
						self::layer( 'heading', 'First, the idea.', 0.03, 0.3, array( 'name' => 'Caption 1' ) ),
						self::layer( 'heading', 'Then, the making.', 0.36, 0.64, array( 'name' => 'Caption 2' ) ),
						self::layer( 'heading', 'Finally, the result.', 0.7, null, array( 'name' => 'Caption 3' ) ),
					),
				),
			),
			array(
				'id'          => 'stats-by-the-numbers',
				'name'        => __( 'By the numbers', 'scroll-craft-wp' ),
				'description' => __( 'A title and four big numbers that count up one after another.', 'scroll-craft-wp' ),
				'category'    => 'stats',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'span'       => 3.5,
					'align'      => 'left',
					'palette'    => $pal( '#0c0d10', '#f2ede4', '#c8a45d' ),
					'background' => $bg,
					'layers'     => array(
						self::layer( 'heading', 'By the numbers.', 0.02, null, array( 'name' => 'Title' ) ),
						self::layer(
							'stat',
							'Customers served',
							0.14,
							null,
							array(
								'value'  => 1200,
								'suffix' => '+',
								'name'   => 'Number 1',
							)
						),
						self::layer(
							'stat',
							'Years in business',
							0.34,
							null,
							array(
								'value' => 18,
								'name'  => 'Number 2',
							)
						),
						self::layer(
							'stat',
							'Projects finished',
							0.54,
							null,
							array(
								'value' => 640,
								'name'  => 'Number 3',
							)
						),
						self::layer(
							'stat',
							'Satisfaction',
							0.74,
							null,
							array(
								'value'  => 98,
								'suffix' => '%',
								'name'   => 'Number 4',
							)
						),
					),
				),
			),
			array(
				'id'          => 'stats-grid',
				'name'        => __( 'Numbers in a grid', 'scroll-craft-wp' ),
				'description' => __( 'Four numbers side by side in two columns, counting up together.', 'scroll-craft-wp' ),
				'category'    => 'stats',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 4,
					'span'       => 3,
					'align'      => 'center',
					'palette'    => $pal( '#101828', '#f8fafc', '#38bdf8' ),
					'background' => $bg,
					'design'     => array(
						'stats'    => 'grid',
						'statCols' => 2,
					),
					'layers'     => array(
						self::layer( 'heading', 'What we have done so far.', 0.02, null, array( 'name' => 'Title' ) ),
						self::layer(
							'stat',
							'People helped',
							0.15,
							null,
							array(
								'value' => 5400,
								'name'  => 'Number 1',
							)
						),
						self::layer(
							'stat',
							'Volunteers',
							0.2,
							null,
							array(
								'value' => 320,
								'name'  => 'Number 2',
							)
						),
						self::layer(
							'stat',
							'Events a year',
							0.25,
							null,
							array(
								'value' => 48,
								'name'  => 'Number 3',
							)
						),
						self::layer(
							'stat',
							'Years of service',
							0.3,
							null,
							array(
								'value' => 12,
								'name'  => 'Number 4',
							)
						),
					),
				),
			),
			array(
				'id'          => 'story-three-steps',
				'name'        => __( 'Three steps', 'scroll-craft-wp' ),
				'description' => __( 'Three big statements, each wiped in and replaced by the next. Good for "how it works".', 'scroll-craft-wp' ),
				'category'    => 'story',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'span'       => 5,
					'align'      => 'left',
					'layout'     => 'sequence',
					'palette'    => $pal( '#0f1012', '#f2f0ea', '#e8b04a' ),
					'background' => $bg,
					'layers'     => array(
						self::layer(
							'heading',
							'Tell us what you need.',
							0.03,
							0.32,
							array(
								'effect' => 'reveal',
								'name'   => 'Step 1',
							)
						),
						self::layer(
							'heading',
							'We make a plan.',
							0.36,
							0.64,
							array(
								'effect' => 'reveal',
								'name'   => 'Step 2',
							)
						),
						self::layer(
							'heading',
							'You see it come alive.',
							0.68,
							null,
							array(
								'effect' => 'reveal',
								'name'   => 'Step 3',
							)
						),
					),
				),
			),
			array(
				'id'          => 'story-four-stages',
				'name'        => __( 'Four stages', 'scroll-craft-wp' ),
				'description' => __( 'Four short chapters with a title and a sentence each, with a different movement for every stage.', 'scroll-craft-wp' ),
				'category'    => 'story',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'span'       => 7,
					'align'      => 'left',
					'palette'    => $pal( '#0e0e10', '#f6f3ec', '#ffd23f' ),
					'background' => $bg,
					'layers'     => array(
						self::layer(
							'heading',
							'Begin.',
							0.02,
							0.24,
							array(
								'fx'   => 'fade',
								'ease' => 'linear',
								'name' => 'Stage 1',
							)
						),
						self::layer(
							'text',
							'A sentence about the first stage.',
							0.06,
							0.24,
							array(
								'fx'   => 'fade',
								'ease' => 'linear',
							)
						),
						self::layer(
							'heading',
							'Build.',
							0.27,
							0.5,
							array(
								'fx'   => 'zoom',
								'name' => 'Stage 2',
							)
						),
						self::layer( 'text', 'A sentence about the second stage.', 0.31, 0.5, array( 'fx' => 'zoom' ) ),
						self::layer(
							'heading',
							'Refine.',
							0.53,
							0.76,
							array(
								'fx'   => 'slide-right',
								'name' => 'Stage 3',
							)
						),
						self::layer( 'text', 'A sentence about the third stage.', 0.57, 0.76, array( 'fx' => 'slide-right' ) ),
						self::layer(
							'heading',
							'Finish.',
							0.79,
							null,
							array(
								'effect' => 'kinetic',
								'name'   => 'Stage 4',
							)
						),
					),
				),
			),
			array(
				'id'          => 'type-bold-statement',
				'name'        => __( 'Bold statement', 'scroll-craft-wp' ),
				'description' => __( 'Giant coloured type that arrives word by word, with one quiet line underneath.', 'scroll-craft-wp' ),
				'category'    => 'type',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'span'       => 3,
					'align'      => 'left',
					'layout'     => 'typographic',
					'palette'    => $pal( '#e8b04a', '#111111', '#111111' ),
					'background' => $bg,
					'layers'     => array(
						self::layer( 'heading', 'Say it loud, say it once.', 0.04, null, array( 'effect' => 'kinetic' ) ),
						self::layer( 'text', 'The quiet line that follows the loud one.', 0.45 ),
					),
				),
			),
			array(
				'id'          => 'gallery-selected-work',
				'name'        => __( 'Selected work', 'scroll-craft-wp' ),
				'description' => __( 'Pictures in a row that slide past sideways, each with a caption. You add your pictures.', 'scroll-craft-wp' ),
				'category'    => 'gallery',
				'needs'       => array(
					array(
						'role'  => 'layer.image',
						'kind'  => 'image',
						'label' => __( 'Add 3 pictures and describe each one', 'scroll-craft-wp' ),
					),
				),
				'scene'       => array(
					'version'    => 3,
					'span'       => 6,
					'align'      => 'left',
					'layout'     => 'horizontal',
					'palette'    => $pal( '#191919', '#ecebe6', '#d4663a' ),
					'background' => $bg,
					'layers'     => array(
						self::layer( 'heading', 'Selected work.', 0.0, null, array( 'name' => 'Title' ) ),
						self::picture( 'Picture 1', 0.0, 'First project' ),
						self::layer( 'text', 'A line about the first picture.', 0.0 ),
						self::picture( 'Picture 2', 0.0, 'Second project' ),
						self::layer( 'text', 'A line about the second picture.', 0.0 ),
						self::picture( 'Picture 3', 0.0, 'Third project' ),
						self::layer( 'heading', 'More soon.', 0.0 ),
					),
				),
			),
			array(
				'id'          => 'product-three-benefits',
				'name'        => __( 'Product with three benefits', 'scroll-craft-wp' ),
				'description' => __( 'A product picture with its name, then three short benefits and a button. You add the picture.', 'scroll-craft-wp' ),
				'category'    => 'product',
				'needs'       => array(
					array(
						'role'  => 'background.image',
						'kind'  => 'image',
						'label' => __( 'Choose a product photo', 'scroll-craft-wp' ),
					),
				),
				'scene'       => array(
					'version'    => 2,
					'span'       => 4,
					'align'      => 'right',
					'palette'    => $pal( '#12151c', '#f4f6fb', '#4ade80' ),
					'background' => $bg,
					'layers'     => array(
						self::layer( 'heading', 'The product name', 0.04, null, array( 'name' => 'Name' ) ),
						self::layer( 'text', 'Light as air, strong as steel.', 0.22, null, array( 'name' => 'Benefit 1' ) ),
						self::layer( 'text', 'Ready in a minute, lasts for years.', 0.38, null, array( 'name' => 'Benefit 2' ) ),
						self::layer( 'text', 'Made to be repaired, not replaced.', 0.54, null, array( 'name' => 'Benefit 3' ) ),
						self::layer(
							'button',
							'Order yours',
							0.7,
							null,
							array(
								'url'  => '#order',
								'name' => 'Button',
							)
						),
					),
				),
			),
		);
		return $list;
	}

	/**
	 * Every template (built-in presets filed under gallery categories, then the gallery's own), as list summaries.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function all(): array {
		$out = array();
		foreach ( array_merge( Presets::builtin(), self::extra() ) as $preset ) {
			$id                 = (string) $preset['id'];
			$preset['category'] = self::FILE_UNDER[ $id ] ?? (string) $preset['category'];
			$preset['builtin']  = true;
			$summary            = Presets::summary( $preset );
			if ( null === $summary['scene'] ) {
				continue; // Never list a template that does not validate.
			}
			$summary['card'] = self::card_svg( $preset );
			unset( $summary['thumbnail'] );
			$out[] = $summary;
		}
		return $out;
	}

	/**
	 * One template by id, in the preset shape (or null).
	 *
	 * @param string $id Template id.
	 * @return array<string,mixed>|null
	 */
	public static function find( string $id ): ?array {
		foreach ( self::extra() as $preset ) {
			if ( $preset['id'] === $id ) {
				$preset['builtin'] = true;
				return $preset;
			}
		}
		return Presets::builtin_by_id( $id );
	}

	/**
	 * A picture of the template for its gallery card: the real colours, the real words in their real places, a picture
	 * placeholder where the person will add one. Built from the validated scene; only colours that pass a strict hex
	 * test and escaped text reach the markup.
	 *
	 * @param array<string,mixed> $preset Preset or template.
	 */
	public static function card_svg( array $preset ): string {
		$v = Scene::validate( $preset['scene'] );
		if ( ! $v['ok'] || null === $v['scene'] ) {
			return '';
		}
		$scene       = $v['scene'];
		$hex         = static function ( $c, string $fallback ): string {
			return ( is_string( $c ) && 1 === preg_match( '/^#[0-9a-f]{6}$/Di', $c ) ) ? strtolower( $c ) : $fallback;
		};
		$canvas      = $hex( $scene['palette']['canvas'] ?? '', '#0b0c10' );
		$ink         = $hex( $scene['palette']['ink'] ?? '', '#f4f2ef' );
		$accent      = $hex( $scene['palette']['accent'] ?? '', '#d8ff3e' );
		$clip        = static function ( string $t, int $n ): string {
			$t = trim( preg_replace( '/[*_]+/', '', $t ) ?? $t );
			return mb_strlen( $t ) > $n ? mb_substr( $t, 0, $n - 1 ) . '…' : $t;
		};
		$wants_media = false;
		foreach ( (array) ( $preset['needs'] ?? array() ) as $need ) {
			if ( in_array( $need['kind'] ?? '', array( 'image', 'video' ), true ) ) {
				$wants_media = true;
			}
		}
		$align  = (string) ( $scene['align'] ?? 'left' );
		$anchor = 'center' === $align ? 'middle' : ( 'right' === $align ? 'end' : 'start' );
		$x      = 'center' === $align ? 80.0 : ( 'right' === $align ? 146.0 : 14.0 );
		$svg    = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" role="img" aria-hidden="true" focusable="false">';
		$svg   .= '<rect width="160" height="90" fill="' . $canvas . '"/>';
		if ( $wants_media ) {
			$svg .= '<rect width="160" height="90" fill="' . $ink . '" fill-opacity="0.10"/>';
			$svg .= '<path d="M0 90 L46 52 L72 74 L104 40 L160 82 L160 90 Z" fill="' . $ink . '" fill-opacity="0.14"/>';
			$svg .= '<circle cx="128" cy="22" r="7" fill="' . $ink . '" fill-opacity="0.18"/>';
		}
		$y     = 24.0;
		$shown = 0;
		foreach ( $scene['layers'] as $l ) {
			if ( ! empty( $l['hidden'] ) || $shown >= 4 ) {
				continue;
			}
			$type = (string) $l['type'];
			$text = isset( $l['text'] ) ? (string) $l['text'] : '';
			if ( 'heading' === $type ) {
				$svg .= '<text x="' . $x . '" y="' . $y . '" text-anchor="' . $anchor . '" font-family="Helvetica,Arial,sans-serif" font-weight="700" font-size="9.5" fill="' . $ink . '">' . esc_html( $clip( $text, 26 ) ) . '</text>';
				$y   += 15;
			} elseif ( 'text' === $type ) {
				$svg .= '<text x="' . $x . '" y="' . $y . '" text-anchor="' . $anchor . '" font-family="Helvetica,Arial,sans-serif" font-size="5.6" fill="' . $ink . '" fill-opacity="0.78">' . esc_html( $clip( $text, 40 ) ) . '</text>';
				$y   += 10;
			} elseif ( 'button' === $type ) {
				$w    = min( 70.0, 16.0 + 4.2 * mb_strlen( $text ) );
				$bx   = 'center' === $align ? 80.0 - $w / 2 : ( 'right' === $align ? 146.0 - $w : 14.0 );
				$svg .= '<rect x="' . round( $bx, 1 ) . '" y="' . ( $y - 6 ) . '" width="' . round( $w, 1 ) . '" height="12" rx="6" fill="' . $accent . '"/>';
				$svg .= '<text x="' . round( $bx + $w / 2, 1 ) . '" y="' . ( $y + 2.2 ) . '" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-weight="700" font-size="5.5" fill="' . $canvas . '">' . esc_html( $clip( $text, 18 ) ) . '</text>';
				$y   += 16;
			} elseif ( 'stat' === $type ) {
				$svg .= '<text x="' . $x . '" y="' . $y . '" text-anchor="' . $anchor . '" font-family="Helvetica,Arial,sans-serif" font-weight="700" font-size="11" fill="' . $accent . '">' . esc_html( number_format_i18n( (float) ( $l['value'] ?? 0 ) ) . (string) ( $l['suffix'] ?? '' ) ) . '</text>';
				$svg .= '<text x="' . $x . '" y="' . ( $y + 6 ) . '" text-anchor="' . $anchor . '" font-family="Helvetica,Arial,sans-serif" font-size="4.6" fill="' . $ink . '" fill-opacity="0.75">' . esc_html( $clip( $text, 30 ) ) . '</text>';
				$y   += 14;
			} else {
				continue;
			}
			++$shown;
			if ( $y > 80 ) {
				break;
			}
		}
		if ( 0 === $shown ) {
			// A template made only of pictures still gets its name on the card, so the card says what it is.
			$svg .= '<text x="80" y="50" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-weight="700" font-size="9" fill="' . $ink . '">' . esc_html( $clip( (string) ( $preset['name'] ?? '' ), 26 ) ) . '</text>';
		}
		return $svg . '</svg>';
	}
}
