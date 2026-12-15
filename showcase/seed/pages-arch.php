<?php
/**
 * Concept 2: architecture and interior design ("Atelier Nord", a fictional studio). A light, editorial palette.
 * Shows: layered parallax imagery, split-screen layouts, a horizontal project journey, a full-bleed iris reveal,
 * animated statistics, one-at-a-time statements and an animated call to action.
 */
$K = SCS::look( array( '#ecebe6', '#191919', '#b4532a' ), array( 'DM Serif Display', '400', 'DM Sans', '400', 'none', -1, 1.04 ) );

return array(
	'arch' => array(
		'title'  => 'Atelier Nord: Architecture and interiors',
		'slug'   => 'architecture',
		'parent' => 'sc-hub',
		'order'  => 2,
		'excerpt' => 'An architecture studio: layered parallax, split-screen layouts, a horizontal project journey and a full-bleed iris reveal.',
		'build'  => static function () use ( $K ) {
			$dark = array( 'color_canvas' => '#191919', 'color_ink' => '#ecebe6' );
			return array(
				// 1. Hero over a concrete facade.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 3,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'arch-concrete' ),
					'bg_overlay'    => SCS::pct( 18 ),
					'color_ink'     => '#ffffff',
					'text_position' => SCS::pos(),
					'section_label' => 'Atelier Nord',
				) ), array(
					SCS::h( 'Space is the only luxury.', 4, 88, array( 'effect' => 'kinetic', 'name' => 'Headline' ) ),
					SCS::p( 'Atelier Nord designs houses, libraries and rooms worth staying in.', 36, 88 ),
					SCS::btn( 'See selected work', '#work', 56, 92 ),
				) ) ) ),

				// Native band: studio statement.
				SCS::band( array( SCS::col( array(
					SCS::cell( array(
						SCS::heading( 'The studio', array( 'font' => 'DM Sans', 'size' => 13, 'weight' => '700', 'ls' => 4, 'transform' => 'uppercase', 'color' => '#b4532a' ) ),
						SCS::heading( 'We draw less, so each line has to earn its place.', array( 'font' => 'DM Serif Display', 'size' => 56, 'size_tablet' => 44, 'size_mobile' => 34, 'weight' => '400', 'color' => '#191919', 'lh' => 1.06 ) ),
					), 58, array( 'gap' => 18 ) ),
					SCS::cell( array(
						SCS::text( '<p>Atelier Nord is a twelve-person studio working between Copenhagen and Toronto. We take on a handful of commissions a year: private houses, a few civic buildings and the interiors that go inside them.</p><p>This page uses Scroll Craft for every moving part. The sections between the photographs are ordinary Elementor widgets.</p>', array( 'font' => 'DM Sans', 'size' => 17, 'color' => '#4a4a47' ) ),
					), 42, array( 'justify' => 'center' ) ),
				), 1180, array( 'row' => true, 'gap' => 64 ) ) ), array( 'bg' => '#ecebe6', 'pt' => 120, 'pb' => 110 ) ),

				// 2. Layered parallax: five photographs drift at different speeds.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'parallax',
					'scroll_length' => 5,
					'text_position' => SCS::pos(),
					'section_label' => 'Light, mass, silence',
				) ), array(
					SCS::pic( 'arch-sky', 'The sharp white edge of a building against a clear sky', 2, null, array( 'depth' => 34, 'effect' => 'reveal', 'dir' => 'up' ) ),
					SCS::pic( 'arch-passage', 'A white corridor opening onto a dark doorway', 8, null, array( 'depth' => -22, 'effect' => 'reveal', 'dir' => 'left' ) ),
					SCS::pic( 'arch-angles', 'Angular glass and steel facade catching the sun', 14, null, array( 'depth' => 52, 'effect' => 'reveal', 'dir' => 'right' ) ),
					SCS::pic( 'int-airy', 'A bright room with tall windows, sheer curtains and a leather chair', 20, null, array( 'depth' => -40, 'effect' => 'reveal', 'dir' => 'down' ) ),
					SCS::pic( 'arch-ceiling', 'A white vaulted ceiling with a long skylight', 26, null, array( 'depth' => 18, 'effect' => 'reveal', 'dir' => 'iris' ) ),
					SCS::h( 'Light. Mass. Silence.', 42, null, array( 'effect' => 'kinetic', 'name' => 'Title' ) ),
				) ) ) ),

				// 3. Split screen: a residence, picture wipes in from the left.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'split',
					'scroll_length' => 4,
					'section_label' => 'Hanover Residence',
				) ), array(
					SCS::pic( 'int-hanover', 'A timber-floored room with a yellow chair and a plant', 3, null, array( 'effect' => 'reveal', 'dir' => 'left', 'ease' => 'out' ), 'Hanover Residence, living room' ),
					SCS::h( 'A house that follows the sun.', 18, null, array( 'effect' => 'reveal' ) ),
					SCS::p( 'Every room in the Hanover Residence is placed to catch a particular hour. Breakfast faces east, the library holds the afternoon, and the long table sees the sunset.', 42 ),
					SCS::btn( 'Read the project', '#hanover', 66 ),
				) ) ) ),

				// 4. Horizontal journey: text and pictures as panels.
				SCS::full( array( SCS::sc( $K( 'md', $dark + array(
					'scene_layout'  => 'horizontal',
					'scroll_length' => 6,
					'section_label' => 'Selected work',
				) ), array(
					SCS::h( 'Selected work, 2019 to now.', 0 ),
					SCS::pic( 'arch-tower', 'A curved tower photographed from below', 0, null, array(), 'Civic Tower, Toronto' ),
					SCS::p( 'A tower that bends toward the park, so the street never loses its sky.', 0 ),
					SCS::pic( 'int-white', 'A white studio with a long table and blue sofa', 0, null, array(), 'Studio Loft, Copenhagen' ),
					SCS::p( 'Seven metres of table, one blue sofa, and nothing else you need.', 0 ),
					SCS::pic( 'int-sofa', 'A bright cozy interior with a grey sofa and tall windows', 0, null, array(), 'Maple Street Apartment' ),
					SCS::h( 'More soon.', 0 ),
				) ) ) ),

				// 5. Full-bleed picture reveal that opens from the middle.
				SCS::full( array( SCS::sc( $K( 'md', $dark + array(
					'scene_layout'  => 'reveal',
					'scroll_length' => 3.5,
					'section_label' => 'Meridian Library roof',
				) ), array(
					SCS::pic( 'arch-ceiling', 'A white vaulted ceiling with a long skylight', 2, null, array( 'effect' => 'reveal', 'dir' => 'iris', 'ease' => 'in-out' ), 'Meridian Library: the reading room roof' ),
				) ) ) ),

				// 6. Animated statistics on a dark ground.
				SCS::full( array( SCS::sc( $K( 'md', $dark + array(
					'scroll_length' => 3.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'arch-tower' ),
					'bg_overlay'    => SCS::pct( 72 ),
					'text_position' => 'left',
					'section_label' => 'The studio in numbers',
				) ), array(
					SCS::h( 'Twenty-eight years, in numbers.', 2, null ),
					SCS::stat( 'Buildings completed', 128, '', 16 ),
					SCS::stat( 'Countries', 14, '', 36 ),
					SCS::stat( 'Design awards', 31, '', 56 ),
					SCS::stat( 'Square metres built', 410000, '', 76 ),
				) ) ) ),

				// 7. One-at-a-time statements over a quiet interior.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'sequence',
					'scroll_length' => 5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'int-airy' ),
					'bg_overlay'    => SCS::pct( 48 ),
					'color_ink'     => '#ffffff',
					'section_label' => 'Our method',
				) ), array(
					SCS::h( 'We begin with the light.', 3, 32, array( 'effect' => 'rise' ) ),
					SCS::h( 'We borrow from the landscape.', 36, 64, array( 'effect' => 'rise' ) ),
					SCS::h( 'We end with the silence.', 68, null, array( 'effect' => 'rise' ) ),
				) ) ) ),

				// 8. Call to action.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'color_canvas'  => '#b4532a',
					'color_ink'     => '#fff6ee',
					'color_accent'  => '#191919',
					'text_position' => SCS::pos(),
					'section_label' => 'Start a conversation',
				) ), array(
					SCS::h( 'Have a site? Have an idea?', 6, null, array( 'effect' => 'reveal' ) ),
					SCS::btn( 'Book a studio visit', '#visit', 44 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::text( 'Atelier Nord is a fictional studio created to demonstrate the Scroll Craft plugin. Photographs are CC0 (see the showcase credits). Every animation here is a setting of the Scroll Craft Elementor widget; there is no custom code.', array( 'font' => 'DM Sans', 'size' => 13, 'color' => '#6b6b66', 'align' => 'center' ) ),
				), 780 ) ), array( 'bg' => '#ecebe6', 'pt' => 50, 'pb' => 60 ) ),
			);
		},
	),
);
