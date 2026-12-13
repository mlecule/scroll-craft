<?php
/**
 * Hosts the preset gallery, saved scenes, import and export in the Elementor panel.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

use Elementor\Base_UI_Control;

defined( 'ABSPATH' ) || exit;

/**
 * UI control; the content is built by assets/elementor-editor.js from the REST API.
 */
final class Elementor_Library_Control extends Base_UI_Control {

	/**
	 * Implements Elementor's get_type().
	 *
	 * @return string
	 */
	public function get_type() {
		return 'scroll_craft_library';
	}

	/**
	 * Implements Elementor's content_template().
	 *
	 * @return void
	 */
	public function content_template() {
		echo '<div class="sc-el-library"></div>';
	}
}
