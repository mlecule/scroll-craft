<?php
/**
 * Scene import and export: the versioned exchange envelope.
 *
 * Pure logic (no WordPress calls beyond wp_json_encode and the translation
 * helpers), so it is unit tested without a site. WordPress-specific work
 * (permissions, nonces, creating posts, looking up attachments) lives in
 * Library and the REST controller, which call into this class.
 *
 * Security properties, each covered by tests:
 *  - Closed world at every level: unknown keys are errors, never ignored.
 *  - The scene inside an envelope is validated by Scene::validate(); nothing is
 *    stored or rendered that the editor could not have produced.
 *  - Media are never referenced by attachment ID, URL or path. An envelope names
 *    the media a scene needs (role, kind, file name, type) and the importer must
 *    attach media from its own Media Library. Nothing is downloaded, ever.
 *  - Exports contain the scene and descriptive media metadata only: no site
 *    URL, user, author, credentials, options or IDs.
 *  - Size, depth and list lengths are capped before and after decoding.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Builds and parses exchange envelopes.
 */
final class Scene_Exchange {

	public const FORMAT           = 'scroll-craft-scene';
	public const EXCHANGE_VERSION = 1;
	public const MAX_BYTES        = 100000;
	public const MAX_DEPTH        = 12;
	public const NAME_MAX         = 120;
	public const DESCRIPTION_MAX  = 300;
	public const FILENAME_MAX     = 120;
	public const ALT_MAX          = 200;

	/**
	 * Media roles an envelope can request, and the kind of file each needs.
	 */
	public const ROLES = array(
		'background.image'  => 'image',
		'background.video'  => 'video',
		'background.poster' => 'image',
	);

	/** Pictures placed in layers are requested as layer.image.N, where N is the layer's position (0 to 11). */
	public const LAYER_IMAGE_ROLE = '/^layer\.image\.(?:[0-9]|1[01])$/D';

	/**
	 * The kind of file a role needs, or null when the role is not one this format knows.
	 *
	 * @param mixed $role Role text.
	 */
	public static function role_kind( $role ): ?string {
		if ( ! is_string( $role ) ) {
			return null;
		}
		if ( isset( self::ROLES[ $role ] ) ) {
			return self::ROLES[ $role ];
		}
		return 1 === preg_match( self::LAYER_IMAGE_ROLE, $role ) ? 'image' : null;
	}

	private const ENVELOPE_KEYS = array( 'format', 'exchange_version', 'generator', 'name', 'description', 'scene', 'media' );
	private const MEDIA_KEYS    = array( 'role', 'kind', 'filename', 'mime', 'width', 'height', 'alt' );
	/** File extensions a media entry may carry, per kind. A file name is only a hint for a person; it is never used to write a file. */
	private const EXT = array(
		'image' => array( 'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif' ),
		'video' => array( 'mp4', 'webm', 'm4v' ),
	);
	/** Executable or active-content extensions that may not appear anywhere in a name (blocks "shell.php.png" style tricks). */
	private const BAD_SEGMENT = '/^(php\d?|phtml|pht|phps|phar|html?|xhtml|svgz?|js|mjs|exe|dll|sh|bat|cmd|com|scr|msi|asp|aspx|jsp|cgi|pl|py|htaccess)$/i';
	private const MIME        = array(
		'image' => array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif' ),
		'video' => array( 'video/mp4', 'video/webm' ),
	);

