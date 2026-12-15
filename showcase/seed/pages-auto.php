<?php
/**
 * Concept 1: luxury automotive ("Aurelio", a fictional marque).
 * Shows: cinematic hero, scroll-controlled video, animated statistics, split-screen picture reveal, horizontal detail gallery,
 * product showcase, giant type and an animated call to action, all as Scroll Craft widget settings.
 */
$K = SCS::look( array( '#09090a', '#f2ede4', '#c8a45d' ), array( 'Cormorant Garamond', '500', 'Montserrat', '400', 'none', -1, 1.0 ) );

return array(
	'auto' => array(
		'title'  => 'Aurelio: Luxury automotive',
		'slug'   => 'automotive',
		'parent' => 'sc-hub',
		'order'  => 1,
		'excerpt' => 'A luxury grand-touring marque: scroll-controlled video, animated statistics, picture reveal, horizontal detail gallery and giant type.',
		'build'  => static function () use ( $K ) {
			$gold = '#c8a45d';
			return array(
				// 1. Cinematic hero: picture background, headline arrives word by word.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 3,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'auto-hero' ),
					'bg_overlay'    => SCS::pct( 42 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Aurelio Gran Turismo',
				) ), array(
					SCS::h( 'The art of arrival.', 4, 88, array( 'effect' => 'kinetic', 'name' => 'Headline' ) ),
					SCS::p( 'Aurelio Gran Turismo. Hand-built in Modena. Limited to 640.', 34, 88, array( 'name' => 'Sub-line' ) ),
					SCS::btn( 'Reserve your allocation', '#reserve', 52, 92, array( 'name' => 'Reserve button' ) ),
				) ) ) ),

				// Native band: brand statement (plain Elementor widgets, no animation).
				SCS::band( array( SCS::col( array(
					SCS::cell( array(
						SCS::heading( 'Since 1961', array( 'font' => 'Montserrat', 'size' => 13, 'weight' => '600', 'ls' => 4, 'transform' => 'uppercase', 'color' => $gold ) ),
						SCS::heading( 'Three people. One drawing. Sixty years of patience.', array( 'font' => 'Cormorant Garamond', 'size' => 54, 'size_tablet' => 44, 'size_mobile' => 34, 'weight' => '500', 'color' => '#f2ede4', 'lh' => 1.05 ) ),
					), 55, array( 'gap' => 18 ) ),
					SCS::cell( array(
						SCS::text( '<p>Every Aurelio begins as a single pencil line and ends, eighteen months later, in the hands of the person who asked for it. We build fewer than seven hundred cars a year, because that is as many as we can build properly.</p><p>Scroll down. This page is a demonstration of what a motion-led brand story looks like when it is assembled from Scroll Craft sections alone.</p>', array( 'font' => 'Montserrat', 'size' => 17, 'weight' => '300', 'color' => '#c9c3b8' ) ),
					), 45, array( 'justify' => 'center' ) ),
				), 1180, array( 'row' => true, 'gap' => 56 ) ) ), array( 'bg' => '#09090a', 'pt' => 120, 'pb' => 120 ) ),

				// 2. Scroll-controlled video: the clip plays forwards and backwards with the scroll.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scroll_length' => 5,
					'bg_type'       => 'video',
					'bg_video'      => SCS::m( 'video-auto' ),
					'bg_poster'     => SCS::m( 'video-auto-poster' ),
					'bg_overlay'    => SCS::pct( 28 ),
					'text_position' => 'left',
					'text_width'    => SCS::size( 720 ),
					'section_label' => 'Engineered to be felt',
				) ), array(
					SCS::h( 'Engineered to be felt.', 3, 33, array( 'effect' => 'reveal', 'name' => 'Beat 1' ) ),
					SCS::p( 'From first light to the last mile, every surface is shaped by the air that meets it.', 8, 33, array( 'name' => 'Beat 1 copy' ) ),
					SCS::h( 'Pure momentum.', 38, 68, array( 'effect' => 'kinetic', 'name' => 'Beat 2' ) ),
					SCS::p( 'A 4.0 litre twin-turbo V8 that answers before you finish the thought.', 43, 68, array( 'name' => 'Beat 2 copy' ) ),
					SCS::h( 'Never loud. Always there.', 72, null, array( 'effect' => 'rise', 'name' => 'Beat 3' ) ),
				) ) ) ),

				// 3. Animated statistics over a night photograph.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scroll_length' => 3.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'auto-streaks' ),
					'bg_overlay'    => SCS::pct( 55 ),
					'text_position' => 'left',
					'text_vpos'     => 'middle',
					'stats_layout'  => 'grid',
					'stats_cols'    => 2,
					'section_label' => 'By the numbers',
				) ), array(
					SCS::h( 'By the numbers.', 2, null, array( 'name' => 'Title' ) ),
					SCS::stat( 'Top speed, km/h', 340, '', 14, null, array( 'name' => 'Speed' ) ),
					SCS::stat( 'Horsepower', 802, ' hp', 34, null, array( 'name' => 'Power' ) ),
					SCS::stat( 'Cars built each year', 640, '', 54, null, array( 'name' => 'Units' ) ),
					SCS::stat( 'Hours of hand finishing', 2400, '+', 74, null, array( 'name' => 'Hours' ) ),
				) ) ) ),

				// 4. Split screen: a picture wipes in beside the story.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'split',
					'scroll_length' => 4,
					'color_canvas'  => '#111112',
					'split_picture' => SCS::pct( 56 ),
					'media_ratio'   => '3:4',
					'section_label' => 'The cabin',
				) ), array(
					SCS::pic( 'auto-cabin', 'The leather cockpit and steering wheel of a classic grand tourer', 3, null, array( 'effect' => 'reveal', 'dir' => 'right', 'ease' => 'out' ), 'Hand-stitched in Connolly leather' ),
					SCS::h( 'A cabin carved from silence.', 18, null, array( 'effect' => 'kinetic' ) ),
					SCS::p( 'Aluminium, open-pore walnut and leather from a single herd. Nothing in here is there for show, and everything is beautiful to touch.', 42 ),
					SCS::btn( 'Explore the interior', '#interior', 66 ),
				) ) ) ),

				// 5. Horizontal detail gallery.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'gallery',
					'scroll_length' => 5,
					'color_canvas'  => '#09090a',
					'media_ratio'   => '4:3',
					'section_label' => 'Details',
				) ), array(
					SCS::h( 'In the details.', 0 ),
					SCS::p( 'Keep scrolling. The gallery travels sideways.', 0 ),
					SCS::pic( 'auto-wheel', 'Close view of a pearl-white sports car wheel with yellow brake caliper', 0, null, array(), 'Forged centre-lock wheels' ),
					SCS::pic( 'auto-grille', 'The chrome grille of a vintage British sports car', 0, null, array(), 'The grille, 1961 and today' ),
					SCS::pic( 'auto-classic', 'A pale blue classic roadster seen from the front, headlights glowing', 0, null, array(), 'Heritage Edition in Ice Blue' ),
					SCS::pic( 'auto-garage', 'A silver performance car in a dark showroom', 0, null, array(), 'Collection day, Modena' ),
					SCS::pic( 'auto-white', 'A white and red race car inside a dark garage', 0, null, array(), 'Corsa: the track-only edition' ),
				) ) ) ),

				// 6. Sequence: three short statements, one at a time, over a photograph.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'sequence',
					'scroll_length' => 5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'auto-white' ),
					'bg_overlay'    => SCS::pct( 50 ),
					'section_label' => 'How an Aurelio is made',
				) ), array(
					SCS::h( 'Drawn by hand.', 3, 32, array( 'effect' => 'reveal', 'name' => 'Step 1' ) ),
					SCS::adv( SCS::p( 'One pencil line, eighteen months before delivery.', 6, 32, array( 'name' => 'Step 1 note' ) ), array( 'layer_advanced' => 'yes', 'layer_together' => 'yes' ) ),
					SCS::h( 'Built by twelve.', 36, 64, array( 'effect' => 'reveal', 'name' => 'Step 2' ) ),
					SCS::h( 'Delivered by you.', 68, null, array( 'effect' => 'reveal', 'name' => 'Step 3' ) ),
				) ) ) ),

				// 7. Giant type.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'typographic',
					'scroll_length' => 3,
					'color_canvas'  => '#c8a45d',
					'color_ink'     => '#09090a',
					'color_accent'  => '#09090a',
					'text_position' => 'left',
					'section_label' => 'Speed is a feeling',
				) ), array(
					SCS::h( 'Speed is not a number.', 4, null, array( 'effect' => 'kinetic' ) ),
					SCS::p( 'It is what happens to your shoulders when the road opens up.', 45 ),
				) ) ) ),

				// 8. Animated call to action.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'auto-grille' ),
					'bg_overlay'    => SCS::pct( 62 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Reserve',
				) ), array(
					SCS::h( 'Your allocation is waiting.', 6, null, array( 'effect' => 'rise' ) ),
					SCS::p( 'Allocations for the 2027 build year close on 31 March.', 36 ),
					SCS::btn( 'Reserve your Aurelio', '#reserve', 58 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::text( 'Aurelio is a fictional marque created to demonstrate the Scroll Craft plugin. Photographs: CC0 (see the showcase credits). Every animation on this page is a setting of the Scroll Craft Elementor widget; there is no custom code.', array( 'font' => 'Montserrat', 'size' => 13, 'weight' => '300', 'color' => '#8c867b', 'align' => 'center' ) ),
				), 780 ) ), array( 'bg' => '#09090a', 'pt' => 50, 'pb' => 60 ) ),
			);
		},
	),
);
