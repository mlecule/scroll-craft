<?php
/**
 * Scene validation (scene schema v3; v1 and v2 documents are accepted and normalised).
 *
 * This is the PHP implementation of packages/scene-schema/validate.mjs. The two
 * are held to one specification by running the same fixtures through both
 * (see tests/php/run.php and tests/scene-schema.test.mjs). Every scene that
 * reaches the renderer goes through Scene::validate(); nothing else may.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Validates and normalises scenes.
 */
final class Scene {

	public const VERSION = 3;

	/**
	 * Versions this validator reads. 1 is Scroll Craft 0.1.x and 0.2.0 content, 2 is 0.3.x.
	 */
	public const SUPPORTED_VERSIONS = array( 1, 2, 3 );

	public const LAYOUTS     = array( 'stage', 'hero', 'cta', 'split', 'gallery', 'horizontal', 'sequence', 'typographic', 'parallax', 'product', 'reveal' );
	public const EASES       = array( 'smooth', 'linear', 'in', 'out', 'in-out', 'expo', 'back' );
	public const FXS         = array( 'rise', 'fade', 'scale', 'zoom', 'slide-left', 'slide-right' );
	public const DIRECTIONS  = array( 'up', 'down', 'left', 'right', 'iris' );
	public const LAYER_TYPES = array( 'heading', 'text', 'button', 'image', 'stat' );

	public const ALT_MAX        = 200;
	public const CAPTION_MAX    = 160;
	public const STAT_LABEL_MAX = 80;
	public const SUFFIX_MAX     = 8;
	public const STAT_VALUE_MAX = 999999999;
	public const DEPTH_MAX      = 0.6;
	public const SCALE_MIN      = 0.5;
	public const SCALE_MAX      = 2.5;
	public const ROTATE_MAX     = 30;

	public const MAX_JSON_CHARS = 20000;
	public const MAX_LAYERS     = 12;
	public const TITLE_MAX      = 120;
	public const NAME_MAX       = 60;
	public const HEADING_MAX    = 160;
	public const TEXT_MAX       = 600;
	public const BUTTON_MAX     = 60;
	public const URL_MAX        = 2048;
	public const SPAN_MIN       = 1.5;
	public const SPAN_MAX       = 8;
	public const OVERLAY_MAX    = 0.85;

	private const ROOT_KEYS       = array( 'version', 'title', 'span', 'spans', 'align', 'background', 'palette', 'layers', 'layout', 'motionControl', 'inlineFormat' );
	private const SPANS_KEYS      = array( 'tablet', 'mobile' );
	private const V2_ROOT         = array( 'spans' );
	private const V2_LAYER        = array( 'name', 'hidden' );
	private const V3_ROOT         = array( 'layout', 'motionControl', 'inlineFormat' );
	private const V3_LAYER        = array( 'ease', 'fx', 'image', 'alt', 'decorative', 'direction', 'depth', 'scaleTo', 'rotateTo', 'value', 'suffix' );
	private const IMAGE_ONLY      = array( 'image', 'alt', 'decorative', 'direction', 'depth', 'scaleTo', 'rotateTo' );
	private const STAT_ONLY       = array( 'value', 'suffix' );
	private const BG_KEYS         = array( 'type', 'image', 'video', 'poster', 'overlay' );
	private const PALETTE_KEYS    = array( 'canvas', 'ink', 'accent' );
	private const LAYER_KEYS      = array( 'type', 'text', 'effect', 'from', 'to', 'level', 'url', 'name', 'hidden', 'ease', 'fx', 'image', 'alt', 'decorative', 'direction', 'depth', 'scaleTo', 'rotateTo', 'value', 'suffix' );
	private const UNSUPPORTED     = array( 'mode', 'worldflight', 'html', 'rawhtml', 'css', 'customcss', 'style', 'class', 'classname', 'js', 'script', 'onclick', 'attributes', 'attrs', 'id', 'src', 'href', 'iframe', 'embed' );
	private const DEFAULT_PALETTE = array(
		'canvas' => '#0b0c10',
		'ink'    => '#f4f2ef',
		'accent' => '#d8ff3e',
	);

	/**
	 * Errors collected during one validation run.
	 *
	 * @var array<int, array{path:string,code:string,message:string}>
	 */
	private array $errors = array();

	/**
	 * Whether the document being validated says version 1.
	 *
	 * @var bool
	 */
	private bool $v1 = false;

	/**
	 * Whether the document being validated says version 3.
	 *
	 * @var bool
	 */
	private bool $v3 = false;

	/**
	 * A starting scene that is valid, so a new block works immediately.
	 *
	 * @return array<string, mixed>
	 */
	public static function default_scene(): array {
		return array(
			'version' => self::VERSION,
			'span'    => 3,
			'align'   => 'left',
			'layers'  => array(
				array(
					'type'   => 'heading',
					'text'   => 'Your headline here',
					'effect' => 'rise',
				),
				array(
					'type' => 'text',
					'text' => 'Describe what you do. This text fades in as the visitor scrolls.',
				),
			),
		);
	}