	/**
	 * Build an envelope from a validated scene.
	 *
	 * @param array<string,mixed> $scene    Validated scene (Scene::validate()).
	 * @param string              $name     Display name.
	 * @param string              $description Optional description.
	 * @param callable            $describe Returns {filename,mime,width?,height?,alt?} for an attachment ID and kind, or null.
	 * @phpstan-param callable(int,string):?array<string,mixed>|null $describe
	 * @param string              $generator Informational producer string.
	 * @return array<string,mixed>
	 */
	public static function export( array $scene, string $name, string $description = '', ?callable $describe = null, string $generator = '' ): array {
		$media = array();
		$bg    = $scene['background'];
		foreach ( array(
			'background.image'  => $bg['image'] ?? null,
			'background.video'  => $bg['video'] ?? null,
			'background.poster' => $bg['poster'] ?? null,
		) as $role => $id ) {
			if ( ! $id ) {
				continue;
			}
			$kind = self::ROLES[ $role ];
			$info = null !== $describe ? $describe( (int) $id, $kind ) : null;
			$mime = is_array( $info ) && isset( $info['mime'] ) && in_array( $info['mime'], self::MIME[ $kind ], true ) ? $info['mime'] : self::MIME[ $kind ][0];
			$row  = array(
				'role'     => $role,
				'kind'     => $kind,
				'filename' => self::export_filename( is_array( $info ) && isset( $info['filename'] ) ? (string) $info['filename'] : $kind, $kind, $mime ),
				'mime'     => $mime,
			);
			foreach ( array( 'width', 'height' ) as $dim ) {
				if ( is_array( $info ) && isset( $info[ $dim ] ) && is_int( $info[ $dim ] ) && $info[ $dim ] >= 1 && $info[ $dim ] <= 20000 ) {
					$row[ $dim ] = $info[ $dim ];
				}
			}
			if ( is_array( $info ) && isset( $info['alt'] ) && is_string( $info['alt'] ) && '' !== $info['alt'] && ! preg_match( '/<\s*\/?\s*[a-zA-Z!?]/', $info['alt'] ) ) {
				$row['alt'] = mb_substr( preg_replace( '/[\x00-\x1F\x7F]/', ' ', $info['alt'] ) ?? '', 0, self::ALT_MAX, 'UTF-8' );
			}
			$media[] = $row;
		}
		// Pictures in layers: described the same way, one entry per picture, by the layer's position.
		foreach ( $scene['layers'] as $n => $layer ) {
			if ( 'image' !== $layer['type'] || empty( $layer['image'] ) ) {
				continue;
			}
			$info = null !== $describe ? $describe( (int) $layer['image'], 'image' ) : null;
			$mime = is_array( $info ) && isset( $info['mime'] ) && in_array( $info['mime'], self::MIME['image'], true ) ? $info['mime'] : self::MIME['image'][0];
			$row  = array(
				'role'     => 'layer.image.' . $n,
				'kind'     => 'image',
				'filename' => self::export_filename( is_array( $info ) && isset( $info['filename'] ) ? (string) $info['filename'] : 'image', 'image', $mime ),
				'mime'     => $mime,
			);
			foreach ( array( 'width', 'height' ) as $dim ) {
				if ( is_array( $info ) && isset( $info[ $dim ] ) && is_int( $info[ $dim ] ) && $info[ $dim ] >= 1 && $info[ $dim ] <= 20000 ) {
					$row[ $dim ] = $info[ $dim ];
				}
			}
			$media[] = $row;
		}

		// The scene in an envelope never holds attachment IDs: they mean nothing on another site.
		$out_scene = Scene::strip_media( Scene::to_input( $scene ) );

		$envelope = array(
			'format'           => self::FORMAT,
			'exchange_version' => self::EXCHANGE_VERSION,
		);
		if ( '' !== $generator ) {
			$envelope['generator'] = $generator;
		}
		$envelope['name'] = mb_substr( self::one_line( $name ), 0, self::NAME_MAX, 'UTF-8' );
		if ( '' !== $description ) {
			$envelope['description'] = mb_substr( self::one_line( $description ), 0, self::DESCRIPTION_MAX, 'UTF-8' );
		}
		$envelope['scene'] = $out_scene;
		$envelope['media'] = $media;
		return $envelope;
	}

