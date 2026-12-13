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
	public const MAX_USER  = 100;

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
					'palette'    => $p( '#f4f1de', '#1d1d1b', '#e07a5f' ),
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
		foreach ( $list as $i => $preset ) {
			$list[ $i ]['builtin'] = true;
		}
		return $list;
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
				'post_type'        => self::POST_TYPE,
				'post_status'      => 'publish',
				'numberposts'      => self::MAX_USER,
				'orderby'          => 'title',
				'order'            => 'ASC',
				'suppress_filters' => true,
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
		if ( 0 === $post_id && count(
			get_posts(
				array(
					'post_type'        => self::POST_TYPE,
					'post_status'      => 'publish',
					'numberposts'      => self::MAX_USER + 1,
					'fields'           => 'ids',
					'suppress_filters' => true,
				)
			)
		) >= self::MAX_USER ) {
			/* translators: %d: maximum number of presets. */
			return self::fail( 'too_many', sprintf( __( 'You can keep up to %d presets. Delete one first.', 'scroll-craft-wp' ), self::MAX_USER ) );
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
		$input['background'] = array(
			'type'    => 'color',
			'overlay' => $input['background']['overlay'],
		);
		$data                = array(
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
