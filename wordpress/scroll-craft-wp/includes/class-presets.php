<?php
/**
 * Preset library: built-in starting points and the person's own saved presets.
 *
 * Built-in presets are original to Scroll Craft: plain scene data written for this
 * plugin, with no bundled artwork. Where a preset is meant to sit on a picture or
 * video, it lists the media it wants ("needs") and starts on a plain colour; the
 * person chooses their own file. Nothing is downloaded.
 *
 * User presets are non-public posts of type scroll_craft_preset whose content is
 * one compact scene as JSON. They pass through Scene::validate() on the way in and
 * again on the way out, so a damaged or hand-edited row can never reach a page.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Built-in and user presets.
 */
final class Presets {

	public const POST_TYPE = 'scroll_craft_preset';
	/**
	 * Presets one person may keep, and presets the whole site may hold. Two limits so that one account (a Contributor can
	 * create presets) cannot fill the shared library and lock everyone else out (finding L1 of the 0.4.0 security review).
	 * Counting is not atomic across simultaneous requests, so the limits can be exceeded by a handful in a race; they bound
	 * resource use, they are not a security boundary against that.
	 */
	public const MAX_PER_USER = 40;
	public const MAX_SITE     = 200;

	/**
	 * Register the storage post type for user presets.
	 */
	public static function register(): void {
		register_post_type(
			self::POST_TYPE,
			array(
				'labels'              => array(
					'name'          => __( 'Scroll Craft presets', 'scroll-craft-wp' ),
					'singular_name' => __( 'Preset', 'scroll-craft-wp' ),
				),
				'public'              => false,
				'publicly_queryable'  => false,
				'exclude_from_search' => true,
				'show_ui'             => false,
				'show_in_menu'        => false,
				'show_in_rest'        => false,
				'capability_type'     => 'post',
				'map_meta_cap'        => true,
				'supports'            => array( 'title', 'excerpt', 'editor' ),
				'has_archive'         => false,
				'rewrite'             => false,
				'query_var'           => false,
				'can_export'          => true,
			)
		);
	}

	/**
	 * A media slot a preset wants filled.
	 *
	 * @param string $role  Media role (see Scene_Exchange::ROLES).
	 * @param string $label Plain-language instruction.
	 * @return array<string,string>
	 */
	private static function need( string $role, string $label ): array {
		return array(
			'role'  => $role,
			'kind'  => Scene_Exchange::ROLES[ $role ],
			'label' => $label,
		);
	}

	/**
	 * Build one layer row.
	 *
	 * @param string              $type   heading|text|button.
	 * @param string              $text   Text.
	 * @param float               $from   Start (0..1).
	 * @param float|null          $to     End (0..1) or null to stay.
	 * @param string              $effect rise|reveal|kinetic.
	 * @param array<string,mixed> $extra  Extra keys (name, url, level).
	 * @return array<string,mixed>
	 */
	private static function l( string $type, string $text, float $from, ?float $to = null, string $effect = 'rise', array $extra = array() ): array {
		$row = array(
			'type'   => $type,
			'text'   => $text,
			'effect' => $effect,
			'from'   => $from,
		);
		if ( null !== $to ) {
			$row['to'] = $to;
		}
		return $row + $extra;
	}

