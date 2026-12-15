<?php
/**
 * The "Scroll Craft Section" Elementor widget.
 *
 * A beginner-friendly form over the same scene schema, validator and renderer
 * the block and shortcode use. No raw attributes or JSON are exposed.
 *
 * @package ScrollCraftWP
 */

namespace ScrollCraftWP;

use Elementor\Controls_Manager;
use Elementor\Group_Control_Typography;
use Elementor\Plugin as Elementor_Plugin;
use Elementor\Repeater;
use Elementor\Widget_Base;

defined( 'ABSPATH' ) || exit;

/**
 * Widget definition and rendering.
 */
final class Elementor_Widget extends Widget_Base {

	/**
	 * Widget IDs already rendered in this request (keeps ids unique).
	 *
	 * @var array<string,int>
	 */
	private static array $used_ids = array();

	/**
	 * Implements Elementor's get_name().
	 *
	 * @return string
	 */
	public function get_name() {
		return 'scroll-craft-section';
	}

	/**
	 * Implements Elementor's get_title().
	 *
	 * @return string
	 */
	public function get_title() {
		return __( 'Scroll Craft Section', 'scroll-craft-wp' );
	}

	/**
	 * Implements Elementor's get_icon().
	 *
	 * @return string
	 */
	public function get_icon() {
		return 'eicon-parallax';
	}

	/**
	 * Implements Elementor's get_categories().
	 *
	 * @return array<int,string>
	 */
	public function get_categories() {
		return array( Elementor::CATEGORY );
	}

	/**
	 * Implements Elementor's get_keywords().
	 *
	 * @return array<int,string>
	 */
	public function get_keywords() {
		return array( 'scroll', 'animation', 'parallax', 'hero', 'sticky', 'pin', 'video', 'scrollytelling' );
	}

	/**
	 * Only pages that contain the widget load these.
	 *
	 * @return array<int,string>
	 */
	public function get_script_depends() {
		return array( Elementor::HANDLER_JS );
	}

	/**
	 * Implements Elementor's get_style_depends().
	 *
	 * @return array<int,string>
	 */
	public function get_style_depends() {
		return array( Assets::CSS );
	}

	/**
	 * Implements Elementor's get_help_url().
	 *
	 * @return string
	 */
	public function get_help_url() {
		return 'https://github.com/mlecule/scroll-craft/blob/development/wordpress/scroll-craft-wp/README.md';
	}

	/**
	 * Help box markup.
	 *
	 * @param string $html Paragraph HTML (already escaped by the caller).
	 */
	private static function help( string $html ): string {
		return $html;
	}

	/**
	 * A percentage slider value.
	 *
	 * @param int $size Percent.
	 * @return array<string,mixed>
	 */
	private static function pct( int $size ): array {
		return array(
			'unit' => '%',
			'size' => $size,
		);
	}

	/**
	 * A percentage slider range.
	 *
	 * @param int $min Minimum percent.
	 * @param int $max Maximum percent.
	 * @return array<string,mixed>
	 */
	private static function pct_range( int $min, int $max ): array {
		return array(
			'%' => array(
				'min' => $min,
				'max' => $max,
			),
		);
	}

	/**
	 * One option of a "choose" control.
	 *
	 * @param string $title Tooltip.
	 * @param string $icon  Elementor icon class.
	 * @return array<string,string>
	 */
	private static function choice( string $title, string $icon ): array {
		return array(
			'title' => $title,
			'icon'  => $icon,
		);
	}

	/**
	 * Add the controls.
	 *
	 * @return void
	 */
	protected function register_controls() {
		$this->content_controls();
		$this->timeline_controls();
		$this->scroll_controls();
		$this->background_controls();
		$this->style_controls();
	}

