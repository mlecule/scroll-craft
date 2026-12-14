<?php
/**
 * Storage seam between the add-on and the core plugin.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Everything that reads or writes scenes and presets goes through this, so the service holds no WordPress storage calls and
 * can be tested with an in-memory store. Capability checks are the SERVICE's job; implementations only do the work.
 */
interface Scene_Store {

	/**
	 * A page of scenes.
	 *
	 * @param int $page     Page (1-based).
	 * @param int $per_page Page size.
	 * @return array<int,array{id:int,title:string,status:string,modified:string}>
	 */
	public function list_scenes( int $page, int $per_page ): array;

	/**
	 * One scene in compact input form, or null when missing or not a scene.
	 *
	 * @param int $id Post ID.
	 * @return array{id:int,title:string,status:string,scene:array<string,mixed>}|null
	 */
	public function get_scene( int $id ): ?array;

	/**
	 * Create a DRAFT scene. Returns the new ID, or 0 on failure.
	 *
	 * @param string              $title Title.
	 * @param array<string,mixed> $input Validated scene (compact form).
	 */
	public function create_draft( string $title, array $input ): int;

	/**
	 * Replace the scene of an existing scene post (status is never changed). True on success.
	 *
	 * @param int                 $id    Post ID.
	 * @param array<string,mixed> $input Validated scene.
	 */
	public function update_scene( int $id, array $input ): bool;

	/**
	 * Built-in and user presets (summaries without thumbnails).
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public function list_presets(): array;

	/**
	 * Save a user preset (the core validates again and strips attachment IDs).
	 *
	 * @param string              $name        Name.
	 * @param string              $description Description.
	 * @param array<string,mixed> $input       Validated scene.
	 * @return array{ok:bool,errors:array<int,array<string,string>>,preset:?array<string,mixed>}
	 */
	public function save_preset( string $name, string $description, array $input ): array;

	/**
	 * May this attachment be used as the given kind (image|video) by the current user?
	 *
	 * @param int    $id   Attachment ID.
	 * @param string $kind image|video.
	 */
	public function media_ok( int $id, string $kind ): bool;
}
