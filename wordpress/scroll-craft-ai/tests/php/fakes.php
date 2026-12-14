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
class Fake_Transport implements Transport {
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

/** In-memory Ledger_Backend with the same contract as Db_Ledger (conditional add, take returns the value once). */
class Memory_Ledger implements ScrollCraftAI\Ledger_Backend {
	public array $rows   = array(); // key => array( v, d, exp ).
	public array $audit  = array();
	public bool $up      = true;
	public int $fail_in  = -1;      // fail the Nth mutating call from now on (-1 = never).
	private int $next_id = 1;
	private function boom(): bool {
		if ( $this->fail_in < 0 ) {
			return false;
		}
		if ( 0 === $this->fail_in ) {
			$this->fail_in = -1; // One-shot: a rollback after the failure must be able to succeed.
			return true;
		}
		--$this->fail_in;
		return false;
	}
	public function ready(): bool {
		return $this->up;
	}
	public function put_once( string $key, string $value, int $expires ): bool {
		if ( ! $this->up || $this->boom() || isset( $this->rows[ $key ] ) ) {
			return false;
		}
		$this->rows[ $key ] = array( 0, $value, $expires );
		return true;
	}
	public function take( string $key ): ?string {
		if ( ! $this->up || ! isset( $this->rows[ $key ] ) ) {
			return null;
		}
		$d = $this->rows[ $key ][1];
		unset( $this->rows[ $key ] );
		return $d;
	}
	public function add_below( string $key, int $delta, int $cap, int $expires ): ?bool {
		if ( ! $this->up || $this->boom() ) {
			return null;
		}
		$this->rows[ $key ] = $this->rows[ $key ] ?? array( 0, '', $expires );
		if ( $this->rows[ $key ][0] + $delta > $cap ) {
			return false;
		}
		$this->rows[ $key ][0] += $delta;
		return true;
	}
	public function add( string $key, int $delta, int $expires ): bool {
		if ( ! $this->up || $this->boom() ) {
			return false;
		}
		$this->rows[ $key ]    = $this->rows[ $key ] ?? array( 0, '', $expires );
		$this->rows[ $key ][0] = max( 0, $this->rows[ $key ][0] + $delta );
		return true;
	}
	public function get( string $key ): ?int {
		return $this->up ? (int) ( $this->rows[ $key ][0] ?? 0 ) : null;
	}
	public function audit_add( array $row ): int {
		if ( ! $this->up || $this->boom() ) {
			return 0;
		}
		$id                = $this->next_id++;
		$this->audit[ $id ] = $row + array( 'id' => $id, 'actual_micro' => null );
		return $id;
	}
	public function audit_update( int $id, array $fields ): bool {
		if ( ! isset( $this->audit[ $id ] ) ) {
			return false;
		}
		$this->audit[ $id ] = array_merge( $this->audit[ $id ], $fields );
		return true;
	}
	public function audit_list( int $limit ): array {
		return array_slice( array_reverse( array_values( $this->audit ) ), 0, $limit );
	}
	public function purge( int $now, int $audit_before ): int {
		$n = 0;
		foreach ( $this->rows as $k => $r ) {
			if ( $r[2] > 0 && $r[2] < $now ) {
				unset( $this->rows[ $k ] );
				++$n;
			}
		}
		foreach ( $this->audit as $id => $a ) {
			if ( (int) $a['ts'] < $audit_before ) {
				unset( $this->audit[ $id ] );
				++$n;
			}
		}
		return $n;
	}
}