	/**
	 * Content tab: the visual timeline and the preset library (editor-only UI controls).
	 */
	private function timeline_controls(): void {
		$this->start_controls_section( 'section_layout', array( 'label' => __( 'Layout', 'scroll-craft-wp' ) ) );
		$this->add_control(
			'scene_layout',
			array(
				'label'       => __( 'Arrangement', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SELECT,
				'default'     => 'stage',
				'options'     => array(
					'stage'       => __( 'Text over the background (default)', 'scroll-craft-wp' ),
					'hero'        => __( 'Hero: big centred headline', 'scroll-craft-wp' ),
					'cta'         => __( 'Call to action', 'scroll-craft-wp' ),
					'split'       => __( 'Split screen: picture and text', 'scroll-craft-wp' ),
					'gallery'     => __( 'Gallery that scrolls sideways', 'scroll-craft-wp' ),
					'horizontal'  => __( 'Horizontal journey', 'scroll-craft-wp' ),
					'sequence'    => __( 'Sequence: one at a time', 'scroll-craft-wp' ),
					'typographic' => __( 'Giant type', 'scroll-craft-wp' ),
					'parallax'    => __( 'Layered parallax', 'scroll-craft-wp' ),
					'product'     => __( 'Product showcase', 'scroll-craft-wp' ),
					'reveal'      => __( 'Picture reveal', 'scroll-craft-wp' ),
				),
				'description' => __( 'Changes how the pieces are arranged. When timing looks wrong, pick Text over the background.', 'scroll-craft-wp' ),
			)
		);
		$this->add_responsive_control(
			'text_vpos',
			array(
				'label'       => __( 'Text height on the screen', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::CHOOSE,
				'devices'     => array( 'desktop', 'tablet', 'mobile' ),
				'toggle'      => true,
				'options'     => array(
					'top'    => self::choice( __( 'Top', 'scroll-craft-wp' ), 'eicon-v-align-top' ),
					'middle' => self::choice( __( 'Middle', 'scroll-craft-wp' ), 'eicon-v-align-middle' ),
					'bottom' => self::choice( __( 'Bottom', 'scroll-craft-wp' ), 'eicon-v-align-bottom' ),
				),
				'description' => __( 'Text over the background, Hero, Call to action and Giant type. Empty keeps the arrangement\'s own position (bottom). Each device can have its own.', 'scroll-craft-wp' ),
			)
		);
		$this->add_control(
			'stats_layout',
			array(
				'label'       => __( 'Numbers that count up', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SELECT,
				'default'     => 'stack',
				'options'     => array(
					'stack' => __( 'One below the other (default)', 'scroll-craft-wp' ),
					'row'   => __( 'In a row (wraps on small screens)', 'scroll-craft-wp' ),
					'grid'  => __( 'In a grid', 'scroll-craft-wp' ),
				),
			)
		);
		$this->add_control(
			'stats_cols',
			array(
				'label'     => __( 'Grid columns', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::NUMBER,
				'min'       => 1,
				'max'       => 4,
				'default'   => 2,
				'condition' => array( 'stats_layout' => 'grid' ),
			)
		);
		$this->add_control(
			'split_picture',
			array(
				'label'      => __( 'Picture share of the screen (%)', 'scroll-craft-wp' ),
				'type'       => Controls_Manager::SLIDER,
				'size_units' => array( '%' ),
				'range'      => self::pct_range( 25, 75 ),
				'default'    => self::pct( 50 ),
				'condition'  => array( 'scene_layout' => 'split' ),
			)
		);
		$this->add_control(
			'media_ratio',
			array(
				'label'       => __( 'Picture shape', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SELECT,
				'default'     => 'auto',
				'options'     => array(
					'auto' => __( 'As uploaded (default)', 'scroll-craft-wp' ),
					'1:1'  => __( 'Square 1:1', 'scroll-craft-wp' ),
					'4:3'  => __( 'Landscape 4:3', 'scroll-craft-wp' ),
					'3:2'  => __( 'Landscape 3:2', 'scroll-craft-wp' ),
					'16:9' => __( 'Wide 16:9', 'scroll-craft-wp' ),
					'21:9' => __( 'Cinema 21:9', 'scroll-craft-wp' ),
					'3:4'  => __( 'Portrait 3:4', 'scroll-craft-wp' ),
					'2:3'  => __( 'Portrait 2:3', 'scroll-craft-wp' ),
				),
				'description' => __( 'Crops the pictures to this shape (Split, Gallery, Horizontal, Reveal, Product).', 'scroll-craft-wp' ),
				'condition'   => array( 'scene_layout' => array( 'split', 'gallery', 'horizontal', 'reveal', 'product' ) ),
			)
		);
		$this->add_control(
			'media_height',
			array(
				'label'      => __( 'Picture height (% of the screen)', 'scroll-craft-wp' ),
				'type'       => Controls_Manager::SLIDER,
				'size_units' => array( '%' ),
				'range'      => self::pct_range( 30, 90 ),
				'condition'  => array( 'scene_layout' => array( 'split', 'gallery', 'horizontal', 'reveal', 'product' ) ),
			)
		);
		$this->add_control(
			'media_fit',
			array(
				'label'     => __( 'When cropping', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => 'cover',
				'options'   => array(
					'cover'   => __( 'Fill the shape (crop the edges)', 'scroll-craft-wp' ),
					'contain' => __( 'Show the whole picture', 'scroll-craft-wp' ),
				),
				'condition' => array(
					'scene_layout' => array( 'split', 'gallery', 'horizontal', 'reveal', 'product' ),
					'media_ratio!' => 'auto',
				),
			)
		);
		$this->add_control(
			'motion_control',
			array(
				'label'        => __( 'Let visitors turn motion off', 'scroll-craft-wp' ),
				'type'         => Controls_Manager::SWITCHER,
				'return_value' => 'yes',
				'default'      => '',
				'description'  => __( 'Adds a small "Pause animations" button for visitors. Reduced-motion settings are always respected.', 'scroll-craft-wp' ),
			)
		);
		$this->end_controls_section();

		$this->start_controls_section( 'section_timeline', array( 'label' => __( 'Timeline', 'scroll-craft-wp' ) ) );
		$this->add_control(
			'timeline',
			array(
				'type'        => 'scroll_craft_timeline',
				'label_block' => true,
				'show_label'  => false,
				'separator'   => 'none',
			)
		);
		$this->end_controls_section();

		$this->start_controls_section( 'section_library', array( 'label' => __( 'Presets, reuse and export', 'scroll-craft-wp' ) ) );
		$this->add_control(
			'library',
			array(
				'type'        => 'scroll_craft_library',
				'label_block' => true,
				'show_label'  => false,
				'separator'   => 'none',
			)
		);
		$this->end_controls_section();
	}

	/**
	 * Content tab: the words.
	 */
	private function content_controls(): void {
		$this->start_controls_section( 'section_content', array( 'label' => __( 'Your content', 'scroll-craft-wp' ) ) );

		$this->add_control(
			'intro',
			array(
				'type'            => Controls_Manager::RAW_HTML,
				'raw'             => self::help(
					'<p>' . esc_html__( 'A Scroll Craft section stays on screen while the visitor scrolls, and your text appears one piece at a time. Add the pieces below, in the order they should appear.', 'scroll-craft-wp' ) . '</p>'
				),
				'content_classes' => 'elementor-panel-alert elementor-panel-alert-info',
			)
		);

		$r = new Repeater();
		$r->add_control(
			'layer_type',
			array(
				'label'   => __( 'Kind', 'scroll-craft-wp' ),
				'type'    => Controls_Manager::SELECT,
				'default' => 'text',
				'options' => array(
					'heading' => __( 'Heading', 'scroll-craft-wp' ),
					'text'    => __( 'Paragraph', 'scroll-craft-wp' ),
					'button'  => __( 'Button', 'scroll-craft-wp' ),
					'image'   => __( 'Picture', 'scroll-craft-wp' ),
					'stat'    => __( 'Number that counts up', 'scroll-craft-wp' ),
				),
			)
		);
		$r->add_control(
			'layer_text',
			array(
				'label'       => __( 'Text (for a picture: its caption; for a number: what it counts)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::TEXTAREA,
				'rows'        => 3,
				'default'     => '',
				'placeholder' => __( 'Type your text here', 'scroll-craft-wp' ),
				'dynamic'     => array( 'active' => false ),
				'ai'          => array( 'active' => false ),
			)
		);
		$r->add_control(
			'layer_name',
			array(
				'label'       => __( 'Name (just for you)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::TEXT,
				'placeholder' => __( 'For example: Opening line', 'scroll-craft-wp' ),
				'description' => __( 'Shown in the timeline and this list. Visitors never see it.', 'scroll-craft-wp' ),
				'dynamic'     => array( 'active' => false ),
				'ai'          => array( 'active' => false ),
			)
		);
		$r->add_control(
			'layer_hidden',
			array(
				'label'        => __( 'Hide from the published page', 'scroll-craft-wp' ),
				'type'         => Controls_Manager::SWITCHER,
				'default'      => '',
				'return_value' => 'yes',
				'label_on'     => __( 'Hidden', 'scroll-craft-wp' ),
				'label_off'    => __( 'Shown', 'scroll-craft-wp' ),
				'description'  => __( 'Keeps this piece here so you can bring it back, but visitors do not see it.', 'scroll-craft-wp' ),
			)
		);
		$r->add_control(
			'heading_level',
			array(
				'label'       => __( 'Heading size for search engines', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SELECT,
				'default'     => '2',
				'options'     => array(
					'2' => __( 'Main (H2)', 'scroll-craft-wp' ),
					'3' => __( 'Sub (H3)', 'scroll-craft-wp' ),
					'4' => __( 'Minor (H4)', 'scroll-craft-wp' ),
				),
				'description' => __( 'This is about page structure, not looks. Change the look under Style.', 'scroll-craft-wp' ),
				'condition'   => array( 'layer_type' => 'heading' ),
			)
		);
		$r->add_control(
			'button_link',
			array(
				'label'       => __( 'Link', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::URL,
				'placeholder' => 'https://example.com',
				'options'     => false,
				'dynamic'     => array( 'active' => false ),
				'condition'   => array( 'layer_type' => 'button' ),
			)
		);
		$r->add_control(
			'effect_heading',
			array(
				'label'     => __( 'How it appears', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => 'rise',
				'options'   => array(
					'rise'    => __( 'Rise and fade in', 'scroll-craft-wp' ),
					'reveal'  => __( 'Wipe in', 'scroll-craft-wp' ),
					'kinetic' => __( 'Word by word', 'scroll-craft-wp' ),
				),
				'condition' => array( 'layer_type' => 'heading' ),
			)
		);
		$r->add_control(
			'effect_text',
			array(
				'label'     => __( 'How it appears', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => 'rise',
				'options'   => array(
					'rise'   => __( 'Rise and fade in', 'scroll-craft-wp' ),
					'reveal' => __( 'Wipe in', 'scroll-craft-wp' ),
				),
				'condition' => array( 'layer_type' => 'text' ),
			)
		);
		$r->add_control(
			'layer_picture',
			array(
				'label'     => __( 'Choose picture', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::MEDIA,
				'dynamic'   => array( 'active' => false ),
				'condition' => array( 'layer_type' => 'image' ),
			)
		);
		$r->add_control(
			'layer_alt',
			array(
				'label'       => __( 'Describe the picture', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::TEXT,
				'description' => __( 'Read aloud to people who cannot see it. Say what the picture shows, in a short sentence.', 'scroll-craft-wp' ),
				'dynamic'     => array( 'active' => false ),
				'ai'          => array( 'active' => false ),
				'condition'   => array( 'layer_type' => 'image' ),
			)
		);
		$r->add_control(
			'layer_decorative',
			array(
				'label'        => __( 'Decoration only (no description needed)', 'scroll-craft-wp' ),
				'type'         => Controls_Manager::SWITCHER,
				'return_value' => 'yes',
				'default'      => '',
				'condition'    => array( 'layer_type' => 'image' ),
			)
		);
		$r->add_control(
			'effect_image',
			array(
				'label'     => __( 'How it appears', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => 'rise',
				'options'   => array(
					'rise'   => __( 'Rise and fade in', 'scroll-craft-wp' ),
					'reveal' => __( 'Wipe in', 'scroll-craft-wp' ),
				),
				'condition' => array( 'layer_type' => 'image' ),
			)
		);
		$r->add_control(
			'layer_direction',
			array(
				'label'     => __( 'Wipe direction', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => 'up',
				'options'   => array(
					'up'    => __( 'Upwards', 'scroll-craft-wp' ),
					'down'  => __( 'Downwards', 'scroll-craft-wp' ),
					'left'  => __( 'From the left', 'scroll-craft-wp' ),
					'right' => __( 'From the right', 'scroll-craft-wp' ),
					'iris'  => __( 'Opens from the middle', 'scroll-craft-wp' ),
				),
				'condition' => array(
					'layer_type'   => 'image',
					'effect_image' => 'reveal',
				),
			)
		);
		$r->add_control(
			'layer_depth',
			array(
				'label'       => __( 'Depth (parallax, -60 to 60)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::NUMBER,
				'min'         => -60,
				'max'         => 60,
				'default'     => 0,
				'description' => __( 'Positive moves faster than the page, negative slower. 0 keeps it still.', 'scroll-craft-wp' ),
				'condition'   => array( 'layer_type' => 'image' ),
			)
		);
		$r->add_control(
			'layer_scale_to',
			array(
				'label'       => __( 'Grow or shrink to (% size, 50 to 250)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::NUMBER,
				'min'         => 50,
				'max'         => 250,
				'description' => __( 'Leave empty for no size change.', 'scroll-craft-wp' ),
				'condition'   => array( 'layer_type' => 'image' ),
			)
		);
		$r->add_control(
			'layer_rotate_to',
			array(
				'label'     => __( 'Turn by (degrees, -30 to 30)', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::NUMBER,
				'min'       => -30,
				'max'       => 30,
				'default'   => 0,
				'condition' => array( 'layer_type' => 'image' ),
			)
		);
		$r->add_control(
			'stat_value',
			array(
				'label'     => __( 'Final number', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::NUMBER,
				'min'       => 0,
				'max'       => 999999999,
				'default'   => 100,
				'condition' => array( 'layer_type' => 'stat' ),
			)
		);
		$r->add_control(
			'stat_suffix',
			array(
				'label'     => __( 'After the number (for example + or %)', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::TEXT,
				'dynamic'   => array( 'active' => false ),
				'condition' => array( 'layer_type' => 'stat' ),
			)
		);
		$r->add_control(
			'stat_prefix',
			array(
				'label'       => __( 'Before the number (for example $)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::TEXT,
				'dynamic'     => array( 'active' => false ),
				'description' => __( 'Up to 8 characters, for example a currency sign.', 'scroll-craft-wp' ),
				'condition'   => array( 'layer_type' => 'stat' ),
			)
		);
		$r->add_control(
			'layer_advanced',
			array(
				'label'        => __( 'Show advanced options for this piece', 'scroll-craft-wp' ),
				'type'         => Controls_Manager::SWITCHER,
				'return_value' => 'yes',
				'default'      => '',
				'separator'    => 'before',
				'description'  => __( 'Size, alignment, grouping and placement. The defaults are fine for most pieces.', 'scroll-craft-wp' ),
			)
		);
		$r->add_control(
			'layer_together',
			array(
				'label'        => __( 'Show together with the piece above', 'scroll-craft-wp' ),
				'type'         => Controls_Manager::SWITCHER,
				'return_value' => 'yes',
				'default'      => '',
				'description'  => __( 'Sequence arrangement: puts this piece in the same step as the one above it (for example a heading and its paragraph). It keeps its own timing and movement.', 'scroll-craft-wp' ),
				'condition'    => array(
					'layer_advanced' => 'yes',
					'layer_type!'    => 'image',
				),
			)
		);
		$r->add_control(
			'layer_size',
			array(
				'label'       => __( 'Size of this piece (% of normal)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SLIDER,
				'size_units'  => array( '%' ),
				'range'       => self::pct_range( 50, 250 ),
				'default'     => self::pct( 100 ),
				'description' => __( 'Scales this piece relative to the section\'s text size, on every screen.', 'scroll-craft-wp' ),
				'condition'   => array(
					'layer_advanced' => 'yes',
					'layer_type!'    => 'image',
				),
			)
		);
		$r->add_control(
			'layer_align',
			array(
				'label'     => __( 'Alignment of this piece', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => '',
				'options'   => array(
					''       => __( 'Same as the section', 'scroll-craft-wp' ),
					'left'   => __( 'Left', 'scroll-craft-wp' ),
					'center' => __( 'Centre', 'scroll-craft-wp' ),
					'right'  => __( 'Right', 'scroll-craft-wp' ),
				),
				'condition' => array(
					'layer_advanced' => 'yes',
					'layer_type!'    => 'image',
				),
			)
		);
		foreach ( array(
			'layer_x' => array( __( 'Picture position, across (%)', 'scroll-craft-wp' ), 0, 100 ),
			'layer_y' => array( __( 'Picture position, down (%)', 'scroll-craft-wp' ), 0, 100 ),
			'layer_w' => array( __( 'Picture width (% of the screen)', 'scroll-craft-wp' ), 8, 100 ),
		) as $name => $def ) {
			$r->add_control(
				$name,
				array(
					'label'       => $def[0],
					'type'        => Controls_Manager::SLIDER,
					'size_units'  => array( '%' ),
					'range'       => self::pct_range( $def[1], $def[2] ),
					'description' => __( 'Layered parallax arrangement. 0 is the left or top edge and 100 the right or bottom edge; the picture always stays on screen. Leave empty for the automatic position.', 'scroll-craft-wp' ),
					'condition'   => array(
						'layer_advanced' => 'yes',
						'layer_type'     => 'image',
					),
				)
			);
		}
		$r->add_control(
			'layer_ease',
			array(
				'label'       => __( 'Feel of the movement', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SELECT,
				'default'     => 'smooth',
				'options'     => array(
					'smooth' => __( 'Smooth (default)', 'scroll-craft-wp' ),
					'linear' => __( 'Steady', 'scroll-craft-wp' ),
					'in'     => __( 'Starts slow', 'scroll-craft-wp' ),
					'out'    => __( 'Ends slow', 'scroll-craft-wp' ),
					'in-out' => __( 'Slow at both ends', 'scroll-craft-wp' ),
					'expo'   => __( 'Quick burst', 'scroll-craft-wp' ),
					'back'   => __( 'Overshoots a little', 'scroll-craft-wp' ),
				),
				'description' => __( 'Only changes how the movement feels, never when it happens.', 'scroll-craft-wp' ),
			)
		);
		$r->add_control(
			'layer_fx',
			array(
				'label'   => __( 'Direction it comes from', 'scroll-craft-wp' ),
				'type'    => Controls_Manager::SELECT,
				'default' => 'rise',
				'options' => array(
					'rise'        => __( 'From below', 'scroll-craft-wp' ),
					'fade'        => __( 'Just fade', 'scroll-craft-wp' ),
					'scale'       => __( 'Grow in', 'scroll-craft-wp' ),
					'zoom'        => __( 'Zoom in', 'scroll-craft-wp' ),
					'slide-left'  => __( 'From the right', 'scroll-craft-wp' ),
					'slide-right' => __( 'From the left', 'scroll-craft-wp' ),
				),
			)
		);
		$r->add_control(
			'appears_at',
			array(
				'label'       => __( 'Appears at (% of the scroll)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SLIDER,
				'size_units'  => array( '%' ),
				'range'       => self::pct_range( 0, 95 ),
				'default'     => self::pct( 5 ),
				'description' => __( '0% shows it straight away. Higher numbers make the visitor scroll further first.', 'scroll-craft-wp' ),
			)
		);
		$r->add_control(
			'disappears_at',
			array(
				'label'       => __( 'Disappears at (% of the scroll)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SLIDER,
				'size_units'  => array( '%' ),
				'range'       => self::pct_range( 0, 100 ),
				'default'     => self::pct( 0 ),
				'description' => __( '0 means it stays until the section ends. Otherwise use a number higher than "Appears at".', 'scroll-craft-wp' ),
			)
		);

		$this->add_control(
			'layers',
			array(
				'label'         => __( 'Text pieces', 'scroll-craft-wp' ),
				'type'          => Controls_Manager::REPEATER,
				'fields'        => $r->get_controls(),
				'title_field'   => '{{{ layer_name ? layer_name : ( layer_type == "heading" ? "' . esc_js( __( 'Heading', 'scroll-craft-wp' ) ) . '" : ( layer_type == "button" ? "' . esc_js( __( 'Button', 'scroll-craft-wp' ) ) . '" : ( layer_type == "image" ? "' . esc_js( __( 'Picture', 'scroll-craft-wp' ) ) . '" : ( layer_type == "stat" ? "' . esc_js( __( 'Number', 'scroll-craft-wp' ) ) . '" : "' . esc_js( __( 'Paragraph', 'scroll-craft-wp' ) ) . '" ) ) ) ) }}}{{{ layer_hidden == "yes" ? " (' . esc_js( __( 'hidden', 'scroll-craft-wp' ) ) . ')" : "" }}}{{{ layer_together == "yes" ? " ↳" : "" }}} [{{{ appears_at && appears_at.size !== undefined ? appears_at.size : 5 }}}–{{{ disappears_at && disappears_at.size ? disappears_at.size : 100 }}}%]: {{{ layer_text }}}',
				'prevent_empty' => false,
				'default'       => array(
					array(
						'layer_type'     => 'heading',
						'layer_text'     => __( 'Tell your story as visitors scroll', 'scroll-craft-wp' ),
						'heading_level'  => '2',
						'effect_heading' => 'rise',
						'appears_at'     => self::pct( 5 ),
					),
					array(
						'layer_type'  => 'text',
						'layer_text'  => __( 'Add a short line that explains what you do. It fades in a moment after the headline.', 'scroll-craft-wp' ),
						'effect_text' => 'rise',
						'appears_at'  => self::pct( 25 ),
					),
				),
			)
		);

		$this->add_control(
			'section_label',
			array(
				'label'       => __( 'Name for screen readers (optional)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::TEXT,
				'placeholder' => __( 'For example: Our story', 'scroll-craft-wp' ),
				'dynamic'     => array( 'active' => false ),
				'ai'          => array( 'active' => false ),
				'separator'   => 'before',
			)
		);
		$this->end_controls_section();
	}

	/**
	 * Content tab: how long the section lasts.
	 */
	private function scroll_controls(): void {
		$this->start_controls_section( 'section_scroll', array( 'label' => __( 'Scrolling', 'scroll-craft-wp' ) ) );

		$this->add_responsive_control(
			'scroll_length',
			array(
				'label'       => __( 'Scroll length (screens)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::NUMBER,
				'min'         => 1.5,
				'max'         => 8,
				'step'        => 0.5,
				'default'     => 3,
				'devices'     => array( 'desktop', 'tablet', 'mobile' ),
				'description' => __( 'How many screens of scrolling the section lasts. Longer means a slower story. Tablet and mobile use the desktop number unless you set their own.', 'scroll-craft-wp' ),
			)
		);

		$this->add_control(
			'editor_animation',
			array(
				'label'        => __( 'Play the animation in this editor', 'scroll-craft-wp' ),
				'type'         => Controls_Manager::SWITCHER,
				'default'      => '',
				'label_on'     => __( 'Yes', 'scroll-craft-wp' ),
				'label_off'    => __( 'No', 'scroll-craft-wp' ),
				'return_value' => 'yes',
				'description'  => __( 'Off keeps the page easy to scroll and edit here: you see all the text laid out. Turn it on to scroll through the real animation. Visitors always see the animation. Only this editor preview is affected.', 'scroll-craft-wp' ),
			)
		);
		$this->end_controls_section();
	}

	/**
	 * Content tab: background colour, picture or video.
	 */
	private function background_controls(): void {
		$this->start_controls_section( 'section_background', array( 'label' => __( 'Background', 'scroll-craft-wp' ) ) );

		$this->add_control(
			'bg_type',
			array(
				'label'   => __( 'Background', 'scroll-craft-wp' ),
				'type'    => Controls_Manager::SELECT,
				'default' => 'color',
				'options' => array(
					'color' => __( 'Solid colour', 'scroll-craft-wp' ),
					'image' => __( 'Picture', 'scroll-craft-wp' ),
					'video' => __( 'Video (moves as you scroll)', 'scroll-craft-wp' ),
				),
			)
		);
		$this->add_control(
			'bg_image',
			array(
				'label'       => __( 'Choose image', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::MEDIA,
				'media_types' => array( 'image' ),
				'default'     => array( 'url' => '' ),
				'dynamic'     => array( 'active' => false ),
				'condition'   => array( 'bg_type' => 'image' ),
			)
		);
		$this->add_control(
			'bg_video',
			array(
				'label'       => __( 'Choose video', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::MEDIA,
				'media_types' => array( 'video' ),
				'default'     => array( 'url' => '' ),
				'dynamic'     => array( 'active' => false ),
				'description' => __( 'The video is scrubbed by scrolling, not played. Use MP4 (H.264), no sound, 5 to 15 seconds, about 1280 px wide, and a keyframe every 8 frames (ffmpeg: -g 8). A normal video seeks about eight times slower and feels choppy; the file size is almost the same. Set a cover picture below.', 'scroll-craft-wp' ),
				'condition'   => array( 'bg_type' => 'video' ),
			)
		);
		$this->add_control(
			'bg_video_help',
			array(
				'type'            => Controls_Manager::RAW_HTML,
				'raw'             => esc_html__( 'Not sure how your file was made? Re-encode it on your own computer with the helper in the plugin repository (tools/optimise-scroll-video.sh), or see docs/VIDEO-GUIDE.md. Scroll Craft never re-encodes or uploads your video.', 'scroll-craft-wp' ),
				'content_classes' => 'elementor-descriptor',
				'condition'       => array( 'bg_type' => 'video' ),
			)
		);
		$this->add_control(
			'bg_poster',
			array(
				'label'       => __( 'Cover image for the video', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::MEDIA,
				'media_types' => array( 'image' ),
				'default'     => array( 'url' => '' ),
				'dynamic'     => array( 'active' => false ),
				'description' => __( 'Shown while the video loads, when visitors prefer reduced motion, and if scripts are blocked.', 'scroll-craft-wp' ),
				'condition'   => array( 'bg_type' => 'video' ),
			)
		);
		$this->add_control(
			'bg_overlay',
			array(
				'label'       => __( 'Darken the background (%)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SLIDER,
				'size_units'  => array( '%' ),
				'range'       => self::pct_range( 0, 85 ),
				'default'     => self::pct( 35 ),
				'description' => __( 'Makes text easier to read on top of a picture or video.', 'scroll-craft-wp' ),
				'condition'   => array( 'bg_type' => array( 'image', 'video' ) ),
			)
		);
		$this->end_controls_section();
	}

	/**
	 * Style tab: colours, text, alignment.
	 */
	private function style_controls(): void {
		$this->start_controls_section(
			'style_colors',
			array(
				'label' => __( 'Colours', 'scroll-craft-wp' ),
				'tab'   => Controls_Manager::TAB_STYLE,
			)
		);
		$colors = array(
			'color_canvas' => array( __( 'Background colour', 'scroll-craft-wp' ), '#0b0c10' ),
			'color_ink'    => array( __( 'Text colour', 'scroll-craft-wp' ), '#f4f2ef' ),
			'color_accent' => array( __( 'Button and highlight colour', 'scroll-craft-wp' ), '#d8ff3e' ),
		);
		foreach ( $colors as $name => $def ) {
			$this->add_control(
				$name,
				array(
					'label'   => $def[0],
					'type'    => Controls_Manager::COLOR,
					'default' => $def[1],
					'alpha'   => false,
					// Global colours are offered: Elementor resolves the chosen global to its current hex value
					// before this widget reads the setting, so the scene still gets a plain colour.
					'global'  => array( 'active' => true ),
				)
			);
		}
		$this->end_controls_section();

		$this->start_controls_section(
			'style_layout',
			array(
				'label' => __( 'Text layout', 'scroll-craft-wp' ),
				'tab'   => Controls_Manager::TAB_STYLE,
			)
		);
		$this->add_responsive_control(
			'text_position',
			array(
				'label'   => __( 'Where the text sits (side)', 'scroll-craft-wp' ),
				'type'    => Controls_Manager::CHOOSE,
				'devices' => array( 'desktop', 'tablet', 'mobile' ),
				'default' => 'left',
				'toggle'  => false,
				'options' => array(
					'left'   => self::choice( __( 'Bottom left', 'scroll-craft-wp' ), 'eicon-h-align-left' ),
					'center' => self::choice( __( 'Centre', 'scroll-craft-wp' ), 'eicon-h-align-center' ),
					'right'  => self::choice( __( 'Bottom right', 'scroll-craft-wp' ), 'eicon-h-align-right' ),
				),
			)
		);
		$this->add_control(
			'type_scale',
			array(
				'label'       => __( 'Text size for the whole section (% of normal)', 'scroll-craft-wp' ),
				'type'        => Controls_Manager::SLIDER,
				'size_units'  => array( '%' ),
				'range'       => self::pct_range( 50, 160 ),
				'default'     => self::pct( 100 ),
				'description' => __( 'Scales every size in this section together and keeps the arrangement\'s own responsive sizes. Use the Headings and Paragraphs sections for exact sizes.', 'scroll-craft-wp' ),
			)
		);
		$this->add_responsive_control(
			'text_align',
			array(
				'label'     => __( 'Text alignment', 'scroll-craft-wp' ),
				'type'      => Controls_Manager::CHOOSE,
				'devices'   => array( 'desktop', 'tablet', 'mobile' ),
				'options'   => array(
					'left'   => self::choice( __( 'Left', 'scroll-craft-wp' ), 'eicon-text-align-left' ),
					'center' => self::choice( __( 'Centre', 'scroll-craft-wp' ), 'eicon-text-align-center' ),
					'right'  => self::choice( __( 'Right', 'scroll-craft-wp' ), 'eicon-text-align-right' ),
				),
				'selectors' => array(
					'{{WRAPPER}} .sc-copy'     => 'text-align: {{VALUE}};',
					'{{WRAPPER}} .sc-copy > *' => 'text-align: {{VALUE}};',
				),
			)
		);
		$this->add_responsive_control(
			'text_width',
			array(
				'label'      => __( 'Text block width', 'scroll-craft-wp' ),
				'type'       => Controls_Manager::SLIDER,
				'size_units' => array( '%', 'px', 'vw' ),
				'range'      => array(
					'%'  => array(
						'min' => 20,
						'max' => 100,
					),
					'px' => array(
						'min' => 200,
						'max' => 1400,
					),
					'vw' => array(
						'min' => 20,
						'max' => 100,
					),
				),
				'devices'    => array( 'desktop', 'tablet', 'mobile' ),
				'selectors'  => array( '{{WRAPPER}} .sc-copy' => 'max-width: {{SIZE}}{{UNIT}};' ),
			)
		);
		$this->end_controls_section();

		$this->start_controls_section(
			'style_headings',
			array(
				'label' => __( 'Headings', 'scroll-craft-wp' ),
				'tab'   => Controls_Manager::TAB_STYLE,
			)
		);
		$this->add_group_control(
			Group_Control_Typography::get_type(),
			array(
				'name'     => 'typo_heading',
				'selector' => '{{WRAPPER}} .sc-display',
			)
		);
		$this->end_controls_section();

		$this->start_controls_section(
			'style_text',
			array(
				'label' => __( 'Paragraphs', 'scroll-craft-wp' ),
				'tab'   => Controls_Manager::TAB_STYLE,
			)
		);
		$this->add_group_control(
			Group_Control_Typography::get_type(),
			array(
				'name'     => 'typo_text',
				'selector' => '{{WRAPPER}} .sc-body',
			)
		);
		$this->end_controls_section();

		$this->start_controls_section(
			'style_button',
			array(
				'label' => __( 'Buttons', 'scroll-craft-wp' ),
				'tab'   => Controls_Manager::TAB_STYLE,
			)
		);
		$this->add_group_control(
			Group_Control_Typography::get_type(),
			array(
				'name'     => 'typo_button',
				'selector' => '{{WRAPPER}} .scroll-craft__button',
			)
		);
		$this->end_controls_section();
	}

	/**
	 * Whether this request is the Elementor editor or its preview frame.
	 */
	private static function in_editor(): bool {
		$el = Elementor_Plugin::$instance;
		return $el->editor->is_edit_mode() || $el->preview->is_preview_mode();
	}

	/**
	 * The active kit's global colours as id => colour (system and custom). Empty when the kit is unavailable.
	 *
	 * @return array<string,string>
	 */
	private static function global_palette(): array {
		$kits = \Elementor\Plugin::$instance->kits_manager;
		// Older Elementor versions may not have a kits manager yet; the stub types it as always present.
		if ( ! is_object( $kits ) || ! method_exists( $kits, 'get_current_settings' ) ) { // @phpstan-ignore function.alreadyNarrowedType
			return array();
		}
		$palette = array();
		foreach ( array( 'system_colors', 'custom_colors' ) as $group ) {
			$rows = $kits->get_current_settings( $group );
			if ( ! is_array( $rows ) ) {
				continue;
			}
			foreach ( $rows as $row ) {
				if ( is_array( $row ) && isset( $row['_id'], $row['color'] ) && is_string( $row['_id'] ) && is_string( $row['color'] ) ) {
					$palette[ $row['_id'] ] = $row['color'];
				}
			}
		}
		return $palette;
	}

	/**
	 * Render on the server.
	 *
	 * @return void
	 */
	protected function render() {
		$settings = $this->get_settings_for_display();
		// Elementor does not resolve a chosen global colour for us (the reference stays in __globals__).
		$settings['__globals__'] = $this->get_settings( '__globals__' );
		$settings                = Elementor_Scene::resolve_global_colors( $settings, self::global_palette() );
		$built                   = Elementor_Scene::from_settings( $settings );
		$editor                  = self::in_editor();
		$notes                   = $built['notes'];
		$result                  = Scene::validate( $built['scene'] );

		if ( ! $result['ok'] ) {
			if ( $editor ) {
				$this->print_notes( array( __( 'This section cannot be shown yet. Add at least one text piece with some text.', 'scroll-craft-wp' ) ), true );
			}
			return;
		}

		if ( 0 === Renderer::visible_layers( $result['scene'] ) ) {
			if ( $editor ) {
				$this->print_notes( array( __( 'Every text piece is hidden, so visitors will see nothing. Show at least one piece.', 'scroll-craft-wp' ) ), true );
			}
			return;
		}

		Assets::enqueue();

		if ( $editor && $notes ) {
			$this->print_notes( $notes, false );
		}

		$widget_id                = $this->get_id();
		$el_id                    = 'scroll-craft-el-' . $widget_id;
		self::$used_ids[ $el_id ] = ( self::$used_ids[ $el_id ] ?? 0 ) + 1;
		if ( self::$used_ids[ $el_id ] > 1 ) {
			$el_id .= '-' . self::$used_ids[ $el_id ];
		}
		$spans = $built['spans'];
		$bp    = self::breakpoints();
		$live  = isset( $settings['editor_animation'] ) && 'yes' === $settings['editor_animation'];
		$map   = array();
		foreach ( $result['scene']['layers'] as $i => $scene_layer ) {
			if ( empty( $scene_layer['hidden'] ) && isset( $built['map'][ $i ] ) ) {
				$map[] = (int) $built['map'][ $i ];
			}
		}

		$html = Renderer::render(
			$result['scene'],
			new Media(),
			static function ( array $attrs ) use ( $el_id, $spans, $bp, $editor, $live, $map ): string {
				$attrs['id']     = $el_id;
				$attrs['class'] .= ' scroll-craft--elementor';
				if ( abs( $spans['tablet'] - $spans['desktop'] ) > 0.001 || abs( $spans['mobile'] - $spans['desktop'] ) > 0.001 ) {
					$attrs['data-sc-span-desktop'] = (string) $spans['desktop'];
					$attrs['data-sc-span-tablet']  = (string) $spans['tablet'];
					$attrs['data-sc-span-mobile']  = (string) $spans['mobile'];
					$attrs['data-sc-bp-tablet']    = (string) $bp['tablet'];
					$attrs['data-sc-bp-mobile']    = (string) $bp['mobile'];
				}
				if ( $editor ) {
					// In the editor the Elementor handler decides whether to animate.
					$attrs['data-sc-manual'] = '1';
					$attrs['data-sc-live']   = $live ? 'yes' : 'no';
					// Which Elementor list item each shown piece of text came from, so the canvas can edit it in place.
					$attrs['data-sc-map'] = implode( ',', $map );
				}
				$out = '';
				foreach ( $attrs as $name => $value ) {
					$out .= ' ' . $name . '="' . esc_attr( (string) $value ) . '"';
				}
				return ltrim( $out );
			}
		);
		// Renderer escapes every dynamic value at the point of output (see class-renderer.php).
		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	}

	/**
	 * Editor-only notes above the section.
	 *
	 * @param array<int,string> $notes Plain-language notes.
	 * @param bool              $error Whether this is an error (red) or a hint (yellow).
	 */
	private function print_notes( array $notes, bool $error ): void {
		echo '<div class="' . ( $error ? 'scroll-craft__error' : 'scroll-craft__notice scroll-craft__notice--static' ) . '" role="status"><ul style="margin:0;padding-left:1.2em">';
		foreach ( $notes as $n ) {
			echo '<li>' . esc_html( $n ) . '</li>';
		}
		echo '</ul></div>';
	}

	/**
	 * Tablet and mobile maximum widths from Elementor's breakpoint settings.
	 *
	 * @return array{tablet:int,mobile:int}
	 */
	private static function breakpoints(): array {
		$out = array(
			'tablet' => 1024,
			'mobile' => 767,
		);
		$bps = Elementor_Plugin::$instance->breakpoints;
		if ( $bps ) {
			$cfg = $bps->get_breakpoints_config();
			foreach ( array( 'tablet', 'mobile' ) as $k ) {
				// Elementor keys these 'tablet' and 'mobile'; some versions prefix them with 'viewport_'.
				foreach ( array( $k, 'viewport_' . $k ) as $key ) {
					if ( isset( $cfg[ $key ]['value'] ) && is_numeric( $cfg[ $key ]['value'] ) ) {
						$out[ $k ] = (int) $cfg[ $key ]['value'];
						break;
					}
				}
			}
		}
		return $out;
	}

	/**
	 * Live editor preview of the settings is rendered by PHP, not by a JS template,
	 * so the preview can never differ from the published page.
	 *
	 * @return void
	 */
	protected function content_template() {}
}