	/**
	 * The built-in presets, as plain data. Titles and text are translatable.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function builtin(): array {
		$p    = static function ( string $canvas, string $ink, string $accent ): array {
			return array(
				'canvas' => $canvas,
				'ink'    => $ink,
				'accent' => $accent,
			);
		};
		$bg   = static function ( float $overlay = 0.35 ): array {
			return array(
				'type'    => 'color',
				'overlay' => $overlay,
			);
		};
		$list = array(
			array(
				'id'          => 'fade-in-content',
				'name'        => __( 'Fade-in content', 'scroll-craft-wp' ),
				'description' => __( 'A headline and two short lines that fade in one after another. The gentlest way to add motion.', 'scroll-craft-wp' ),
				'category'    => 'content',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 2,
					'span'       => 3,
					'align'      => 'left',
					'palette'    => $p( '#101820', '#f5f1e8', '#f2b705' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'Say the important thing first', 0.05, null, 'rise', array( 'name' => 'Headline' ) ),
						self::l( 'text', 'Follow it with one clear sentence that explains why it matters to the reader.', 0.25, null, 'rise', array( 'name' => 'Intro' ) ),
						self::l( 'text', 'Add a closing line that tells them what happens next.', 0.5, null, 'rise', array( 'name' => 'Closing line' ) ),
					),
				),
			),
			array(
				'id'          => 'slide-in-content',
				'name'        => __( 'Slide-in content', 'scroll-craft-wp' ),
				'description' => __( 'Text wipes in from the side, with the copy sitting on the right. Good beside a photo on the left of your page.', 'scroll-craft-wp' ),
				'category'    => 'content',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 2,
					'span'       => 3,
					'align'      => 'right',
					'palette'    => $p( '#14213d', '#fdfcf7', '#fca311' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'A fresh way to tell it', 0.05, null, 'reveal', array( 'name' => 'Headline' ) ),
						self::l( 'text', 'Each line wipes into view as the visitor scrolls, so they read at their own pace.', 0.3, null, 'reveal', array( 'name' => 'Body' ) ),
					),
				),
			),
			array(
				'id'          => 'parallax-imagery',
				'name'        => __( 'Parallax imagery', 'scroll-craft-wp' ),
				'description' => __( 'A full-screen picture with a short caption that appears over it. Pick your own photo.', 'scroll-craft-wp' ),
				'category'    => 'media',
				'needs'       => array( self::need( 'background.image', __( 'Choose a large landscape photo', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 2,
					'span'       => 4,
					'align'      => 'left',
					'palette'    => $p( '#0b0c10', '#ffffff', '#7dd3fc' ),
					'background' => $bg( 0.4 ),
					'layers'     => array(
						self::l( 'heading', 'Where it all happens', 0.1, 0.8, 'rise', array( 'name' => 'Caption' ) ),
						self::l( 'text', 'A short sentence about the place, the product or the moment in the picture.', 0.3, null, 'rise', array( 'name' => 'Supporting line' ) ),
					),
				),
			),
			array(
				'id'          => 'pinned-storytelling',
				'name'        => __( 'Pinned storytelling', 'scroll-craft-wp' ),
				'description' => __( 'The screen stays put while four short chapters appear in turn, each replacing the last.', 'scroll-craft-wp' ),
				'category'    => 'story',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 2,
					'span'       => 6,
					'align'      => 'center',
					'palette'    => $p( '#1b1b2f', '#eae7dc', '#e85a4f' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'Chapter one: the problem', 0.0, 0.28, 'rise', array( 'name' => 'Chapter 1' ) ),
						self::l( 'heading', 'Chapter two: what we tried', 0.25, 0.53, 'rise', array( 'name' => 'Chapter 2' ) ),
						self::l( 'heading', 'Chapter three: what worked', 0.5, 0.78, 'rise', array( 'name' => 'Chapter 3' ) ),
						self::l( 'heading', 'Chapter four: what is next', 0.75, null, 'rise', array( 'name' => 'Chapter 4' ) ),
					),
				),
			),
			array(
				'id'          => 'product-showcase',
				'name'        => __( 'Product showcase', 'scroll-craft-wp' ),
				'description' => __( 'A product photo with a name, a one-line benefit and a button. Replace the words and the picture.', 'scroll-craft-wp' ),
				'category'    => 'marketing',
				'needs'       => array( self::need( 'background.image', __( 'Choose a product photo', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 2,
					'span'       => 4,
					'align'      => 'left',
					'palette'    => $p( '#0f172a', '#f8fafc', '#38bdf8' ),
					'background' => $bg( 0.45 ),
					'layers'     => array(
						self::l( 'heading', 'Meet the Everyday Pack', 0.05, null, 'rise', array( 'name' => 'Product name' ) ),
						self::l( 'text', 'Light enough for the commute, roomy enough for the weekend.', 0.25, null, 'rise', array( 'name' => 'Benefit' ) ),
						self::l(
							'button',
							'See the details',
							0.5,
							null,
							'rise',
							array(
								'name' => 'Button',
								'url'  => '#details',
							)
						),
					),
				),
			),
			array(
				'id'          => 'image-reveal',
				'name'        => __( 'Image reveal', 'scroll-craft-wp' ),
				'description' => __( 'A picture first, then a heading that wipes in across it and a line that follows.', 'scroll-craft-wp' ),
				'category'    => 'media',
				'needs'       => array( self::need( 'background.image', __( 'Choose the picture to reveal', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 2,
					'span'       => 3.5,
					'align'      => 'center',
					'palette'    => $p( '#000000', '#ffffff', '#ffd166' ),
					'background' => $bg( 0.3 ),
					'layers'     => array(
						self::l( 'heading', 'See it for yourself', 0.2, null, 'reveal', array( 'name' => 'Reveal heading' ) ),
						self::l( 'text', 'The picture stays still while the words arrive.', 0.5, null, 'reveal', array( 'name' => 'Reveal line' ) ),
					),
				),
			),
			array(
				'id'          => 'animated-typography',
				'name'        => __( 'Animated typography', 'scroll-craft-wp' ),
				'description' => __( 'Big words arrive one at a time. Best with short, punchy headlines.', 'scroll-craft-wp' ),
				'category'    => 'content',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 2,
					'span'       => 4,
					'align'      => 'center',
					'palette'    => $p( '#f4f1de', '#1d1d1b', '#b5402a' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'Make every word count', 0.05, 0.5, 'kinetic', array( 'name' => 'Big line 1' ) ),
						self::l( 'heading', 'Then let it breathe', 0.45, null, 'kinetic', array( 'name' => 'Big line 2' ) ),
					),
				),
			),
			array(
				'id'          => 'scroll-video',
				'name'        => __( 'Scroll-controlled video', 'scroll-craft-wp' ),
				'description' => __( 'A short video that plays forwards and backwards as the visitor scrolls, with a caption on top.', 'scroll-craft-wp' ),
				'category'    => 'media',
				'needs'       => array(
					self::need( 'background.video', __( 'Choose a short MP4 or WebM clip (5 to 15 seconds)', 'scroll-craft-wp' ) ),
					self::need( 'background.poster', __( 'Choose a cover image (shown while the video loads)', 'scroll-craft-wp' ) ),
				),
				'scene'       => array(
					'version'    => 2,
					'span'       => 5,
					'align'      => 'left',
					'palette'    => $p( '#0b0c10', '#f4f2ef', '#d8ff3e' ),
					'background' => $bg( 0.35 ),
					'layers'     => array(
						self::l( 'heading', 'Scroll to move the film', 0.05, 0.6, 'rise', array( 'name' => 'Caption' ) ),
						self::l( 'text', 'The clip follows your finger, forwards and back.', 0.3, null, 'rise', array( 'name' => 'Hint' ) ),
					),
				),
			),
			array(
				'id'          => 'multi-layer-story',
				'name'        => __( 'Multi-layer storytelling', 'scroll-craft-wp' ),
				'description' => __( 'Six pieces of text that overlap on purpose: a title that stays, with lines arriving and leaving around it.', 'scroll-craft-wp' ),
				'category'    => 'story',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 2,
					'span'       => 7,
					'align'      => 'left',
					'palette'    => $p( '#10002b', '#f1e9ff', '#c77dff' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'The long way round', 0.0, null, 'rise', array( 'name' => 'Title (stays)' ) ),
						self::l( 'text', 'It started with a question nobody wanted to ask.', 0.1, 0.35, 'rise', array( 'name' => 'Beat 1' ) ),
						self::l( 'text', 'Then a small experiment turned into a habit.', 0.3, 0.55, 'rise', array( 'name' => 'Beat 2' ) ),
						self::l( 'text', 'The habit became a team, and the team became a movement.', 0.5, 0.75, 'reveal', array( 'name' => 'Beat 3' ) ),
						self::l( 'text', 'Today, thousands take part.', 0.7, null, 'reveal', array( 'name' => 'Beat 4' ) ),
						self::l(
							'button',
							'Join in',
							0.85,
							null,
							'rise',
							array(
								'name' => 'Button',
								'url'  => '#join',
							)
						),
					),
				),
			),
			array(
				'id'          => 'hero-banner',
				'name'        => __( 'Hero banner', 'scroll-craft-wp' ),
				'description' => __( 'A bold opening for the top of a page: headline, sub-line and a button, over your photo.', 'scroll-craft-wp' ),
				'category'    => 'marketing',
				'needs'       => array( self::need( 'background.image', __( 'Choose a hero photo', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 2,
					'span'       => 2.5,
					'align'      => 'left',
					'palette'    => $p( '#1a1a1a', '#ffffff', '#ff6b35' ),
					'background' => $bg( 0.5 ),
					'layers'     => array(
						self::l( 'heading', 'Your big promise goes here', 0.0, null, 'rise', array( 'name' => 'Headline' ) ),
						self::l( 'text', 'One sentence that says who it is for and what they get.', 0.15, null, 'rise', array( 'name' => 'Sub-line' ) ),
						self::l(
							'button',
							'Get started',
							0.3,
							null,
							'rise',
							array(
								'name' => 'Button',
								'url'  => '#start',
							)
						),
					),
				),
			),
			array(
				'id'          => 'call-to-action',
				'name'        => __( 'Call-to-action section', 'scroll-craft-wp' ),
				'description' => __( 'A short, high-contrast closing section that asks for one thing. Use it at the end of a page.', 'scroll-craft-wp' ),
				'category'    => 'marketing',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 2,
					'span'       => 2,
					'align'      => 'center',
					'palette'    => $p( '#fffbeb', '#1f2937', '#b91c1c' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'Ready when you are', 0.0, null, 'rise', array( 'name' => 'Ask' ) ),
						self::l( 'text', 'Tell people exactly what happens when they click.', 0.15, null, 'rise', array( 'name' => 'Reassurance' ) ),
						self::l(
							'button',
							'Take the first step',
							0.3,
							null,
							'rise',
							array(
								'name' => 'Button',
								'url'  => '#action',
							)
						),
					),
				),
			),
		);
		$list = array_merge( $list, self::layout_presets( $p, $bg ) );
		foreach ( $list as $i => $preset ) {
			$list[ $i ]['builtin'] = true;
		}
		return $list;
	}

	/**
	 * A picture the person still has to add. Pictures are never bundled: the preset holds a hidden
	 * placeholder layer, and the person chooses their own file and describes it.
	 *
	 * @param string $label Plain-language instruction.
	 * @return array<string,string>
	 */
	private static function need_picture( string $label ): array {
		return array(
			'role'  => 'layer.image',
			'kind'  => 'image',
			'label' => $label,
		);
	}