	/**
	 * The compact, re-validatable form of a normalised scene: what is stored and exported.
	 * Defaults and nulls are dropped, so Scene::validate( Scene::to_input( $s ) ) accepts it
	 * and returns an identical scene.
	 *
	 * @param array<string,mixed> $scene Normalised scene (from validate()).
	 * @return array<string,mixed>
	 */
	public static function to_input( array $scene ): array {
		// The lowest version that can express the scene, so a rollback to an older
		// plugin still opens content that does not use newer features.
		$version = self::minimal_version( $scene );
		$out     = array(
			'version' => $version,
			'span'    => $scene['span'],
			'align'   => $scene['align'],
		);
		if ( '' !== $scene['title'] ) {
			$out = array(
				'version' => $version,
				'title'   => $scene['title'],
			) + array_slice( $out, 1, null, true );
		}
		if ( 3 === $version ) {
			if ( 'stage' !== ( $scene['layout'] ?? 'stage' ) ) {
				$out['layout'] = $scene['layout'];
			}
			if ( ! empty( $scene['motionControl'] ) ) {
				$out['motionControl'] = true;
			}
			if ( ! empty( $scene['inlineFormat'] ) ) {
				$out['inlineFormat'] = true;
			}
		}
		$spans = array_filter( (array) ( $scene['spans'] ?? array() ), static fn( $v ) => null !== $v );
		if ( $spans ) {
			$out['spans'] = $spans;
		}
		$bg = $scene['background'];
		$b  = array(
			'type'    => $bg['type'],
			'overlay' => $bg['overlay'],
		);
		foreach ( array( 'image', 'video', 'poster' ) as $k ) {
			if ( ! empty( $bg[ $k ] ) ) {
				$b[ $k ] = (int) $bg[ $k ];
			}
		}
		$out['background'] = $b;
		$out['palette']    = $scene['palette'];
		$layers            = array();
		foreach ( $scene['layers'] as $l ) {
			$row = array(
				'type'   => $l['type'],
				'text'   => $l['text'],
				'effect' => $l['effect'],
				'from'   => $l['from'],
			);
			foreach ( array( 'to', 'level', 'url' ) as $k ) {
				if ( null !== $l[ $k ] ) {
					$row[ $k ] = $l[ $k ];
				}
			}
			if ( 'image' === $l['type'] ) {
				// An image layer has no required text; the caption is optional.
				if ( '' === $l['text'] ) {
					unset( $row['text'] );
				}
				if ( null !== $l['image'] ) {
					$row['image'] = (int) $l['image'];
				}
				if ( ! empty( $l['decorative'] ) ) {
					$row['decorative'] = true;
				} elseif ( '' !== $l['alt'] ) {
					$row['alt'] = $l['alt'];
				}
				if ( 'up' !== $l['direction'] ) {
					$row['direction'] = $l['direction'];
				}
				if ( 0.0 !== (float) $l['depth'] ) {
					$row['depth'] = $l['depth'];
				}
				foreach ( array( 'scaleTo', 'rotateTo' ) as $k ) {
					if ( null !== $l[ $k ] ) {
						$row[ $k ] = $l[ $k ];
					}
				}
			}
			if ( 'stat' === $l['type'] ) {
				$row['value'] = (int) $l['value'];
				if ( '' !== $l['suffix'] ) {
					$row['suffix'] = $l['suffix'];
				}
			}
			if ( 'smooth' !== $l['ease'] ) {
				$row['ease'] = $l['ease'];
			}
			if ( 'rise' !== $l['fx'] ) {
				$row['fx'] = $l['fx'];
			}
			if ( '' !== ( $l['name'] ?? '' ) ) {
				$row['name'] = $l['name'];
			}
			if ( ! empty( $l['hidden'] ) ) {
				$row['hidden'] = true;
			}
			$layers[] = $row;
		}
		$out['layers'] = $layers;
		return $out;
	}

	/**
	 * Remove every attachment ID from a compact scene (Scene::to_input() form): the background
	 * becomes a plain colour and each picture layer becomes a hidden placeholder that waits for the
	 * person's own picture. Exports and presets use this: an ID means nothing on another site.
	 *
	 * @param array<string,mixed> $input Compact scene.
	 * @return array<string,mixed>
	 */
	public static function strip_media( array $input ): array {
		$overlay             = isset( $input['background']['overlay'] ) ? $input['background']['overlay'] : 0.35;
		$input['background'] = array(
			'type'    => 'color',
			'overlay' => $overlay,
		);
		foreach ( $input['layers'] as $i => $row ) {
			if ( 'image' === ( $row['type'] ?? '' ) ) {
				unset( $input['layers'][ $i ]['image'] );
				$input['layers'][ $i ]['hidden'] = true;
			}
		}
		return $input;
	}

