<?php
/**
 * Scene library operations that need WordPress: saving scenes as posts, import,
 * export, media lookup and the HTML export assets.
 *
 * Every entry point re-checks capabilities itself. REST and admin handlers add
 * their own nonce checks (REST cookie authentication and check_admin_referer()).
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

defined( 'ABSPATH' ) || exit;

/**
 * Shared operations used by the REST API, the Library admin page and the editors.
 */
final class Library {

	private const IMAGE_TYPES = array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif' );
	private const VIDEO_TYPES = array( 'video/mp4', 'video/webm' );

	/**
	 * Result helper.
	 *
	 * @param string $code    Code.
	 * @param string $message Message.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>}
	 */
	public static function fail( string $code, string $message ): array {
		return array(
			'ok'     => false,
			'errors' => array(
				array(
					'path'    => '',
					'code'    => $code,
					'message' => $message,
				),
			),
		);
	}

	/**
	 * Serialised block markup for a scene (what a scene post stores).
	 *
	 * @param array<string,mixed> $input Scene in compact input form.
	 */
	public static function block_markup( array $input ): string {
		return serialize_block(
			array(
				'blockName'    => Block::NAME,
				'attrs'        => array( 'scene' => $input ),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
	}

	/**
	 * Create a scene post (a draft, so nothing goes live by accident).
	 *
	 * @param string              $title Title.
	 * @param array<string,mixed> $input Scene in compact input form (validated by the caller).
	 * @return int|false Post ID.
	 */
	public static function create_scene_post( string $title, array $input ) {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return false;
		}
		$id = wp_insert_post(
			wp_slash(
				array(
					'post_type'    => Scenes::POST_TYPE,
					'post_status'  => 'draft',
					'post_title'   => '' !== $title ? $title : __( 'Untitled scene', 'scroll-craft-wp' ),
					'post_content' => self::block_markup( $input ),
				)
			),
			true
		);
		// wp_insert_post() can return 0 when it fails; the stubs only know WP_Error.
		return ( is_wp_error( $id ) || ! $id ) ? false : (int) $id; // @phpstan-ignore booleanNot.alwaysFalse
	}

	/**
	 * Read and validate the scene stored in a scene post.
	 *
	 * @param int $post_id Post ID.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,scene:?array<string,mixed>,title:string}
	 */
	public static function scene_from_post( int $post_id ): array {
		$post = get_post( $post_id );
		if ( ! ( $post instanceof \WP_Post ) || Scenes::POST_TYPE !== $post->post_type || ! current_user_can( 'edit_post', $post_id ) ) {
			return self::fail( 'not_found', __( 'That scene does not exist or you cannot edit it.', 'scroll-craft-wp' ) ) + array(
				'scene' => null,
				'title' => '',
			);
		}
		$block = Scenes::find_block( parse_blocks( $post->post_content ) );
		if ( null === $block ) {
			return self::fail( 'no_block', __( 'That scene has no Scroll Craft section in it.', 'scroll-craft-wp' ) ) + array(
				'scene' => null,
				'title' => $post->post_title,
			);
		}
		$attrs = isset( $block['attrs']['scene'] ) && is_array( $block['attrs']['scene'] ) ? $block['attrs']['scene'] : Scene::default_scene();
		$r     = Scene::validate( $attrs );
		return array(
			'ok'     => $r['ok'],
			'errors' => $r['errors'],
			'scene'  => $r['scene'],
			'title'  => $post->post_title,
		);
	}

	/**
	 * Can this attachment be used as the given kind by the current person?
	 *
	 * @param int    $id   Attachment ID.
	 * @param string $kind image|video.
	 */
	public static function check_media( int $id, string $kind ): bool {
		if ( $id < 1 || 'attachment' !== get_post_type( $id ) || ! current_user_can( 'read_post', $id ) ) {
			return false;
		}
		return in_array( get_post_mime_type( $id ), 'video' === $kind ? self::VIDEO_TYPES : self::IMAGE_TYPES, true );
	}

	/**
	 * Descriptive facts about an attachment, for exports. File name only: never a path or URL.
	 *
	 * @param int    $id   Attachment ID.
	 * @param string $kind image|video.
	 * @return array<string,mixed>|null
	 */
	public static function describe_media( int $id, string $kind ): ?array {
		if ( ! self::check_media( $id, $kind ) ) {
			return null;
		}
		$file = get_attached_file( $id );
		$info = array(
			'filename' => is_string( $file ) ? basename( $file ) : 'media',
			'mime'     => (string) get_post_mime_type( $id ),
		);
		$meta = wp_get_attachment_metadata( $id );
		if ( is_array( $meta ) ) {
			// Attachments without usable size data (audio, odd files) lack these keys even though the stub says they exist.
			if ( isset( $meta['width'], $meta['height'] ) ) { // @phpstan-ignore isset.offset, isset.offset
				$info['width']  = (int) $meta['width'];
				$info['height'] = (int) $meta['height'];
			}
		}
		$alt = get_post_meta( $id, '_wp_attachment_image_alt', true );
		if ( 'image' === $kind && is_string( $alt ) && '' !== $alt ) {
			$info['alt'] = $alt;
		}
		return $info;
	}

	/**
	 * Export a validated scene as an envelope.
	 *
	 * @param array<string,mixed> $scene       Validated scene.
	 * @param string              $name        Name.
	 * @param string              $description Description.
	 * @return array<string,mixed>
	 */
	public static function export_envelope( array $scene, string $name, string $description = '' ): array {
		return Scene_Exchange::export(
			$scene,
			$name,
			$description,
			array( self::class, 'describe_media' ),
			'scroll-craft-wp ' . SCROLL_CRAFT_WP_VERSION
		);
	}

	/**
	 * Import an exchange file into a new draft scene. An existing scene is never touched, so a failed
	 * or unwanted import changes nothing.
	 *
	 * @param string            $json      File contents.
	 * @param array<string,int> $media_map Role => attachment ID chosen by the person.
	 * @param string            $title     Optional title override.
	 * @return array{ok:bool,errors:array<int,array{path:string,code:string,message:string}>,id?:int,missing?:array<int,array<string,mixed>>,fonts?:array<int,string>,name?:string}
	 */
	public static function import( string $json, array $media_map = array(), string $title = '' ): array {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return self::fail( 'forbidden', __( 'You are not allowed to import scenes.', 'scroll-craft-wp' ) );
		}
		$parsed = Scene_Exchange::parse( $json );
		if ( ! $parsed['ok'] || null === $parsed['scene'] ) {
			return array(
				'ok'     => false,
				'errors' => $parsed['errors'],
			);
		}
		$applied = Scene_Exchange::apply_media( $parsed['scene'], $parsed['needs'], $media_map, array( self::class, 'check_media' ) );
		$input   = Scene::to_input( $applied['scene'] );
		// Final gate: what is stored must validate exactly as it will at render time.
		$final = Scene::validate( $input );
		if ( ! $final['ok'] ) {
			return array(
				'ok'     => false,
				'errors' => $final['errors'],
			);
		}
		$name = '' !== $title ? $title : ( '' !== $parsed['name'] ? $parsed['name'] : __( 'Imported scene', 'scroll-craft-wp' ) );
		$id   = self::create_scene_post( mb_substr( wp_strip_all_tags( $name ), 0, Scene_Exchange::NAME_MAX, 'UTF-8' ), $input );
		if ( false === $id ) {
			return self::fail( 'save_failed', __( 'The scene could not be saved. Nothing was changed.', 'scroll-craft-wp' ) );
		}
		if ( $applied['missing'] ) {
			update_post_meta( $id, '_sc_needs', $applied['missing'] );
		}
		return array(
			'ok'      => true,
			'errors'  => array(),
			'id'      => $id,
			'missing' => $applied['missing'],
			'fonts'   => $parsed['fonts'],
			'name'    => $name,
		);
	}

