<?php
/**
 * The provider contract (bring your own provider).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * A provider turns one prepared request into STRUCTURED DATA (never code). Register more with the
 * `scroll_craft_ai_providers` filter. The service has already checked: AI enabled, capability, an explicit authorisation
 * for this exact payload, rate limits and budget, before generate() is called. A provider must not make any request
 * from its constructor or from any other method.
 *
 * Request array: operation (suggest_animation|create_scene|generate_preset|edit_scene), system (string), user (string, the
 * exact text shown on the preview screen), data (the same content as structured data, for offline providers),
 * max_output_tokens (int).
 *
 * Result array: ok (bool); on success data (array, the decoded JSON answer); on failure code (string) and message (string).
 */
interface Provider {

	/**
	 * Stable id (a-z, 0-9, dash, underscore).
	 */
	public function id(): string;

	/**
	 * Human label.
	 */
	public function label(): string;

	/**
	 * Does this provider need a credential before it may run?
	 */
	public function requires_credentials(): bool;

	/**
	 * Is the credential available? Never reveal the value.
	 */
	public function has_credentials(): bool;

	/**
	 * Where requests go, for the preview screen: "this server only (offline)" or a host name.
	 */
	public function destination(): string;

	/**
	 * Estimated cost of one request in the budget's unit (0 when free or unknown).
	 */
	public function estimated_cost(): float;

	/**
	 * Produce the structured answer.
	 *
	 * @param array<string,mixed> $request Prepared request.
	 * @return array<string,mixed>
	 */
	public function generate( array $request ): array;
}
