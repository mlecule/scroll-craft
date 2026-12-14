<?php
/**
 * Scene store backed by the core Scroll Craft plugin's public API.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

use ScrollCraftWP\Library;
use ScrollCraftWP\Presets;
use ScrollCraftWP\Scene;
use ScrollCraftWP\Scenes;

defined( 'ABSPATH' ) || exit;

/**
 * Only used after Core_Check::status() said the core is present. Uses WordPress's own posts API; nothing is written directly
 * to the database. Not exercised by the dependency-free unit tests (see tests/wp/seed/test-ai-addon.php).
 */
final class Core_Store implements Scene_Store {

	/**
	 * A page of scenes.
	 *
	 * @param int $page     Page.
	 * @param int $per_page Page size.
	 * @return array<int,array{id:int,title:string,status:string,modified:string}>
	 */
	public function list_scenes( int $page, int $per_page ): array {
		$posts = get_posts(
			array(
				'post_type'      => Scenes::POST_TYPE,
				'post_status'    => array( 'publish', 'draft', 'pending', 'private', 'future' ),
				'posts_per_page' => $per_page,
				'paged'          => $page,
				'orderby'        => 'modified',
				'order'          => 'DESC',
				'no_found_rows'  => true,
			)
		);
		$out   = array();
		foreach ( $posts as $post ) {
			$out[] = array(
				'id'       => (int) $post->ID,
				'title'    => (string) $post->post_title,
				'status'   => (string) $post->post_status,
				'modified' => (string) $post->post_modified_gmt,
			);
		}
		return $out;
	}

	/**
	 * One scene.
	 *
	 * @param int $id Post ID.
	 * @return array{id:int,title:string,status:string,scene:array<string,mixed>}|null
	 */
	public function get_scene( int $id ): ?array {
		$r = Library::scene_from_post( $id );
		if ( ! $r['ok'] || ! is_array( $r['scene'] ) ) {
			return null;
		}
		return array(
			'id'     => $id,
			'title'  => $r['title'],
			'status' => (string) get_post_status( $id ),
			'scene'  => Scene::to_input( $r['scene'] ),
		);
	}

	/**
	 * Create a draft scene through the core.
	 *
	 * @param string              $title Title.
	 * @param array<string,mixed> $input Scene.
	 */
	public function create_draft( string $title, array $input ): int {
		$id = Library::create_scene_post( $title, $input );
		return false === $id ? 0 : (int) $id;
	}

	/**
	 * Replace a scene post's content with one Scroll Craft section holding the scene.
	 *
	 * @param int                 $id    Post ID.
	 * @param array<string,mixed> $input Scene.
	 */
	public function update_scene( int $id, array $input ): bool {
		if ( Scenes::POST_TYPE !== get_post_type( $id ) ) {
			return false;
		}
		$res = wp_update_post(
			wp_slash(
				array(
					'ID'           => $id,
					'post_content' => Library::block_markup( $input ),
				)
			),
			true
		);
		return ! is_wp_error( $res );
	}

	/**
	 * Presets (without thumbnails or scenes).
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public function list_presets(): array {
		$rows = array();
		foreach ( array_merge( Presets::builtin(), Presets::user_presets() ) as $p ) {
			$rows[] = array(
				'id'          => (string) ( $p['id'] ?? '' ),
				'name'        => (string) ( $p['name'] ?? '' ),
				'description' => (string) ( $p['description'] ?? '' ),
				'category'    => (string) ( $p['category'] ?? 'mine' ),
				'builtin'     => ! empty( $p['builtin'] ),
				'layers'      => (int) ( $p['layers'] ?? ( isset( $p['scene']['layers'] ) ? count( $p['scene']['layers'] ) : 0 ) ),
			);
		}
		return $rows;
	}

	/**
	 * Save a user preset.
	 *
	 * @param string              $name        Name.
	 * @param string              $description Description.
	 * @param array<string,mixed> $input       Scene.
	 * @return array{ok:bool,errors:array<int,array<string,string>>,preset:?array<string,mixed>}
	 */
	public function save_preset( string $name, string $description, array $input ): array {
		return Presets::create( $name, $description, $input );
	}

	/**
	 * May the current user use this attachment?
	 *
	 * @param int    $id   Attachment ID.
	 * @param string $kind image|video.
	 */
	public function media_ok( int $id, string $kind ): bool {
		return Library::check_media( $id, $kind );
	}
}
