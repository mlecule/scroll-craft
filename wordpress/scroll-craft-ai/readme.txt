=== Scroll Craft AI (optional add-on) ===
Contributors: scrollcraft
Requires at least: 6.6
Tested up to: 6.6
Requires PHP: 8.2
Stable tag: 0.5.0-rc.1
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Optional AI add-on for Scroll Craft. Off by default. Nothing is sent anywhere until you press Send on a preview.

== Description ==

This is a separate plugin. Scroll Craft works fully without it. It needs Scroll Craft 0.3.0 or newer; without it, this add-on only shows a notice.

* Off until an administrator turns it on. No account or subscription required. No update checks, no telemetry, no background requests.
* A built-in sample provider works fully offline. Optionally connect your own HTTPS provider (OpenAI-compatible or Anthropic-style). The API key is read only from a PHP constant or an environment variable (SCROLL_CRAFT_AI_API_KEY), never stored in the database.
* Every request to a provider needs your explicit authorisation after you see exactly what will be sent. Limits per user and per site, request and prompt size limits, an optional monthly budget, and a kill switch (SCROLL_CRAFT_AI_DISABLED).
* Anything an assistant returns is treated as untrusted data: checked, validated by the same rules as a person editing, and shown to you first. Scenes it creates are drafts.
* Registers scene operations as WordPress Abilities (WordPress 6.9 and later) for MCP clients, and a REST namespace scroll-craft-ai/v1.

== Privacy ==

Nothing leaves your server unless you configure your own provider, allow its host, and press Send on a preview. What is sent: this add-on's instructions, the words you typed and, for an existing scene, its headings and text. Not sent: your site address, users, e-mail addresses, file names, media IDs or links.

== Changelog ==

= 0.4.0 =
* First release.
