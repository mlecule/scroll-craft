<?php
/**
 * Authorization guards of the scene library, checked WITHOUT WordPress (own minimal stand-ins below, in the
 * same spirit as wordpress/scroll-craft-wp/tests/php/stubs.php). SIMULATED: this proves the PHP code asks the
 * right capability question and acts on the answer; the real-WordPress proof is tests/wp/seed/test-library-security.php.
 *
 * Added because mutation testing (docs/MUTATION-TESTING.md) showed the fast PHP suite never executed
 * Library_REST's permission and ownership checks.
 *
 * Usage: php tests/mutation-guards/library-guards.php [path to wordpress/scroll-craft-wp]
 * Prints one line "ok|FAIL: name" per check; exit code 1 when any failed.
 */
declare( strict_types=1 );

$plugin = rtrim( $argv[1] ?? dirname( __DIR__, 2 ) . '/wordpress/scroll-craft-wp', '/\\' );
require __DIR__ . '/bootstrap.php';

foreach ( array( 'class-scene.php', 'class-scene-exchange.php', 'class-scenes.php', 'class-presets.php', 'class-library.php', 'class-library-rest.php' ) as $f ) {
	require_once $plugin . '/includes/' . $f;
}

use ScrollCraftWP\Library;
use ScrollCraftWP\Library_REST;
use ScrollCraftWP\Presets;
use ScrollCraftWP\Scenes;

// --- can_edit: the permission callback every route shares ------------------------------------------------------
as_user( array() );
$r = Library_REST::can_edit();
check( $r instanceof WP_Error && 'rest_forbidden' === $r->code && 403 === $r->data['status'], 'can_edit refuses a visitor with rest_forbidden/403' );
as_user( array( 'read' ) );
check( Library_REST::can_edit() instanceof WP_Error, 'can_edit refuses a subscriber (read only)' );
as_user( array( 'edit_posts' ) );
check( true === Library_REST::can_edit(), 'can_edit allows edit_posts' );

// --- every registered route is behind can_edit (a route added without a permission callback is public) ----------------
Library_REST::routes();
check( count( $GLOBALS['routes'] ) >= 12, 'all library routes are registered (' . count( $GLOBALS['routes'] ) . ')' );
$bad = array();
foreach ( $GLOBALS['routes'] as $route => $handlers ) {
	foreach ( $handlers as $h ) {
		if ( ( $h['permission_callback'] ?? null ) !== array( Library_REST::class, 'can_edit' ) ) {
			$bad[] = $route . ' ' . ( $h['methods'] ?? '?' );
		}
	}
}
check( array() === $bad, 'every route uses Library_REST::can_edit as its permission_callback' . ( $bad ? ' (not: ' . implode( ', ', $bad ) . ')' : '' ) );

// --- preset ownership ---------------------------------------------------------------------------------------------
$GLOBALS['posts'][5] = new WP_Post( 5, Presets::POST_TYPE, 'Mine' );
$GLOBALS['posts'][6] = new WP_Post( 6, 'page', 'Somebody\'s page' );
$update = fn( string $id ) => Library_REST::update_preset( new WP_REST_Request( array( 'id' => $id, '__json' => array( 'name' => 'x' ) ) ) );
$delete = fn( string $id ) => Library_REST::delete_preset( new WP_REST_Request( array( 'id' => $id ) ) );

as_user( array( 'edit_posts' ) ); // may use the library, but may not edit THIS preset
check( 403 === $update( 'user-5' )->status, 'update_preset: edit_posts without edit_post on that preset is refused (403)' );
check( 403 === $update( 'builtin-hero' )->status || 403 === $update( 'hero' )->status, 'update_preset: a built-in id is read-only (403)' );
check( 403 === $delete( 'user-5' )->status && array() === $GLOBALS['deleted'], 'delete_preset: without delete_post on that preset nothing is deleted' );

as_user( array( 'edit_posts', 'delete_post:6' ) );
check( 403 === $delete( 'user-6' )->status && array() === $GLOBALS['deleted'], 'delete_preset: a post that is not a preset is never deleted, even with delete_post' );

as_user( array( 'edit_posts', 'delete_post:5' ) );
$res = $delete( 'user-5' );
check( 200 === $res->status && array( 5 ) === $GLOBALS['deleted'], 'delete_preset: the owner-equivalent capability deletes exactly that preset' );
check( 403 === $delete( 'user-7' )->status, 'delete_preset: a different preset id is refused' );

// --- Library helpers ---------------------------------------------------------------------------------------------
$GLOBALS['posts'][9] = new WP_Post( 9, 'attachment', 'pic' );
$GLOBALS['mime'][9]  = 'image/png';
as_user( array() );
check( false === Library::check_media( 9, 'image' ), 'check_media: refused without read_post on the attachment' );
as_user( array( 'read_post:9' ) );
check( true === Library::check_media( 9, 'image' ), 'check_media: allowed with read_post and a matching type' );
check( false === Library::check_media( 9, 'video' ), 'check_media: an image is not accepted as a video' );
$GLOBALS['mime'][9] = 'image/svg+xml';
check( false === Library::check_media( 9, 'image' ), 'check_media: SVG is never accepted' );
$GLOBALS['mime'][9] = 'image/png';
$GLOBALS['posts'][10] = new WP_Post( 10, 'post', 'not an attachment' );
$GLOBALS['mime'][10]  = 'image/png';
as_user( array( 'read_post:10' ) );
check( false === Library::check_media( 10, 'image' ), 'check_media: only attachments are accepted' );
check( false === Library::check_media( 0, 'image' ), 'check_media: id 0 is refused' );

as_user( array() );
check( false === Library::create_scene_post( 'T', \ScrollCraftWP\Scene::default_scene() ) && 0 === $GLOBALS['inserted'], 'create_scene_post: refused without edit_posts, nothing inserted' );
$imp = Library::import( '{}' );
check( false === $imp['ok'] && 'forbidden' === ( $imp['errors'][0]['code'] ?? '' ), 'import: refused without edit_posts' );

$GLOBALS['posts'][20] = new WP_Post( 20, Scenes::POST_TYPE, 'Scene', '' );
as_user( array( 'edit_posts' ) );
$sp = Library::scene_from_post( 20 );
check( false === $sp['ok'] && 'not_found' === ( $sp['errors'][0]['code'] ?? '' ), 'scene_from_post: without edit_post on that scene it is reported as not found' );

// --- the scene list only shows scenes the person can edit ----------------------------------------------------------
$GLOBALS['list'] = array( new WP_Post( 31, Scenes::POST_TYPE, 'Mine' ), new WP_Post( 32, Scenes::POST_TYPE, 'Somebody else' ) );
as_user( array( 'edit_posts', 'edit_post:31' ) );
$ids = array_map( static fn( $s ) => $s['id'], Library_REST::list_scenes()->data['scenes'] );
check( array( 31 ) === $ids, 'list_scenes: only scenes the person can edit are listed: ' . json_encode( $ids ) );

echo $failed ? "\n$failed check(s) failed\n" : "\nall checks passed\n";
exit( $failed ? 1 : 0 );