	/**
	 * The lowest scene version that can express a normalised scene (2 or 3).
	 *
	 * @param array<string,mixed> $scene Normalised scene.
	 */
	public static function minimal_version( array $scene ): int {
		if ( 'stage' !== ( $scene['layout'] ?? 'stage' ) || ! empty( $scene['motionControl'] ) || ! empty( $scene['inlineFormat'] ) ) {
			return 3;
		}
		foreach ( $scene['layers'] as $l ) {
			if ( in_array( $l['type'], array( 'image', 'stat' ), true ) || 'smooth' !== ( $l['ease'] ?? 'smooth' ) || 'rise' !== ( $l['fx'] ?? 'rise' ) ) {
				return 3;
			}
		}
		return 2;
	}

	/**
	 * Validate a decoded scene.
	 *
	 * @param mixed $input Decoded JSON (associative arrays).
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,scene:?array<string,mixed>}
	 */
	public static function validate( $input ): array {
		$v = new self();
		return $v->run( $input );
	}

	/**
	 * Validate a JSON string.
	 *
	 * @param mixed $text JSON text.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,scene:?array<string,mixed>}
	 */
	public static function validate_json( $text ): array {
		$fail = static function ( string $code, string $message ): array {
			return array(
				'ok'     => false,
				'errors' => array(
					array(
						'path'    => '',
						'code'    => $code,
						'message' => $message,
					),
				),
				'scene'  => null,
			);
		};
		if ( ! is_string( $text ) ) {
			return $fail( 'type', 'Expected JSON text.' );
		}
		if ( strlen( $text ) > self::MAX_JSON_CHARS * 2 ) {
			return $fail( 'too_large', 'Too large.' );
		}
		$decoded = json_decode( $text, true, 16 );
		if ( null === $decoded && JSON_ERROR_NONE !== json_last_error() ) {
			return $fail( 'type', 'Not valid JSON.' );
		}
		return self::validate( $decoded );
	}

	/**
	 * Add an error.
	 *
	 * @param string $path    Dotted path.
	 * @param string $code    Machine-readable code.
	 * @param string $message Human message (English; escaped by callers).
	 */
	private function err( string $path, string $code, string $message ): void {
		$this->errors[] = array(
			'path'    => $path,
			'code'    => $code,
			'message' => $message,
		);
	}

