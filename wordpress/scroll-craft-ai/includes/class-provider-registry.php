<?php
/**
 * Providers available to the service.
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Built-ins (mock, http) plus anything registered with the `scroll_craft_ai_providers` filter.
 */
final class Provider_Registry {

	/**
	 * Transport for the http provider.
	 *
	 * @var Transport
	 */
	private Transport $transport;

	/**
	 * Host resolver for the http provider (null = real DNS).
	 *
	 * @var callable|null
	 */
	private $resolver;

	/**
	 * Constructor.
	 *
	 * @param Transport|null $transport Transport (default: the WordPress HTTP API).
	 * @param callable|null  $resolver  Host resolver.
	 */
	public function __construct( ?Transport $transport = null, ?callable $resolver = null ) {
		$this->transport = $transport ?? new Wp_Transport();
		$this->resolver  = $resolver;
	}

	/**
	 * All providers by id.
	 *
	 * @param array<string,mixed> $settings Settings.
	 * @return array<string,Provider>
	 */
	public function all( array $settings ): array {
		$list = array(
			Mock_Provider::ID => new Mock_Provider(),
			Http_Provider::ID => new Http_Provider( $settings, $this->transport, $this->resolver ),
		);
		$more = apply_filters( 'scroll_craft_ai_providers', array() );
		foreach ( is_array( $more ) ? $more : array() as $p ) {
			if ( $p instanceof Provider && ! isset( $list[ $p->id() ] ) && 1 === preg_match( '/^[a-z0-9_\-]{1,40}$/D', $p->id() ) ) {
				$list[ $p->id() ] = $p;
			}
		}
		return $list;
	}

	/**
	 * One provider, or null when the id is unknown.
	 *
	 * @param string              $id       Id.
	 * @param array<string,mixed> $settings Settings.
	 */
	public function get( string $id, array $settings ): ?Provider {
		$all = $this->all( $settings );
		return $all[ $id ] ?? null;
	}
}
