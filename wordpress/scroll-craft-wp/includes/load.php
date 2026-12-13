<?php
/**
 * Loads the plugin's classes (no Composer autoloader needed).
 *
 * @package ScrollCraftWP
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-scene.php';
require_once __DIR__ . '/interface-media-source.php';
require_once __DIR__ . '/class-media.php';
require_once __DIR__ . '/class-renderer.php';
require_once __DIR__ . '/class-assets.php';
require_once __DIR__ . '/class-block.php';
require_once __DIR__ . '/class-scenes-rest-controller.php';
require_once __DIR__ . '/class-scenes.php';
require_once __DIR__ . '/class-elementor-scene.php';
require_once __DIR__ . '/class-elementor.php';
require_once __DIR__ . '/class-plugin.php';