	/**
	 * Build the standalone HTML page for a validated scene.
	 *
	 * @param array<string,mixed> $scene Validated scene.
	 * @param string              $name  Page title.
	 * @return array{html:string,media:array<int,array{id:int,role:string,filename:string}>,notes:array<int,string>}
	 */
	public static function html_export( array $scene, string $name ): array {
		$read = static function ( string $rel ): string {
			$path = SCROLL_CRAFT_WP_DIR . $rel;
			$data = is_readable( $path ) ? file_get_contents( $path ) : false; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- reading the plugin's own bundled file.
			return false === $data ? '' : $data;
		};
		return Html_Export::build(
			$scene,
			$name,
			array(
				'engine_js'   => $read( 'assets/engine/scrollcraft.js' ),
				'engine_css'  => $read( 'assets/engine/scrollcraft.scoped.css' ),
				'plugin_css'  => $read( 'assets/scroll-craft-wp.css' ),
				'frontend_js' => $read( 'assets/frontend.js' ),
			),
			array( self::class, 'describe_media' ),
			SCROLL_CRAFT_WP_VERSION
		);
	}

	/**
	 * A safe download file name.
	 *
	 * @param string $name Display name.
	 * @param string $ext  Extension without dot.
	 */
	public static function download_name( string $name, string $ext ): string {
		$base = sanitize_file_name( '' !== $name ? $name : 'scroll-craft-scene' );
		$base = preg_replace( '/\.[A-Za-z0-9]{1,5}$/', '', $base ) ?? '';
		return ( '' === $base ? 'scroll-craft-scene' : $base ) . '.' . $ext;
	}
}
