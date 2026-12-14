<?php
/**
 * Test doubles: in-memory scene store, scripted provider, fake HTTP transport.
 */

use ScrollCraftAI\Provider;
use ScrollCraftAI\Scene_Store;
use ScrollCraftAI\Transport;

/** In-memory Scene_Store that records every write. */
final class Memory_Store implements Scene_Store {
	public array $scenes  = array();
	public array $presets = array();
	public array $writes  = array();
	public array $media   = array(); // attachment id => kind the user may use.
	private int $next     = 100;

	public function add( string $title, array $scene, string $status = 'publish' ): int {
		$id                = $this->next++;
		$this->scenes[ $id ] = array(
			'id'     => $id,
			'title'  => $title,
			'status' => $status,
			'scene'  => $scene,
		);
		return $id;
	}
	public function list_scenes( int $page, int $per_page ): array {
		$rows = array();
		foreach ( $this->scenes as $s ) {
			$rows[] = array(
				'id'       => $s['id'],
				'title'    => $s['title'],
				'status'   => $s['status'],
				'modified' => '2026-01-01 00:00:00',
			);
		}
		return array_slice( $rows, ( $page - 1 ) * $per_page, $per_page );
	}
	public function get_scene( int $id ): ?array {
		return $this->scenes[ $id ] ?? null;
	}
	public function create_draft( string $title, array $input ): int {
		$this->writes[] = array( 'create', $title, $input );
		return $this->add( $title, $input, 'draft' );
	}
	public function update_scene( int $id, array $input ): bool {
		if ( ! isset( $this->scenes[ $id ] ) ) {
			return false;
		}
		$this->writes[]              = array( 'update', $id, $input );
		$this->scenes[ $id ]['scene'] = $input;
		return true;
	}
	public function list_presets(): array {
		return array(
			array(
				'id'   => 'builtin-x',
				'name' => 'X',
			),
		);
	}
	public function save_preset( string $name, string $description, array $input ): array {
		$this->writes[]  = array( 'preset', $name, $input );
		$this->presets[] = array( $name, $input );
		return array(
			'ok'     => true,
			'errors' => array(),
			'preset' => array( 'id' => 'user-' . count( $this->presets ) ),
		);
	}
	public function media_ok( int $id, string $kind ): bool {
		return ( $this->media[ $id ] ?? '' ) === $kind;
	}
}

/** A provider whose answer the test chooses (registered through the real `scroll_craft_ai_providers` filter). */
final class Scripted_Provider implements Provider {
	public static array $answer = array();
	public static int $calls    = 0;
	public static ?array $last  = null;
	public function id(): string {
		return 'scripted';
	}
	public function label(): string {
		return 'Scripted';
	}
	public function requires_credentials(): bool {
		return false;
	}
	public function has_credentials(): bool {
		return true;
	}
	public function destination(): string {
		return 'test double';
	}
	public function estimated_cost(): float {
		return 0.0;
	}
	public function generate( array $request ): array {
		++self::$calls;
		self::$last = $request;
		return self::$answer;
	}
}

/** Fake HTTP transport: returns queued responses, records requests. NEVER touches a network. */
final class Fake_Transport implements Transport {
	public array $requests = array();
	public array $queue    = array();
	public function request( string $method, string $url, array $headers, string $body, int $timeout, int $max_bytes ): array {
		$this->requests[] = compact( 'method', 'url', 'headers', 'body', 'timeout', 'max_bytes' );
		return array_shift( $this->queue ) ?? array( 'error' => 'no queued response' );
	}
}

/** Helper: a well-formed OpenAI-style response carrying the given model JSON. */
function sc_openai_response( array $model_json ): array {
	return array(
		'status'  => 200,
		'headers' => array(),
		'body'    => json_encode( array( 'choices' => array( array( 'message' => array( 'content' => json_encode( $model_json ) ) ) ) ) ),
	);
}