	/**
	 * A hidden picture placeholder layer.
	 *
	 * @param string              $name  Editor label.
	 * @param float               $from  Start.
	 * @param float|null          $to    End.
	 * @param array<string,mixed> $extra Extra keys (effect, depth, scaleTo, direction, ease, fx, text).
	 * @return array<string,mixed>
	 */
	private static function pic( string $name, float $from, ?float $to = null, array $extra = array() ): array {
		$row = array(
			'type'   => 'image',
			'hidden' => true,
			'name'   => $name,
			'effect' => 'rise',
			'from'   => $from,
		);
		if ( null !== $to ) {
			$row['to'] = $to;
		}
		return $extra + $row;
	}

	/**
	 * Presets that show off the version 3 layouts. All original: text, timing and colours only.
	 *
	 * @param callable $p  Palette builder.
	 * @param callable $bg Background builder.
	 * @return array<int,array<string,mixed>>
	 */
	private static function layout_presets( callable $p, callable $bg ): array {
		return array(
			array(
				'id'          => 'photo-gallery',
				'name'        => __( 'Animated photo gallery', 'scroll-craft-wp' ),
				'description' => __( 'The page scrolls sideways through your photos, each with a caption. Add four to six pictures.', 'scroll-craft-wp' ),
				'category'    => 'gallery',
				'needs'       => array( self::need_picture( __( 'Add 4 to 6 photos and describe each one', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'gallery',
					'span'       => 5,
					'align'      => 'left',
					'palette'    => $p( '#16130f', '#f6efe3', '#e0a458' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'A season in pictures', 0.0, null, 'rise', array( 'name' => 'Title' ) ),
						self::l( 'text', 'Scroll to move along the wall.', 0.0, null, 'rise', array( 'name' => 'Hint' ) ),
						self::pic( 'Photo 1', 0.0, null, array( 'text' => 'First caption' ) ),
						self::pic( 'Photo 2', 0.0, null, array( 'text' => 'Second caption' ) ),
						self::pic( 'Photo 3', 0.0, null, array( 'text' => 'Third caption' ) ),
						self::pic( 'Photo 4', 0.0, null, array( 'text' => 'Fourth caption' ) ),
					),
				),
			),
			array(
				'id'          => 'split-storytelling',
				'name'        => __( 'Split-screen storytelling', 'scroll-craft-wp' ),
				'description' => __( 'A picture on one side that changes while the story unfolds on the other.', 'scroll-craft-wp' ),
				'category'    => 'story',
				'needs'       => array( self::need_picture( __( 'Add two pictures, one for each half of the story', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'split',
					'span'       => 5,
					'align'      => 'left',
					'palette'    => $p( '#0f1b2d', '#eef2f7', '#5eead4' ),
					'background' => $bg(),
					'layers'     => array(
						self::pic(
							'Picture: before',
							0.0,
							0.5,
							array(
								'effect'    => 'reveal',
								'direction' => 'left',
							)
						),
						self::pic(
							'Picture: after',
							0.5,
							null,
							array(
								'effect'    => 'reveal',
								'direction' => 'right',
							)
						),
						self::l(
							'heading',
							'Where we started',
							0.02,
							0.48,
							'rise',
							array(
								'name' => 'Chapter 1',
								'fx'   => 'slide-right',
							)
						),
						self::l(
							'heading',
							'What changed',
							0.52,
							null,
							'rise',
							array(
								'name' => 'Chapter 2',
								'fx'   => 'slide-right',
							)
						),
					),
				),
			),
			array(
				'id'          => 'product-spotlight',
				'name'        => __( 'Product spotlight', 'scroll-craft-wp' ),
				'description' => __( 'One product photo that grows and turns slightly, with callouts and a key number on either side.', 'scroll-craft-wp' ),
				'category'    => 'marketing',
				'needs'       => array( self::need_picture( __( 'Add one clear product photo', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'product',
					'span'       => 5,
					'align'      => 'left',
					'palette'    => $p( '#f4f1ec', '#1d1b19', '#c2410c' ),
					'background' => $bg(),
					'layers'     => array(
						self::pic(
							'Product',
							0.0,
							null,
							array(
								'scaleTo'  => 1.25,
								'rotateTo' => 6,
								'ease'     => 'out',
							)
						),
						self::l(
							'heading',
							'Built to last',
							0.15,
							0.8,
							'rise',
							array(
								'name'  => 'Callout 1',
								'level' => 3,
								'fx'    => 'slide-right',
								'ease'  => 'out',
							)
						),
						array(
							'type'   => 'stat',
							'text'   => 'Years of warranty',
							'value'  => 10,
							'effect' => 'rise',
							'from'   => 0.3,
							'name'   => 'Key number',
							'ease'   => 'expo',
						),
						self::l(
							'text',
							'One line about the feature people ask about most.',
							0.45,
							null,
							'rise',
							array(
								'name' => 'Callout 2',
								'fx'   => 'slide-left',
							)
						),
					),
				),
			),
			array(
				'id'          => 'typographic-poster',
				'name'        => __( 'Typographic poster', 'scroll-craft-wp' ),
				'description' => __( 'Giant words that arrive one after another. No picture needed.', 'scroll-craft-wp' ),
				'category'    => 'typography',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'typographic',
					'span'       => 4,
					'align'      => 'left',
					'palette'    => $p( '#f2e9e4', '#22223b', '#c9184a' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'Make it loud', 0.04, 0.4, 'kinetic', array( 'name' => 'Line 1' ) ),
						self::l( 'heading', 'Make it clear', 0.36, 0.72, 'kinetic', array( 'name' => 'Line 2' ) ),
						self::l( 'heading', 'Make it yours', 0.68, null, 'kinetic', array( 'name' => 'Line 3' ) ),
					),
				),
			),
			array(
				'id'          => 'layered-parallax',
				'name'        => __( 'Layered parallax scene', 'scroll-craft-wp' ),
				'description' => __( 'Pictures float at different depths behind a headline. Add two or three cut-out or soft photos.', 'scroll-craft-wp' ),
				'category'    => 'media',
				'needs'       => array( self::need_picture( __( 'Add 2 or 3 pictures to float at different depths', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'parallax',
					'span'       => 4,
					'align'      => 'center',
					'palette'    => $p( '#101828', '#f9fafb', '#fbbf24' ),
					'background' => $bg(),
					'layers'     => array(
						self::pic(
							'Back picture',
							0.0,
							null,
							array(
								'depth' => -0.5,
								'fx'    => 'fade',
							)
						),
						self::pic(
							'Middle picture',
							0.0,
							null,
							array(
								'depth' => 0.2,
								'fx'    => 'fade',
							)
						),
						self::pic(
							'Front picture',
							0.1,
							null,
							array(
								'depth' => 0.55,
								'fx'    => 'zoom',
							)
						),
						self::l( 'heading', 'Depth makes it real', 0.1, null, 'rise', array( 'name' => 'Headline' ) ),
					),
				),
			),
			array(
				'id'          => 'sequential-chapters',
				'name'        => __( 'Sequential storytelling', 'scroll-craft-wp' ),
				'description' => __( 'Five short chapters take the stage one at a time, each handing over to the next.', 'scroll-craft-wp' ),
				'category'    => 'story',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'sequence',
					'span'       => 7,
					'align'      => 'center',
					'palette'    => $p( '#14110f', '#f5ebe0', '#d5bdaf' ),
					'background' => $bg(),
					'layers'     => array(
						self::l(
							'heading',
							'It began with a question',
							0.0,
							0.22,
							'rise',
							array(
								'name' => 'Stage 1',
								'ease' => 'in-out',
							)
						),
						self::l(
							'heading',
							'Then came a small test',
							0.2,
							0.42,
							'rise',
							array(
								'name' => 'Stage 2',
								'ease' => 'in-out',
							)
						),
						self::l(
							'heading',
							'The test grew',
							0.4,
							0.62,
							'rise',
							array(
								'name' => 'Stage 3',
								'ease' => 'in-out',
							)
						),
						self::l(
							'heading',
							'People joined in',
							0.6,
							0.82,
							'rise',
							array(
								'name' => 'Stage 4',
								'ease' => 'in-out',
							)
						),
						self::l(
							'heading',
							'And now it is yours',
							0.8,
							null,
							'rise',
							array(
								'name' => 'Stage 5',
								'ease' => 'in-out',
							)
						),
					),
				),
			),
			array(
				'id'          => 'horizontal-journey',
				'name'        => __( 'Horizontal journey', 'scroll-craft-wp' ),
				'description' => __( 'Scrolling down moves a row of steps sideways: a headline, two numbers and a button.', 'scroll-craft-wp' ),
				'category'    => 'story',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'horizontal',
					'span'       => 5,
					'align'      => 'left',
					'palette'    => $p( '#0b132b', '#f1faee', '#ffd166' ),
					'background' => $bg(),
					'layers'     => array(
						self::l( 'heading', 'Follow the path', 0.0, null, 'rise', array( 'name' => 'Start' ) ),
						array(
							'type'   => 'stat',
							'text'   => 'People helped this year',
							'value'  => 12500,
							'suffix' => '+',
							'effect' => 'rise',
							'from'   => 0.2,
							'name'   => 'Number 1',
						),
						array(
							'type'   => 'stat',
							'text'   => 'Volunteers',
							'value'  => 340,
							'effect' => 'rise',
							'from'   => 0.4,
							'name'   => 'Number 2',
						),
						self::l( 'text', 'Every step is a person who showed up.', 0.6, null, 'rise', array( 'name' => 'Note' ) ),
						self::l(
							'button',
							'Join us',
							0.8,
							null,
							'rise',
							array(
								'name' => 'Button',
								'url'  => '#join',
							)
						),
					),
				),
			),
			array(
				'id'          => 'reveal-showcase',
				'name'        => __( 'Picture reveal', 'scroll-craft-wp' ),
				'description' => __( 'A full-screen picture opens like an iris as the visitor scrolls, with a caption underneath.', 'scroll-craft-wp' ),
				'category'    => 'media',
				'needs'       => array( self::need_picture( __( 'Add the picture to reveal', 'scroll-craft-wp' ) ) ),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'reveal',
					'span'       => 4,
					'align'      => 'left',
					'palette'    => $p( '#0a0a0a', '#fafafa', '#38bdf8' ),
					'background' => $bg(),
					'layers'     => array(
						self::pic(
							'Picture',
							0.05,
							null,
							array(
								'effect'    => 'reveal',
								'direction' => 'iris',
								'ease'      => 'out',
								'text'      => 'A short caption',
							)
						),
					),
				),
			),
			array(
				'id'          => 'hero-with-actions',
				'name'        => __( 'Hero with two actions', 'scroll-craft-wp' ),
				'description' => __( 'A big centred headline, one supporting line and two buttons. Works on a colour or a photo.', 'scroll-craft-wp' ),
				'category'    => 'marketing',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'hero',
					'span'       => 3,
					'align'      => 'center',
					'palette'    => $p( '#1a1423', '#f7f2fa', '#ff9f1c' ),
					'background' => $bg(),
					'layers'     => array(
						self::l(
							'heading',
							'The headline people remember',
							0.0,
							null,
							'rise',
							array(
								'name' => 'Headline',
								'ease' => 'expo',
							)
						),
						self::l( 'text', 'One supporting sentence that says who it is for.', 0.12, null, 'rise', array( 'name' => 'Support' ) ),
						self::l(
							'button',
							'Get started',
							0.25,
							null,
							'rise',
							array(
								'name' => 'Primary',
								'url'  => '#start',
							)
						),
						self::l(
							'button',
							'Learn more',
							0.32,
							null,
							'rise',
							array(
								'name' => 'Secondary',
								'url'  => '#learn',
							)
						),
					),
				),
			),
			array(
				'id'          => 'impact-call-to-action',
				'name'        => __( 'Impact numbers and call to action', 'scroll-craft-wp' ),
				'description' => __( 'Two numbers count up, then one clear request. Good before a donate or sign-up form.', 'scroll-craft-wp' ),
				'category'    => 'marketing',
				'needs'       => array(),
				'scene'       => array(
					'version'    => 3,
					'layout'     => 'cta',
					'span'       => 3,
					'align'      => 'center',
					'palette'    => $p( '#fff7ed', '#1c1917', '#9a3412' ),
					'background' => $bg(),
					'layers'     => array(
						array(
							'type'   => 'stat',
							'text'   => 'Meals served',
							'value'  => 48000,
							'effect' => 'rise',
							'from'   => 0.0,
							'name'   => 'Number 1',
							'ease'   => 'out',
						),
						array(
							'type'   => 'stat',
							'text'   => 'Neighbours welcomed',
							'value'  => 9200,
							'effect' => 'rise',
							'from'   => 0.12,
							'name'   => 'Number 2',
							'ease'   => 'out',
						),
						self::l(
							'button',
							'Be part of it',
							0.35,
							null,
							'rise',
							array(
								'name' => 'Button',
								'url'  => '#give',
							)
						),
					),
				),
			),
		);
	}

	/**
	 * One built-in preset, or null.
	 *
	 * @param string $id Preset id.
	 * @return array<string,mixed>|null
	 */
	public static function builtin_by_id( string $id ): ?array {
		foreach ( self::builtin() as $p ) {
			if ( $p['id'] === $id ) {
				return $p;
			}
		}
		return null;
	}

	/**
	 * A small SVG that shows a scene's timeline: when each piece appears and leaves.
	 * Generated from the scene, so it can never disagree with it. Only validated
	 * colours and numbers are written into the markup.
	 *
	 * @param array<string,mixed> $scene Validated scene.
	 */
	public static function thumbnail_svg( array $scene ): string {
		$hex    = static function ( $v, string $fallback ): string {
			return ( is_string( $v ) && 1 === preg_match( '/^#[0-9a-f]{6}$/Di', $v ) ) ? strtolower( $v ) : $fallback;
		};
		$canvas = $hex( $scene['palette']['canvas'] ?? '', '#0b0c10' );
		$ink    = $hex( $scene['palette']['ink'] ?? '', '#f4f2ef' );
		$accent = $hex( $scene['palette']['accent'] ?? '', '#d8ff3e' );
		$layers = array_values( $scene['layers'] );
		$n      = max( 1, count( $layers ) );
		$rowh   = min( 10.0, 64.0 / $n );
		$svg    = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" role="img" aria-hidden="true" focusable="false">';
		$svg   .= '<rect width="160" height="90" rx="6" fill="' . $canvas . '"/>';
		$svg   .= '<rect x="10" y="14" width="140" height="64" rx="3" fill="' . $ink . '" fill-opacity="0.06"/>';
		foreach ( $layers as $i => $l ) {
			$from = (float) $l['from'];
			$to   = null !== $l['to'] ? (float) $l['to'] : 1.0;
			$x    = 10 + 140 * $from;
			$w    = max( 3.0, 140 * ( $to - $from ) );
			$y    = 14 + $i * ( 64 / $n ) + ( ( 64 / $n ) - $rowh ) / 2;
			$fill = 'button' === $l['type'] ? $accent : ( 'heading' === $l['type'] ? $ink : $ink );
			$op   = empty( $l['hidden'] ) ? ( 'text' === $l['type'] ? '0.55' : '0.95' ) : '0.2';
			$svg .= sprintf( '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="2" fill="%s" fill-opacity="%s"/>', $x, $y, $w, $rowh * 0.7, $fill, $op );
		}
		$svg .= '<rect x="10" y="6" width="140" height="3" rx="1.5" fill="' . $accent . '"/>';
		return $svg . '</svg>';
	}

	/**
	 * Public summary of a preset for lists (scene included, so the client needs no second request).
	 *
	 * @param array<string,mixed> $preset Preset (built-in or user).
	 * @return array<string,mixed>
	 */
	public static function summary( array $preset ): array {
		$v = Scene::validate( $preset['scene'] );
		return array(
			'id'          => (string) $preset['id'],
			'name'        => (string) $preset['name'],
			'description' => (string) $preset['description'],
			'category'    => (string) ( $preset['category'] ?? 'mine' ),
			'builtin'     => ! empty( $preset['builtin'] ),
			'needs'       => $preset['needs'] ?? array(),
			'layers'      => $v['ok'] ? count( $v['scene']['layers'] ) : 0,
			'thumbnail'   => $v['ok'] ? self::thumbnail_svg( $v['scene'] ) : '',
			'scene'       => $v['ok'] ? Scene::to_input( $v['scene'] ) : null,
		);
	}

	// -------------------------------------------------------------- user presets.

	/**
	 * Convert a stored post into a preset array, or null when it cannot be trusted.
	 *
	 * @param \WP_Post $post Preset post.
	 * @return array<string,mixed>|null
	 */
	private static function from_post( \WP_Post $post ): ?array {
		$r = Scene::validate_json( $post->post_content );
		if ( ! $r['ok'] ) {
			return null;
		}
		$needs = get_post_meta( $post->ID, '_sc_needs', true );
		return array(
			'id'          => 'user-' . $post->ID,
			'name'        => $post->post_title,
			'description' => $post->post_excerpt,
			'category'    => 'mine',
			'builtin'     => false,
			'needs'       => is_array( $needs ) ? $needs : array(),
			'scene'       => Scene::to_input( $r['scene'] ),
		);
	}

	/**
	 * The signed-in person's view of all user presets.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function user_presets(): array {
		$posts = get_posts(
			array(
				'post_type'   => self::POST_TYPE,
				'post_status' => 'publish',
				'numberposts' => self::MAX_SITE,
				'orderby'     => 'title',
				'order'       => 'ASC',
			)
		);
		$out   = array();
		foreach ( $posts as $post ) {
			$p = self::from_post( $post );
			if ( null !== $p ) {
				$row               = self::summary( $p );
				$row['can_edit']   = current_user_can( 'edit_post', $post->ID );
				$row['can_delete'] = current_user_can( 'delete_post', $post->ID );
				$out[]             = $row;
			}
		}
		return $out;
	}

	/**
	 * Parse an id like "user-12" to a post ID (0 when it is not one).
	 *
	 * @param string $id Preset id.
	 */
	public static function user_post_id( string $id ): int {
		return 1 === preg_match( '/^user-([1-9][0-9]{0,9})$/D', $id, $m ) ? (int) $m[1] : 0;
	}

	/**
	 * Find any preset (built-in or user) by id. User presets are only returned to people who can edit posts.
	 *
	 * @param string $id Preset id.
	 * @return array<string,mixed>|null
	 */
	public static function find( string $id ): ?array {
		$builtin = self::builtin_by_id( $id );
		if ( null !== $builtin ) {
			return $builtin;
		}
		$pid = self::user_post_id( $id );
		if ( ! $pid || ! current_user_can( 'edit_posts' ) ) {
			return null;
		}
		$post = get_post( $pid );
		return ( $post instanceof \WP_Post && self::POST_TYPE === $post->post_type ) ? self::from_post( $post ) : null;
	}

	/**
	 * Clean a name or description for storage.
	 *
	 * @param mixed $v   Value.
	 * @param int   $max Maximum characters.
	 */
	private static function clean( $v, int $max ): string {
		$v = is_string( $v ) ? $v : '';
		$v = preg_replace( '/<[^>]*>?/', '', $v ) ?? '';
		$v = trim( preg_replace( '/\s+/u', ' ', preg_replace( '/[\x00-\x1F\x7F]/', ' ', $v ) ?? '' ) ?? '' );
		return mb_substr( $v, 0, $max, 'UTF-8' );
	}

	/**
	 * Save a new user preset from a scene.
	 *
	 * @param string              $name        Name.
	 * @param string              $description Description.
	 * @param array<string,mixed> $scene       Decoded scene (validated here).
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,preset:?array<string,mixed>}
	 */
	public static function create( string $name, string $description, array $scene ): array {
		return self::write( 0, $name, $description, $scene );
	}

	/**
	 * Update a user preset (name, description and/or scene).
	 *
	 * @param int                      $post_id     Preset post ID.
	 * @param string|null              $name        New name or null to keep.
	 * @param string|null              $description New description or null to keep.
	 * @param array<string,mixed>|null $scene       New scene or null to keep.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,preset:?array<string,mixed>}
	 */
	public static function update( int $post_id, ?string $name, ?string $description, ?array $scene ): array {
		$post = get_post( $post_id );
		if ( ! ( $post instanceof \WP_Post ) || self::POST_TYPE !== $post->post_type ) {
			return self::fail( 'not_found', __( 'That preset no longer exists.', 'scroll-craft-wp' ) );
		}
		$cur = self::from_post( $post );
		return self::write(
			$post_id,
			null !== $name ? $name : $post->post_title,
			null !== $description ? $description : $post->post_excerpt,
			null !== $scene ? $scene : ( null !== $cur ? $cur['scene'] : array() )
		);
	}

	/**
	 * Failure result.
	 *
	 * @param string $code    Code.
	 * @param string $message Message.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,preset:?array<string,mixed>}
	 */
	private static function fail( string $code, string $message ): array {
		return array(
			'ok'     => false,
			'errors' => array(
				array(
					'path'    => '',
					'code'    => $code,
					'message' => $message,
				),
			),
			'preset' => null,
		);
	}

	/**
	 * Validate and store.
	 *
	 * @param int                 $post_id     0 to create.
	 * @param string              $name        Name.
	 * @param string              $description Description.
	 * @param array<string,mixed> $scene       Scene.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,preset:?array<string,mixed>}
	 */
	private static function write( int $post_id, string $name, string $description, array $scene ): array {
		$name = self::clean( $name, Scene_Exchange::NAME_MAX );
		if ( '' === $name ) {
			return self::fail( 'required', __( 'Give the preset a name.', 'scroll-craft-wp' ) );
		}
		$r = Scene::validate( $scene );
		if ( ! $r['ok'] ) {
			return array(
				'ok'     => false,
				'errors' => $r['errors'],
				'preset' => null,
			);
		}
		if ( 0 === $post_id ) {
			$mine = count(
				get_posts(
					array(
						'post_type'   => self::POST_TYPE,
						'post_status' => 'publish',
						'author'      => get_current_user_id(),
						'numberposts' => self::MAX_PER_USER + 1,
						'fields'      => 'ids',
					)
				)
			);
			if ( $mine >= self::MAX_PER_USER ) {
				/* translators: %d: maximum number of presets one person may keep. */
				return self::fail( 'too_many', sprintf( __( 'You can keep up to %d presets of your own. Delete one first.', 'scroll-craft-wp' ), self::MAX_PER_USER ) );
			}
			$all = count(
				get_posts(
					array(
						'post_type'   => self::POST_TYPE,
						'post_status' => 'publish',
						'numberposts' => self::MAX_SITE + 1,
						'fields'      => 'ids',
					)
				)
			);
			if ( $all >= self::MAX_SITE ) {
				/* translators: %d: maximum number of presets on the site. */
				return self::fail( 'site_full', sprintf( __( 'This site\'s preset library is full (%d presets). Ask an administrator to delete some.', 'scroll-craft-wp' ), self::MAX_SITE ) );
			}
		}
		// A preset never carries the attachment IDs of the site it was made on: they would point at the
		// wrong files elsewhere. The media it needs are recorded by role instead.
		$needs = array();
		$input = Scene::to_input( $r['scene'] );
		foreach ( array(
			'background.image'  => $input['background']['image'] ?? null,
			'background.video'  => $input['background']['video'] ?? null,
			'background.poster' => $input['background']['poster'] ?? null,
		) as $role => $id ) {
			if ( $id ) {
				$needs[] = self::need( $role, __( 'Choose your own file', 'scroll-craft-wp' ) );
			}
		}
		$input = Scene::strip_media( $input );
		$data  = array(
			'post_type'    => self::POST_TYPE,
			'post_status'  => 'publish',
			'post_title'   => $name,
			'post_excerpt' => self::clean( $description, Scene_Exchange::DESCRIPTION_MAX ),
			'post_content' => (string) wp_json_encode( $input, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ),
		);
		if ( $post_id > 0 ) {
			$data['ID'] = $post_id;
		}
		$saved = $post_id > 0 ? wp_update_post( wp_slash( $data ), true ) : wp_insert_post( wp_slash( $data ), true );
		if ( is_wp_error( $saved ) || ! $saved ) { // @phpstan-ignore booleanNot.alwaysFalse
			return self::fail( 'save_failed', __( 'The preset could not be saved.', 'scroll-craft-wp' ) );
		}
		update_post_meta( (int) $saved, '_sc_needs', $needs );
		$post = get_post( (int) $saved );
		$p    = $post instanceof \WP_Post ? self::from_post( $post ) : null;
		return array(
			'ok'     => null !== $p,
			'errors' => array(),
			'preset' => null !== $p ? self::summary( $p ) : null,
		);
	}

	/**
	 * Duplicate any preset into a new user preset.
	 *
	 * @param string $id Preset id (built-in or user).
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,preset:?array<string,mixed>}
	 */
	public static function duplicate( string $id ): array {
		$src = self::find( $id );
		if ( null === $src ) {
			return self::fail( 'not_found', __( 'That preset no longer exists.', 'scroll-craft-wp' ) );
		}
		/* translators: %s: preset name. */
		$name = sprintf( __( '%s (copy)', 'scroll-craft-wp' ), $src['name'] );
		$res  = self::write( 0, $name, (string) $src['description'], $src['scene'] );
		if ( $res['ok'] && ! empty( $src['needs'] ) && null !== $res['preset'] ) {
			$pid = self::user_post_id( $res['preset']['id'] );
			if ( $pid ) {
				update_post_meta( $pid, '_sc_needs', $src['needs'] );
				$res['preset']['needs'] = $src['needs'];
			}
		}
		return $res;
	}
}
