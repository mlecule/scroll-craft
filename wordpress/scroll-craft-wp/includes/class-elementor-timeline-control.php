<?php
/**
 * Editor-only control that hosts the shared timeline in the Elementor panel.
 *
 * It is a UI control (they store nothing): the data lives in the widget's own
 * settings, so a page keeps working if this plugin is deactivated, and undo/redo,
 * copy/paste and exports of the page see only ordinary Elementor settings.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

use Elementor\Base_UI_Control;

defined( 'ABSPATH' ) || exit;

/**
 * Hosts assets/timeline.js in the Elementor panel.
 */
final class Elementor_Timeline_Control extends Base_UI_Control {

	/**
	 * Implements Elementor's get_type().
	 *
	 * @return string
	 */
	public function get_type() {
		return 'scroll_craft_timeline';
	}

	/**
	 * Implements Elementor's content_template().
	 *
	 * @return void
	 */
	public function content_template() {
		echo '<div class="sc-el-timeline"><div class="sc-el-timeline__host"></div><div class="sc-el-timeline__tools"></div></div>';
	}
}