	/**
	 * Run validation.
	 *
	 * @param mixed $input Decoded JSON.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,scene:?array<string,mixed>}
	 */
	private function run( $input ): array {
		$this->errors = array();

		if ( ! self::is_obj( $input, true ) ) {
			$this->err( '', 'type', 'A scene must be an object.' );
			return $this->result( null );
		}
		$encoded = wp_json_encode( $input, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		if ( false === $encoded ) {
			$this->err( '', 'type', 'Scene is not serialisable.' );
			return $this->result( null );
		}
		if ( mb_strlen( $encoded, 'UTF-8' ) > self::MAX_JSON_CHARS ) {
			$this->err( '', 'too_large', 'Scene is larger than ' . self::MAX_JSON_CHARS . ' characters.' );
			return $this->result( null );
		}

		$this->check_keys( $input, self::ROOT_KEYS, '' );

		if ( ! array_key_exists( 'version', $input ) ) {
			$this->err( 'version', 'required', 'version is required.' );
		} elseif ( ! self::supported_version( $input['version'] ) ) {
			$this->err( 'version', 'enum', 'Unsupported scene version (this validator understands ' . implode( ' and ', self::SUPPORTED_VERSIONS ) . ').' );
		}
		$this->v1 = array_key_exists( 'version', $input ) && self::supported_version( $input['version'] ) && 1 === (int) $input['version'];
		$this->v3 = array_key_exists( 'version', $input ) && self::supported_version( $input['version'] ) && 3 === (int) $input['version'];
		if ( $this->v1 ) {
			foreach ( self::V2_ROOT as $k ) {
				if ( array_key_exists( $k, $input ) ) {
					$this->err( $k, 'not_allowed', '"' . $k . '" needs scene version 2.' );
				}
			}
		}
		if ( ! $this->v3 ) {
			foreach ( self::V3_ROOT as $k ) {
				if ( array_key_exists( $k, $input ) ) {
					$this->err( $k, 'not_allowed', '"' . $k . '" needs scene version 3.' );
				}
			}
		}

		$scene = array(
			'version'       => self::VERSION,
			'title'         => '',
			'span'          => 3,
			'spans'         => array(
				'tablet' => null,
				'mobile' => null,
			),
			'align'         => 'left',
			'layout'        => 'stage',
			'motionControl' => false,
			'inlineFormat'  => false,
			'background'    => null,
			'palette'       => self::DEFAULT_PALETTE,
			'layers'        => array(),
		);
		if ( $this->v3 ) {
			$scene['layout'] = $this->enum_of( $input, 'layout', self::LAYOUTS, 'layout', 'stage' );
			if ( array_key_exists( 'motionControl', $input ) ) {
				if ( ! is_bool( $input['motionControl'] ) ) {
					$this->err( 'motionControl', 'type', 'Must be true or false.' );
				} else {
					$scene['motionControl'] = $input['motionControl'];
				}
			}
			if ( array_key_exists( 'inlineFormat', $input ) ) {
				if ( ! is_bool( $input['inlineFormat'] ) ) {
					$this->err( 'inlineFormat', 'type', 'Must be true or false.' );
				} else {
					$scene['inlineFormat'] = $input['inlineFormat'];
				}
			}
		}

		if ( array_key_exists( 'title', $input ) ) {
			$scene['title'] = $this->plain( $input['title'], 0, self::TITLE_MAX, 'title' );
		}
		$scene['span'] = $this->num( $input, 'span', self::SPAN_MIN, self::SPAN_MAX, 'span', 3 );
		if ( array_key_exists( 'spans', $input ) && ! $this->v1 ) {
			if ( ! self::is_obj( $input['spans'] ) ) {
				$this->err( 'spans', 'type', 'Must be an object.' );
			} else {
				$this->check_keys( $input['spans'], self::SPANS_KEYS, 'spans' );
				foreach ( self::SPANS_KEYS as $k ) {
					$scene['spans'][ $k ] = $this->num( $input['spans'], $k, self::SPAN_MIN, self::SPAN_MAX, 'spans.' . $k, null );
				}
			}
		}
		$scene['align'] = $this->enum_of( $input, 'align', array( 'left', 'center', 'right' ), 'align', 'left' );

		$scene['background'] = $this->background( $input );
		$scene['palette']    = $this->palette( $input );
		$scene['layers']     = $this->layers( $input );

		return $this->result( $scene );
	}

	/**
	 * Build the result array.
	 *
	 * @param ?array<string,mixed> $scene Normalised scene.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,scene:?array<string,mixed>}
	 */
	private function result( ?array $scene ): array {
		if ( $this->errors ) {
			return array(
				'ok'     => false,
				'errors' => $this->errors,
				'scene'  => null,
			);
		}
		return array(
			'ok'     => true,
			'errors' => array(),
			'scene'  => $scene,
		);
	}

	/**
	 * Background object.
	 *
	 * @param array<string,mixed> $input Scene.
	 * @return array<string,mixed>
	 */
	private function background( array $input ): array {
		$bg = array(
			'type'    => 'color',
			'image'   => null,
			'video'   => null,
			'poster'  => null,
			'overlay' => 0.35,
		);
		if ( ! array_key_exists( 'background', $input ) ) {
			return $bg;
		}
		$b = $input['background'];
		if ( ! self::is_obj( $b ) ) {
			$this->err( 'background', 'type', 'Must be an object.' );
			return $bg;
		}
		$this->check_keys( $b, self::BG_KEYS, 'background' );
		$bg['type']    = $this->enum_of( $b, 'type', array( 'color', 'image', 'video' ), 'background.type', 'color' );
		$bg['image']   = $this->attachment( $b, 'image', 'background.image' );
		$bg['video']   = $this->attachment( $b, 'video', 'background.video' );
		$bg['poster']  = $this->attachment( $b, 'poster', 'background.poster' );
		$bg['overlay'] = $this->num( $b, 'overlay', 0, self::OVERLAY_MAX, 'background.overlay', 0.35 );

		if ( 'image' === $bg['type'] && ! array_key_exists( 'image', $b ) ) {
			$this->err( 'background.image', 'required', 'An image is required when the background type is image.' );
		}
		if ( 'video' === $bg['type'] && ! array_key_exists( 'video', $b ) ) {
			$this->err( 'background.video', 'required', 'A video is required when the background type is video.' );
		}
		if ( 'image' !== $bg['type'] && array_key_exists( 'image', $b ) ) {
			$this->err( 'background.image', 'not_allowed', 'Only allowed when the background type is image.' );
		}
		if ( 'video' !== $bg['type'] && array_key_exists( 'video', $b ) ) {
			$this->err( 'background.video', 'not_allowed', 'Only allowed when the background type is video.' );
		}
		if ( 'video' !== $bg['type'] && array_key_exists( 'poster', $b ) ) {
			$this->err( 'background.poster', 'not_allowed', 'Only allowed when the background type is video.' );
		}
		return $bg;
	}

	/**
	 * Palette object.
	 *
	 * @param array<string,mixed> $input Scene.
	 * @return array<string,string>
	 */
	private function palette( array $input ): array {
		$palette = self::DEFAULT_PALETTE;
		if ( ! array_key_exists( 'palette', $input ) ) {
			return $palette;
		}
		if ( ! self::is_obj( $input['palette'] ) ) {
			$this->err( 'palette', 'type', 'Must be an object.' );
			return $palette;
		}
		$this->check_keys( $input['palette'], self::PALETTE_KEYS, 'palette' );
		foreach ( self::PALETTE_KEYS as $k ) {
			$palette[ $k ] = $this->color( $input['palette'], $k, 'palette.' . $k, self::DEFAULT_PALETTE[ $k ] );
		}
		return $palette;
	}

	/**
	 * Layers list.
	 *
	 * @param array<string,mixed> $input Scene.
	 * @return array<int,array<string,mixed>>
	 */
	private function layers( array $input ): array {
		$out = array();
		if ( ! array_key_exists( 'layers', $input ) ) {
			$this->err( 'layers', 'required', 'At least one layer is required.' );
			return $out;
		}
		$layers = $input['layers'];
		if ( ! is_array( $layers ) || ( array() !== $layers && ! array_is_list( $layers ) ) ) {
			$this->err( 'layers', 'type', 'Must be a list.' );
			return $out;
		}
		if ( count( $layers ) < 1 ) {
			$this->err( 'layers', 'required', 'At least one layer is required.' );
			return $out;
		}
		if ( count( $layers ) > self::MAX_LAYERS ) {
			$this->err( 'layers', 'too_many', 'At most ' . self::MAX_LAYERS . ' layers.' );
			return $out;
		}
		foreach ( $layers as $i => $l ) {
			$path = 'layers[' . $i . ']';
			if ( ! self::is_obj( $l ) ) {
				$this->err( $path, 'type', 'Each layer must be an object.' );
				continue;
			}
			$this->check_keys( $l, self::LAYER_KEYS, $path );

			if ( ! array_key_exists( 'type', $l ) ) {
				$this->err( $path . '.type', 'required', 'type is required.' );
				$type = 'text';
			} else {
				$type = $this->enum_of( $l, 'type', $this->v3 ? self::LAYER_TYPES : array( 'heading', 'text', 'button' ), $path . '.type', 'text' );
			}
			$max   = self::max_for_type( $type );
			$layer = array(
				'type'       => $type,
				'text'       => '',
				'effect'     => 'rise',
				'from'       => 0,
				'to'         => null,
				'level'      => null,
				'url'        => null,
				'name'       => '',
				'hidden'     => false,
				'ease'       => 'smooth',
				'fx'         => 'rise',
				'image'      => null,
				'alt'        => '',
				'decorative' => false,
				'direction'  => 'up',
				'depth'      => 0,
				'scaleTo'    => null,
				'rotateTo'   => null,
				'value'      => null,
				'suffix'     => '',
			);
			if ( $this->v1 ) {
				foreach ( self::V2_LAYER as $k ) {
					if ( array_key_exists( $k, $l ) ) {
						$this->err( $path . '.' . $k, 'not_allowed', '"' . $k . '" needs scene version 2.' );
					}
				}
			} else {
				if ( array_key_exists( 'name', $l ) ) {
					$layer['name'] = $this->plain( $l['name'], 0, self::NAME_MAX, $path . '.name' );
				}
				if ( array_key_exists( 'hidden', $l ) ) {
					if ( ! is_bool( $l['hidden'] ) ) {
						$this->err( $path . '.hidden', 'type', 'Must be true or false.' );
					} else {
						$layer['hidden'] = $l['hidden'];
					}
				}
			}
			if ( ! $this->v3 ) {
				foreach ( self::V3_LAYER as $k ) {
					if ( array_key_exists( $k, $l ) ) {
						$this->err( $path . '.' . $k, 'not_allowed', '"' . $k . '" needs scene version 3.' );
					}
				}
			} else {
				$this->v3_layer( $l, $type, $path, $layer );
			}
			if ( ! array_key_exists( 'text', $l ) ) {
				if ( 'image' !== $type ) {
					$this->err( $path . '.text', 'required', 'text is required.' );
				}
			} else {
				$layer['text'] = $this->plain( $l['text'], 'image' === $type ? 0 : 1, $max, $path . '.text', 'text' === $type );
			}
			$layer['effect'] = $this->enum_of( $l, 'effect', array( 'rise', 'kinetic', 'reveal' ), $path . '.effect', 'rise' );
			if ( array_key_exists( 'effect', $l ) && 'kinetic' === $l['effect'] && 'heading' !== $type ) {
				$this->err( $path . '.effect', 'not_allowed', 'Kinetic text is only available for headings.' );
			}
			if ( array_key_exists( 'effect', $l ) && 'reveal' === $l['effect'] && ( 'button' === $type || 'stat' === $type ) ) {
				$this->err( $path . '.effect', 'not_allowed', 'Reveal is not available for buttons or stats.' );
			}
			if ( $this->v3 && 'image' === $type && array_key_exists( 'direction', $l ) && ( ! array_key_exists( 'effect', $l ) || 'reveal' !== $l['effect'] ) ) {
				$this->err( $path . '.direction', 'not_allowed', 'Only used with the reveal effect.' );
			}
			$auto_from     = min( round( 0.05 + $i * 0.15, 4 ), 0.9 );
			$layer['from'] = $this->num( $l, 'from', 0, 0.95, $path . '.from', $auto_from );
			if ( array_key_exists( 'to', $l ) ) {
				$to = $this->num( $l, 'to', 0.02, 1, $path . '.to', null );
				if ( null !== $to && $to <= $layer['from'] ) {
					$this->err( $path . '.to', 'range', 'to must be greater than from.' );
					$to = null;
				}
				$layer['to'] = $to;
			}
			if ( 'heading' === $type ) {
				if ( ! array_key_exists( 'level', $l ) ) {
					$layer['level'] = 2;
				} elseif ( ! self::is_whole( $l['level'] ) ) {
					$this->err( $path . '.level', 'type', 'Must be 2, 3 or 4.' );
				} elseif ( $l['level'] < 2 || $l['level'] > 4 ) {
					$this->err( $path . '.level', 'enum', 'Must be 2, 3 or 4.' );
				} else {
					$layer['level'] = (int) $l['level'];
				}
			} elseif ( array_key_exists( 'level', $l ) ) {
				$this->err( $path . '.level', 'not_allowed', 'Only headings have a level.' );
			}
			if ( 'button' === $type ) {
				if ( ! array_key_exists( 'url', $l ) ) {
					$this->err( $path . '.url', 'required', 'A button needs a link.' );
				} else {
					$layer['url'] = $this->link( $l['url'], $path . '.url' );
				}
			} elseif ( array_key_exists( 'url', $l ) ) {
				$this->err( $path . '.url', 'not_allowed', 'Only buttons have a link.' );
			}
			$out[] = $layer;
		}
		return $out;
	}

	/**
	 * Longest text a layer of this type may carry.
	 *
	 * @param string $type Layer type.
	 */
	private static function max_for_type( string $type ): int {
		switch ( $type ) {
			case 'heading':
				return self::HEADING_MAX;
			case 'button':
				return self::BUTTON_MAX;
			case 'image':
				return self::CAPTION_MAX;
			case 'stat':
				return self::STAT_LABEL_MAX;
			default:
				return self::TEXT_MAX;
		}
	}

	/**
	 * The version 3 layer keys: easing, effect, and the image and stat layer types.
	 *
	 * @param array<string,mixed> $l     Raw layer.
	 * @param string              $type  Layer type.
	 * @param string              $path  Path.
	 * @param array<string,mixed> $layer Normalised layer (modified).
	 */
	private function v3_layer( array $l, string $type, string $path, array &$layer ): void {
		$layer['ease'] = $this->enum_of( $l, 'ease', self::EASES, $path . '.ease', 'smooth' );
		$layer['fx']   = $this->enum_of( $l, 'fx', self::FXS, $path . '.fx', 'rise' );
		if ( 'image' === $type ) {
			// A hidden image layer may wait for its picture (presets and imports leave such placeholders).
			$waiting = ! array_key_exists( 'image', $l ) && isset( $l['hidden'] ) && true === $l['hidden'];
			if ( ! array_key_exists( 'image', $l ) ) {
				if ( ! $waiting ) {
					$this->err( $path . '.image', 'required', 'An image layer needs a Media Library image.' );
				}
			} else {
				$layer['image'] = $this->attachment( $l, 'image', $path . '.image' );
			}
			if ( array_key_exists( 'decorative', $l ) ) {
				if ( ! is_bool( $l['decorative'] ) ) {
					$this->err( $path . '.decorative', 'type', 'Must be true or false.' );
				} else {
					$layer['decorative'] = $l['decorative'];
				}
			}
			if ( $layer['decorative'] ) {
				if ( array_key_exists( 'alt', $l ) && '' !== $l['alt'] ) {
					$this->err( $path . '.alt', 'not_allowed', 'A decorative image has no alternative text.' );
				}
			} elseif ( ! array_key_exists( 'alt', $l ) ) {
				if ( ! $waiting ) {
					$this->err( $path . '.alt', 'required', 'Describe the image (alternative text), or mark it decorative.' );
				}
			} else {
				$layer['alt'] = $this->plain( $l['alt'], 1, self::ALT_MAX, $path . '.alt' );
			}
			$layer['direction'] = $this->enum_of( $l, 'direction', self::DIRECTIONS, $path . '.direction', 'up' );
			$layer['depth']     = $this->num( $l, 'depth', -self::DEPTH_MAX, self::DEPTH_MAX, $path . '.depth', 0 );
			$layer['scaleTo']   = $this->num( $l, 'scaleTo', self::SCALE_MIN, self::SCALE_MAX, $path . '.scaleTo', null );
			$layer['rotateTo']  = $this->num( $l, 'rotateTo', -self::ROTATE_MAX, self::ROTATE_MAX, $path . '.rotateTo', null );
		} else {
			foreach ( self::IMAGE_ONLY as $k ) {
				if ( array_key_exists( $k, $l ) ) {
					$this->err( $path . '.' . $k, 'not_allowed', 'Only image layers have this.' );
				}
			}
		}
		if ( 'stat' === $type ) {
			if ( ! array_key_exists( 'value', $l ) ) {
				$this->err( $path . '.value', 'required', 'A stat needs a number.' );
			} elseif ( ! self::is_whole( $l['value'] ) ) {
				$this->err( $path . '.value', 'type', 'Must be a whole number.' );
			} elseif ( $l['value'] < 0 || $l['value'] > self::STAT_VALUE_MAX ) {
				$this->err( $path . '.value', 'range', 'Must be between 0 and ' . self::STAT_VALUE_MAX . '.' );
			} else {
				$layer['value'] = (int) $l['value'];
			}
			if ( array_key_exists( 'suffix', $l ) ) {
				$layer['suffix'] = $this->plain( $l['suffix'], 0, self::SUFFIX_MAX, $path . '.suffix' );
			}
		} else {
			foreach ( self::STAT_ONLY as $k ) {
				if ( array_key_exists( $k, $l ) ) {
					$this->err( $path . '.' . $k, 'not_allowed', 'Only stat layers have this.' );
				}
			}
		}
	}

	// ------------------------------------------------------------------ helpers.

	/**
	 * Is this a version number this validator reads (1 or 2, whole)?
	 *
	 * @param mixed $v Value.
	 */
	private static function supported_version( $v ): bool {
		return self::is_whole( $v ) && in_array( (int) $v, self::SUPPORTED_VERSIONS, true );
	}

	/**
	 * Is this an "object" (associative array)? Nested empty arrays count as empty
	 * objects, because JSON {} and [] are indistinguishable once decoded to
	 * arrays. The root is stricter: an empty array is not a scene.
	 *
	 * @param mixed $v    Value.
	 * @param bool  $root Whether this is the scene root.
	 */
	private static function is_obj( $v, bool $root = false ): bool {
		if ( ! is_array( $v ) ) {
			return false;
		}
		if ( array() === $v ) {
			return ! $root;
		}
		return ! array_is_list( $v );
	}

	/**
	 * Is this a whole number (JSON has one number type, PHP has two)?
	 *
	 * @param mixed $v Value.
	 */
	private static function is_whole( $v ): bool {
		return is_int( $v ) || ( is_float( $v ) && is_finite( $v ) && floor( $v ) === $v );
	}

	/**
	 * Report keys that are not allowed.
	 *
	 * @param array<mixed>      $obj     Object.
	 * @param array<int,string> $allowed Allowed keys.
	 * @param string            $path    Path prefix.
	 */
	private function check_keys( array $obj, array $allowed, string $path ): void {
		foreach ( array_keys( $obj ) as $k ) {
			$k = (string) $k;
			if ( in_array( $k, $allowed, true ) ) {
				continue;
			}
			$p = '' === $path ? $k : $path . '.' . $k;
			if ( in_array( strtolower( $k ), self::UNSUPPORTED, true ) ) {
				$this->err( $p, 'unsupported_feature', '"' . $k . '" is not supported in scenes (no raw HTML, CSS, scripts or modes).' );
			} else {
				$this->err( $p, 'unknown_key', 'Unknown property "' . $k . '".' );
			}
		}
	}

	/**
	 * Enum value from an object.
	 *
	 * @param array<mixed>      $obj  Object.
	 * @param string            $key  Key.
	 * @param array<int,string> $allowed Allowed values.
	 * @param string            $path Path.
	 * @param string            $def  Default.
	 */
	private function enum_of( array $obj, string $key, array $allowed, string $path, string $def ): string {
		if ( ! array_key_exists( $key, $obj ) ) {
			return $def;
		}
		$v = $obj[ $key ];
		if ( ! is_string( $v ) ) {
			$this->err( $path, 'type', 'Must be a string.' );
			return $def;
		}
		if ( ! in_array( $v, $allowed, true ) ) {
			$this->err( $path, 'enum', 'Must be one of: ' . implode( ', ', $allowed ) . '.' );
			return $def;
		}
		return $v;
	}

	/**
	 * Bounded number from an object.
	 *
	 * @param array<mixed>   $obj  Object.
	 * @param string         $key  Key.
	 * @param float|int      $min  Minimum.
	 * @param float|int      $max  Maximum.
	 * @param string         $path Path.
	 * @param float|int|null $def Default.
	 * @return float|int|null
	 */
	private function num( array $obj, string $key, $min, $max, string $path, $def ) {
		if ( ! array_key_exists( $key, $obj ) ) {
			return $def;
		}
		$v = $obj[ $key ];
		if ( ! ( is_int( $v ) || is_float( $v ) ) || ( is_float( $v ) && ! is_finite( $v ) ) ) {
			$this->err( $path, 'type', 'Must be a finite number.' );
			return $def;
		}
		if ( $v < $min || $v > $max ) {
			$this->err( $path, 'range', 'Must be between ' . $min . ' and ' . $max . '.' );
			return $def;
		}
		return round( (float) $v, 4 );
	}

	/**
	 * Attachment ID from an object.
	 *
	 * @param array<mixed> $obj  Object.
	 * @param string       $key  Key.
	 * @param string       $path Path.
	 */
	private function attachment( array $obj, string $key, string $path ): ?int {
		if ( ! array_key_exists( $key, $obj ) ) {
			return null;
		}
		$v = $obj[ $key ];
		if ( ! self::is_whole( $v ) ) {
			$this->err( $path, 'type', 'Must be a Media Library attachment ID (a whole number).' );
			return null;
		}
		if ( $v < 1 || $v > 2147483647 ) {
			$this->err( $path, 'range', 'Must be a positive attachment ID.' );
			return null;
		}
		return (int) $v;
	}

	/**
	 * Plain text value.
	 *
	 * @param mixed  $v         Value.
	 * @param int    $min       Minimum length (code points).
	 * @param int    $max       Maximum length.
	 * @param string $path      Path.
	 * @param bool   $multiline Whether newlines are allowed.
	 */
	private function plain( $v, int $min, int $max, string $path, bool $multiline = false ): string {
		if ( ! is_string( $v ) ) {
			$this->err( $path, 'type', 'Must be text.' );
			return '';
		}
		$bad = $multiline ? '/[\x00-\x09\x0B-\x1F\x7F]/' : '/[\x00-\x1F\x7F]/';
		if ( preg_match( $bad, $v ) ) {
			$this->err( $path, 'format', 'Contains control characters.' );
			return '';
		}
		if ( ! mb_check_encoding( $v, 'UTF-8' ) ) {
			$this->err( $path, 'format', 'Contains invalid text encoding.' );
			return '';
		}
		if ( preg_match( '/<\s*\/?\s*[a-zA-Z!?]/', $v ) ) {
			$this->err( $path, 'markup_not_allowed', 'Text is plain text: HTML tags are not allowed.' );
			return '';
		}
		$len = mb_strlen( $v, 'UTF-8' );
		if ( $len < $min || $len > $max ) {
			$this->err( $path, 'length', 'Must be ' . $min . ' to ' . $max . ' characters.' );
			return '';
		}
		return $v;
	}

	/**
	 * Colour value.
	 *
	 * @param array<mixed> $obj  Object.
	 * @param string       $key  Key.
	 * @param string       $path Path.
	 * @param string       $def  Default.
	 */
	private function color( array $obj, string $key, string $path, string $def ): string {
		if ( ! array_key_exists( $key, $obj ) ) {
			return $def;
		}
		$v = $obj[ $key ];
		if ( ! is_string( $v ) ) {
			$this->err( $path, 'type', 'Must be a colour string like #1a2b3c.' );
			return $def;
		}
		if ( ! preg_match( '/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/D', $v ) ) {
			$this->err( $path, 'format', 'Must be #rgb or #rrggbb.' );
			return $def;
		}
		$c = strtolower( $v );
		if ( 4 === strlen( $c ) ) {
			$c = '#' . $c[1] . $c[1] . $c[2] . $c[2] . $c[3] . $c[3];
		}
		return $c;
	}

	/**
	 * Button link.
	 *
	 * @param mixed  $v    Value.
	 * @param string $path Path.
	 */
	private function link( $v, string $path ): string {
		if ( ! is_string( $v ) ) {
			$this->err( $path, 'type', 'Must be a link.' );
			return '';
		}
		if ( strlen( $v ) > self::URL_MAX ) {
			$this->err( $path, 'length', 'Link is longer than ' . self::URL_MAX . ' characters.' );
			return '';
		}
		$no_bad = ! preg_match( '/["\'<>\\\\`]/', $v );
		$ok     = ( preg_match( '#^https?://[A-Za-z0-9.\-]+(?::\d{1,5})?(?:[/?\#][\x21-\x7E]*)?$#D', $v ) && $no_bad )
			|| ( preg_match( '#^/(?!/)[\x21-\x7E]*$#D', $v ) && $no_bad )
			|| preg_match( '/^#[A-Za-z0-9_\-]{1,100}$/D', $v )
			|| preg_match( '/^mailto:[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/D', $v )
			|| preg_match( '/^tel:\+?[0-9\-]{3,25}$/D', $v );
		if ( ! $ok ) {
			$this->err( $path, 'format', 'Link must start with http://, https://, /, #, mailto: or tel:, and use only plain URL characters.' );
			return '';
		}
		return $v;
	}
}
