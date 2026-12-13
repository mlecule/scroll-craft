<?php
/**
 * Minimal declarations of the Elementor Free classes and methods the widget uses, for static analysis only.
 * Elementor is not a Composer dependency of this project. These mirror its public API (Elementor 3.5+); they are
 * never loaded at runtime and never shipped.
 */

namespace Elementor;

class Elements_Manager {
	/**
	 * @param string              $id   Category id.
	 * @param array<string,mixed> $args Category args.
	 * @return void
	 */
	public function add_category( $id, $args ) {}
}

class Widgets_Manager {
	/**
	 * @param Widget_Base $widget Widget instance.
	 * @return bool
	 */
	public function register( $widget ) {
		return true;
	}
}

/**
 * Base of a control that stores nothing (editor-only UI).
 */
abstract class Base_UI_Control {
	/**
	 * @return string
	 */
	abstract public function get_type();

	/**
	 * @return void
	 */
	abstract public function content_template();
}

class Controls_Manager {
	/**
	 * @param Base_UI_Control $control Control instance.
	 * @return void
	 */
	public function register( $control ) {
	}
	public const RAW_HTML = 'raw_html';
	public const SELECT   = 'select';
	public const TEXTAREA = 'textarea';
	public const TEXT     = 'text';
	public const URL      = 'url';
	public const SLIDER   = 'slider';
	public const NUMBER   = 'number';
	public const SWITCHER = 'switcher';
	public const MEDIA    = 'media';
	public const COLOR    = 'color';
	public const CHOOSE   = 'choose';
	public const REPEATER = 'repeater';

	public const TAB_STYLE = 'style';
}

class Repeater {
	/**
	 * @param string              $id   Control id.
	 * @param array<string,mixed> $args Control args.
	 * @return bool
	 */
	public function add_control( $id, $args ) {
		return true;
	}

	/**
	 * @return array<string,array<string,mixed>>
	 */
	public function get_controls() {
		return array();
	}
}

class Group_Control_Typography {
	/**
	 * @return string
	 */
	public static function get_type() {
		return 'typography';
	}
}

class Editor {
	/**
	 * @param int|null $post_id Post id.
	 * @return bool
	 */
	public function is_edit_mode( $post_id = null ) {
		return false;
	}
}

class Preview {
	/**
	 * @return bool
	 */
	public function is_preview_mode() {
		return false;
	}
}

class Breakpoints_Manager {
	/**
	 * @return array<string,array<string,mixed>>
	 */
	public function get_breakpoints_config() {
		return array();
	}
}

class Plugin {
	/**
	 * @var Plugin
	 */
	public static $instance;

	/**
	 * @var object
	 */
	public $kits_manager;

	/**
	 * @var Editor
	 */
	public $editor;

	/**
	 * @var Preview
	 */
	public $preview;

	/**
	 * @var Breakpoints_Manager|null
	 */
	public $breakpoints;
}

abstract class Widget_Base {
	/**
	 * @param string|null $key Setting key.
	 * @return mixed
	 */
	public function get_settings( $key = null ) {
		return array();
	}

	/**
	 * @return string
	 */
	abstract public function get_name();

	/**
	 * @return string
	 */
	public function get_id() {
		return '';
	}

	/**
	 * @return array<string,mixed>
	 */
	public function get_settings_for_display() {
		return array();
	}

	/**
	 * @param string              $id   Section id.
	 * @param array<string,mixed> $args Section args.
	 * @return void
	 */
	public function start_controls_section( $id, $args = array() ) {}

	/**
	 * @return void
	 */
	public function end_controls_section() {}

	/**
	 * @param string              $id   Control id.
	 * @param array<string,mixed> $args Control args.
	 * @return bool
	 */
	public function add_control( $id, $args ) {
		return true;
	}

	/**
	 * @param string              $id   Control id.
	 * @param array<string,mixed> $args Control args.
	 * @return void
	 */
	public function add_responsive_control( $id, $args ) {}

	/**
	 * @param string              $type Group type.
	 * @param array<string,mixed> $args Group args.
	 * @return void
	 */
	public function add_group_control( $type, $args = array() ) {}
}