	/**
	 * Encode an envelope as pretty JSON (the downloadable file).
	 *
	 * @param array<string,mixed> $envelope Envelope.
	 */
	public static function to_json( array $envelope ): string {
		$json = wp_json_encode( $envelope, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		return false === $json ? '' : $json . "\n";
	}

	/**
	 * Parse and fully validate an import.
	 *
	 * @param mixed $text JSON text.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,name:string,description:string,scene:?array<string,mixed>,needs:array<int,array<string,mixed>>,fonts:array<int,string>}
	 */
	public static function parse( $text ): array {
		$fail = static function ( array $errors ): array {
			return array(
				'ok'          => false,
				'errors'      => $errors,
				'name'        => '',
				'description' => '',
				'scene'       => null,
				'needs'       => array(),
				'fonts'       => array(),
			);
		};
		$e    = static function ( string $path, string $code, string $message ): array {
			return array(
				'path'    => $path,
				'code'    => $code,
				'message' => $message,
			);
		};

		if ( ! is_string( $text ) ) {
			return $fail( array( $e( '', 'type', __( 'Nothing to import: expected the text of a Scroll Craft scene file.', 'scroll-craft-wp' ) ) ) );
		}
		if ( strlen( $text ) > self::MAX_BYTES ) {
			/* translators: %d: size limit in kilobytes. */
			return $fail( array( $e( '', 'too_large', sprintf( __( 'This file is too large to be a Scroll Craft scene (the limit is %d KB).', 'scroll-craft-wp' ), (int) ( self::MAX_BYTES / 1000 ) ) ) ) );
		}
		if ( str_starts_with( $text, "\xEF\xBB\xBF" ) ) {
			$text = substr( $text, 3 );
		}
		if ( ! mb_check_encoding( $text, 'UTF-8' ) ) {
			return $fail( array( $e( '', 'format', __( 'This file is not valid UTF-8 text.', 'scroll-craft-wp' ) ) ) );
		}
		$data = json_decode( $text, true, self::MAX_DEPTH );
		if ( null === $data && JSON_ERROR_NONE !== json_last_error() ) {
			return $fail( array( $e( '', 'type', __( 'This is not a valid JSON file. Export a scene from Scroll Craft and import that file unchanged.', 'scroll-craft-wp' ) ) ) );
		}
		if ( ! is_array( $data ) || array() === $data || array_is_list( $data ) ) {
			return $fail( array( $e( '', 'type', __( 'This file does not look like a Scroll Craft scene.', 'scroll-craft-wp' ) ) ) );
		}

		$errors = array();
		foreach ( array_keys( $data ) as $k ) {
			if ( ! in_array( (string) $k, self::ENVELOPE_KEYS, true ) ) {
				$errors[] = $e( (string) $k, 'unknown_key', 'Unknown property "' . $k . '".' );
			}
		}
		if ( ( $data['format'] ?? null ) !== self::FORMAT ) {
			return $fail( array( $e( 'format', 'enum', __( 'This is not a Scroll Craft scene file (the "format" field is missing or different).', 'scroll-craft-wp' ) ) ) );
		}
		$ev = $data['exchange_version'] ?? null;
		if ( ! is_int( $ev ) || $ev < 1 ) {
			$errors[] = $e( 'exchange_version', 'required', __( 'The file does not say which exchange version it uses.', 'scroll-craft-wp' ) );
		} elseif ( $ev > self::EXCHANGE_VERSION ) {
			/* translators: %d: exchange version in the file. */
			return $fail( array( $e( 'exchange_version', 'enum', sprintf( __( 'This file was made by a newer Scroll Craft (exchange version %d). Update Scroll Craft on this site, then import it again.', 'scroll-craft-wp' ), $ev ) ) ) );
		}

		$name = '';
		if ( array_key_exists( 'name', $data ) ) {
			$name = self::plain_field( $data['name'], 0, self::NAME_MAX, 'name', $errors );
		}
		$description = '';
		if ( array_key_exists( 'description', $data ) ) {
			$description = self::plain_field( $data['description'], 0, self::DESCRIPTION_MAX, 'description', $errors );
		}
		if ( array_key_exists( 'generator', $data ) ) {
			self::plain_field( $data['generator'], 0, 60, 'generator', $errors );
		}

		$scene_in = $data['scene'] ?? null;
		if ( ! is_array( $scene_in ) || array() === $scene_in || array_is_list( $scene_in ) ) {
			$errors[] = $e( 'scene', 'required', __( 'The file has no scene in it.', 'scroll-craft-wp' ) );
			return $fail( $errors );
		}
		if ( isset( $scene_in['background'] ) && is_array( $scene_in['background'] ) ) {
			foreach ( array( 'image', 'video', 'poster' ) as $k ) {
				if ( array_key_exists( $k, $scene_in['background'] ) ) {
					$errors[] = $e( 'scene.background.' . $k, 'not_allowed', __( 'Scene files never contain attachment IDs, because they mean nothing on another site. List the media under "media" instead.', 'scroll-craft-wp' ) );
				}
			}
		}

		$needs = self::parse_media( $data['media'] ?? array(), $errors );

		$scene_check = Scene::validate( $scene_in );
		if ( ! $scene_check['ok'] ) {
			foreach ( $scene_check['errors'] as $se ) {
				$errors[] = $e( 'scene' . ( '' === $se['path'] ? '' : '.' . $se['path'] ), $se['code'], $se['message'] );
			}
		}
		if ( $errors ) {
			return $fail( $errors );
		}

		$scene = $scene_check['scene'];
		// A background that was a picture or video must stay a visible requirement even when the file lists no media.
		$want = isset( $scene['background']['want'] ) ? (string) $scene['background']['want'] : '';
		if ( '' !== $want ) {
			$role = 'background.' . $want;
			$have = false;
			foreach ( $needs as $n ) {
				if ( $n['role'] === $role ) {
					$have = true;
				}
			}
			if ( ! $have ) {
				$needs[] = array(
					'role'     => $role,
					'kind'     => $want,
					'filename' => 'video' === $want ? 'background.mp4' : 'background.jpg',
					'mime'     => self::MIME[ $want ][0],
				);
			}
		}
		// Fonts the scene names. Never downloaded: the importing site must already have them.
		$fonts = array();
		foreach ( array( 'heading', 'body' ) as $k ) {
			$f = $scene['design'][ $k ]['font'] ?? null;
			if ( is_string( $f ) && '' !== $f ) {
				$fonts[ $f ] = true;
			}
		}
		return array(
			'ok'          => true,
			'errors'      => array(),
			'name'        => $name,
			'description' => $description,
			'scene'       => $scene,
			'needs'       => $needs,
			'fonts'       => array_keys( $fonts ),
		);
	}

	/**
	 * Validate the media list.
	 *
	 * @param mixed                                                    $media  Decoded list.
	 * @param array<int,array{path:string,code:string,message:string}> $errors Collected errors (appended to).
	 * @return array<int,array<string,mixed>>
	 */
	private static function parse_media( $media, array &$errors ): array {
		$out = array();
		if ( ! is_array( $media ) || ( array() !== $media && ! array_is_list( $media ) ) ) {
			$errors[] = array(
				'path'    => 'media',
				'code'    => 'type',
				'message' => 'Must be a list.',
			);
			return $out;
		}
		if ( count( $media ) > count( self::ROLES ) + Scene::MAX_LAYERS ) {
			$errors[] = array(
				'path'    => 'media',
				'code'    => 'too_many',
				'message' => 'At most ' . ( count( self::ROLES ) + Scene::MAX_LAYERS ) . ' media entries.',
			);
			return $out;
		}
		$seen = array();
		foreach ( $media as $i => $m ) {
			$path = 'media[' . $i . ']';
			if ( ! is_array( $m ) || array() === $m || array_is_list( $m ) ) {
				$errors[] = array(
					'path'    => $path,
					'code'    => 'type',
					'message' => 'Each media entry must be an object.',
				);
				continue;
			}
			foreach ( array_keys( $m ) as $k ) {
				if ( ! in_array( (string) $k, self::MEDIA_KEYS, true ) ) {
					$errors[] = array(
						'path'    => $path . '.' . $k,
						'code'    => 'unknown_key',
						'message' => 'Unknown property "' . $k . '". Media entries describe files; they never contain links.',
					);
				}
			}
			$role = $m['role'] ?? null;
			if ( null === self::role_kind( $role ) ) {
				$errors[] = array(
					'path'    => $path . '.role',
					'code'    => 'enum',
					'message' => 'Must be one of: ' . implode( ', ', array_keys( self::ROLES ) ) . ', or layer.image.0 to layer.image.11.',
				);
				continue;
			}
			if ( isset( $seen[ $role ] ) ) {
				$errors[] = array(
					'path'    => $path . '.role',
					'code'    => 'format',
					'message' => 'Each role can be listed once.',
				);
				continue;
			}
			$seen[ $role ] = true;
			$kind          = (string) self::role_kind( $role );
			if ( ( $m['kind'] ?? null ) !== $kind ) {
				$errors[] = array(
					'path'    => $path . '.kind',
					'code'    => 'enum',
					'message' => 'Must be "' . $kind . '" for ' . $role . '.',
				);
			}
			$row = array(
				'role'     => $role,
				'kind'     => $kind,
				'filename' => '',
				'mime'     => '',
			);
			$fn  = $m['filename'] ?? null;
			if ( ! is_string( $fn ) || '' === $fn || mb_strlen( $fn, 'UTF-8' ) > self::FILENAME_MAX || preg_match( '#[\\\\/\x00-\x1F\x7F<>"\':*?|]#', $fn ) || '.' === $fn[0] ) {
				$errors[] = array(
					'path'    => $path . '.filename',
					'code'    => 'format',
					'message' => 'Must be a plain file name (no folders, no special characters).',
				);
			} elseif ( ! self::extension_ok( $fn, $kind ) ) {
				$errors[] = array(
					'path'    => $path . '.filename',
					'code'    => 'format',
					'message' => 'The file name must end in ' . implode( ', ', self::EXT[ $kind ] ) . ' and must not contain an executable extension.',
				);
			} else {
				$row['filename'] = $fn;
			}
			$mime = $m['mime'] ?? null;
			if ( ! is_string( $mime ) || ! in_array( $mime, self::MIME[ $kind ], true ) ) {
				$errors[] = array(
					'path'    => $path . '.mime',
					'code'    => 'enum',
					'message' => 'Must be one of: ' . implode( ', ', self::MIME[ $kind ] ) . '.',
				);
			} else {
				$row['mime'] = $mime;
			}
			foreach ( array( 'width', 'height' ) as $dim ) {
				if ( array_key_exists( $dim, $m ) ) {
					if ( ! is_int( $m[ $dim ] ) || $m[ $dim ] < 1 || $m[ $dim ] > 20000 ) {
						$errors[] = array(
							'path'    => $path . '.' . $dim,
							'code'    => 'range',
							'message' => 'Must be a whole number from 1 to 20000.',
						);
					} else {
						$row[ $dim ] = $m[ $dim ];
					}
				}
			}
			if ( array_key_exists( 'alt', $m ) ) {
				$row['alt'] = self::plain_field( $m['alt'], 0, self::ALT_MAX, $path . '.alt', $errors );
			}
			$out[] = $row;
		}
		return $out;
	}

	/**
	 * Put media into an imported scene.
	 *
	 * Without a mapping the scene keeps a plain colour background (a valid, safe
	 * state) and the needs list tells the person what to attach.
	 *
	 * @param array<string,mixed>            $scene Validated scene (colour background).
	 * @param array<int,array<string,mixed>> $needs Needs from parse().
	 * @param array<string,int>              $map   Role => attachment ID chosen by the importer.
	 * @param callable(int,string):bool      $check Whether this attachment exists, is the right kind and the user may use it.
	 * @return array{scene:array<string,mixed>,missing:array<int,array<string,mixed>>}
	 */
	public static function apply_media( array $scene, array $needs, array $map, callable $check ): array {
		$missing = array();
		$bg      = $scene['background'];
		$chosen  = array();
		foreach ( $needs as $need ) {
			$role = $need['role'];
			$id   = isset( $map[ $role ] ) ? (int) $map[ $role ] : 0;
			if ( $id > 0 && $check( $id, $need['kind'] ) ) {
				$chosen[ $role ] = $id;
			} else {
				$missing[] = $need;
			}
		}
		if ( isset( $chosen['background.video'] ) ) {
			$bg['type']  = 'video';
			$bg['video'] = $chosen['background.video'];
			if ( isset( $chosen['background.poster'] ) ) {
				$bg['poster'] = $chosen['background.poster'];
			}
		} elseif ( isset( $chosen['background.image'] ) ) {
			$bg['type']  = 'image';
			$bg['image'] = $chosen['background.image'];
		}
		if ( 'color' !== $bg['type'] ) {
			$bg['want'] = null;
		}
		$scene['background'] = $bg;
		// A picture chosen for a layer goes into that layer; the layer shows itself once it is complete (file and description).
		foreach ( $chosen as $role => $id ) {
			if ( 1 !== preg_match( '/^layer\.image\.(\d+)$/D', (string) $role, $mm ) ) {
				continue;
			}
			$n = (int) $mm[1];
			if ( ! isset( $scene['layers'][ $n ] ) || 'image' !== $scene['layers'][ $n ]['type'] ) {
				continue;
			}
			$scene['layers'][ $n ]['image'] = $id;
			if ( '' !== (string) $scene['layers'][ $n ]['alt'] || ! empty( $scene['layers'][ $n ]['decorative'] ) ) {
				$scene['layers'][ $n ]['hidden'] = false;
			}
		}
		return array(
			'scene'   => $scene,
			'missing' => $missing,
		);
	}

	/**
	 * A plain-text field: no control characters, no markup, bounded.
	 *
	 * @param mixed                                                    $v      Value.
	 * @param int                                                      $min    Minimum length.
	 * @param int                                                      $max    Maximum length.
	 * @param string                                                   $path   Path.
	 * @param array<int,array{path:string,code:string,message:string}> $errors Errors (appended to).
	 */
	private static function plain_field( $v, int $min, int $max, string $path, array &$errors ): string {
		$problem = null;
		if ( ! is_string( $v ) ) {
			$problem = array( 'type', 'Must be text.' );
		} elseif ( preg_match( '/[\x00-\x1F\x7F]/', $v ) ) {
			$problem = array( 'format', 'Contains control characters.' );
		} elseif ( preg_match( '/<\s*\/?\s*[a-zA-Z!?]/', $v ) ) {
			$problem = array( 'markup_not_allowed', 'Text is plain text: HTML tags are not allowed.' );
		} elseif ( mb_strlen( $v, 'UTF-8' ) < $min || mb_strlen( $v, 'UTF-8' ) > $max ) {
			$problem = array( 'length', 'Must be ' . $min . ' to ' . $max . ' characters.' );
		}
		if ( null !== $problem ) {
			$errors[] = array(
				'path'    => $path,
				'code'    => $problem[0],
				'message' => $problem[1],
			);
			return '';
		}
		return (string) $v;
	}

	/**
	 * Collapse whitespace and remove control characters.
	 *
	 * @param string $s Text.
	 */
	private static function one_line( string $s ): string {
		return trim( preg_replace( '/\s+/u', ' ', preg_replace( '/[\x00-\x1F\x7F]/', ' ', $s ) ?? '' ) ?? '' );
	}

	/**
	 * A name for an export that the importer will accept: plain characters, a known extension, nothing executable inside.
	 *
	 * @param string $name Original name.
	 * @param string $kind image|video.
	 * @param string $mime The entry's MIME type (decides the extension when the name has none we accept).
	 */
	private static function export_filename( string $name, string $kind, string $mime ): string {
		$name = self::safe_filename( $name );
		if ( self::extension_ok( $name, $kind ) ) {
			return $name;
		}
		$ext  = array(
			'image/jpeg' => 'jpg',
			'image/png'  => 'png',
			'image/gif'  => 'gif',
			'image/webp' => 'webp',
			'image/avif' => 'avif',
			'video/mp4'  => 'mp4',
			'video/webm' => 'webm',
		);
		$stem = preg_replace( '/[^\p{L}\p{N}_\- ]+/u', '-', pathinfo( $name, PATHINFO_FILENAME ) ) ?? '';
		$stem = trim( $stem, ' -' );
		return ( '' === $stem ? $kind : mb_substr( $stem, 0, 100, 'UTF-8' ) ) . '.' . ( $ext[ $mime ] ?? self::EXT[ $kind ][0] );
	}

	/**
	 * Is this file name's extension one we accept for the media kind, with no executable extension hidden in it?
	 *
	 * @param string $name File name.
	 * @param string $kind image|video.
	 */
	private static function extension_ok( string $name, string $kind ): bool {
		$parts = explode( '.', $name );
		if ( count( $parts ) < 2 ) {
			return false;
		}
		$last = strtolower( (string) array_pop( $parts ) );
		if ( ! in_array( $last, self::EXT[ $kind ], true ) ) {
			return false;
		}
		array_shift( $parts );
		foreach ( $parts as $segment ) {
			if ( 1 === preg_match( self::BAD_SEGMENT, trim( $segment ) ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * A file name that is safe to put in an export: base name only, plain characters.
	 *
	 * @param string $name Candidate (may be a path).
	 */
	public static function safe_filename( string $name ): string {
		$name = str_replace( '\\', '/', $name );
		$name = basename( $name );
		$name = preg_replace( '/[^\p{L}\p{N}._\- ]+/u', '', $name ) ?? '';
		$name = ltrim( trim( $name ), '.' );
		$name = mb_substr( $name, 0, self::FILENAME_MAX, 'UTF-8' );
		return '' === $name ? 'media' : $name;
	}
}
