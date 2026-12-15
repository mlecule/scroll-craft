<?php
/**
 * Concept 4: premium technology product ("Halden One" headphones by Halden Audio, fictional).
 * Shows: a product-showcase layout, giant type, one-at-a-time modes, split-screen reveal, a full-bleed wipe,
 * animated statistics, a colourway gallery and a light-on-dark switch of palette within one page.
 */
$K = SCS::look( array( '#0a0a0c', '#f5f5f2', '#5ad1ff' ), array( 'Sora', '600', 'Manrope', '400', 'none', -1.5, 1.04 ) );

return array(
	'tech' => array(
		'title'  => 'Halden Audio: Premium technology',
		'slug'   => 'technology',
		'parent' => 'sc-hub',
		'order'  => 4,
		'excerpt' => 'A premium audio product launch: product showcase, giant type, mode sequence, split-screen reveal, statistics and a colourway gallery.',
		'build'  => static function () use ( $K ) {
			$light = array( 'color_canvas' => '#f3f3ef', 'color_ink' => '#0a0a0c', 'color_accent' => '#0a0a0c' );
			return array(
				// 1. Hero.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 3,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'tech-black' ),
					'bg_overlay'    => SCS::pct( 25 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Halden One',
				) ), array(
					SCS::h( 'Hear everything.', 4, 88, array( 'effect' => 'kinetic', 'name' => 'Headline' ) ),
					SCS::p( 'Halden One. Wireless headphones with sixty hours of battery, and a silence you can hear.', 34, 88 ),
					SCS::btn( 'Pre-order from $349', '#preorder', 56, 92 ),
				) ) ) ),

				// 2. Product showcase.
				SCS::full( array( SCS::sc( $K( 'sm', array(
					'scene_layout'  => 'product',
					'scroll_length' => 5,
					'color_canvas'  => '#0a0a0c',
					'section_label' => 'Inside Halden One',
				) ), array(
					SCS::pic( 'tech-black', 'Black over-ear headphones floating on a dark background', 0, null, array( 'scale' => 104, 'ease' => 'in-out' ) ),
					SCS::h( '40 mm beryllium drivers', 12, null, array( 'name' => 'Drivers' ) ),
					SCS::p( 'Light, stiff and fast, so cymbals shimmer instead of hiss.', 12 ),
					SCS::h( 'Adaptive noise cancelling', 36, null, array( 'name' => 'ANC' ) ),
					SCS::p( 'Eight microphones listen to the room a thousand times a second.', 36 ),
					SCS::h( 'Sixty-hour battery', 60, null, array( 'name' => 'Battery' ) ),
					SCS::p( 'A week of commutes on one charge. Five minutes buys five hours.', 60 ),
				) ) ) ),

				// 3. Giant type on a light panel: the palette flips mid-page.
				SCS::full( array( SCS::sc( $K( 'xl', $light + array(
					'scene_layout'  => 'typographic',
					'scroll_length' => 3,
					'text_position' => 'left',
					'section_label' => 'Sixty hours',
				) ), array(
					SCS::h( '60 hours.', 4, null, array( 'effect' => 'kinetic' ) ),
					SCS::p( 'One charge. Every commute for a week.', 45 ),
				) ) ) ),

				// 4. Modes, one at a time over a macro photograph.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'sequence',
					'scroll_length' => 5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'tech-macro' ),
					'bg_overlay'    => SCS::pct( 52 ),
					'section_label' => 'Three listening modes',
				) ), array(
					SCS::h( 'Focus.', 3, 32, array( 'effect' => 'kinetic' ) ),
					SCS::h( 'Flow.', 36, 64, array( 'effect' => 'kinetic' ) ),
					SCS::h( 'Free.', 68, null, array( 'effect' => 'kinetic' ) ),
				) ) ) ),

				// 5. Split screen: made to be held.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'split',
					'scroll_length' => 4,
					'color_canvas'  => '#101013',
					'section_label' => 'Made to be held',
				) ), array(
					SCS::pic( 'tech-hand', 'A hand holding a pair of open-back headphones', 3, null, array( 'effect' => 'reveal', 'dir' => 'iris', 'ease' => 'out' ), 'Machined aluminium, 250 g' ),
					SCS::h( 'Made to be held.', 18, null, array( 'effect' => 'rise' ) ),
					SCS::p( 'Aluminium arms, memory-foam cushions and a headband that spreads 250 grams like they are nothing at all.', 42 ),
				) ) ) ),

				// 6. Full-bleed picture reveal, wiping in from the left.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'reveal',
					'scroll_length' => 3.5,
					'color_canvas'  => '#0a0a0c',
					'section_label' => 'Brushed by hand',
				) ), array(
					SCS::pic( 'tech-lee', 'Silver and tan headphones in shallow focus', 2, null, array( 'effect' => 'reveal', 'dir' => 'left', 'ease' => 'in-out' ), 'Every cup is brushed by hand' ),
				) ) ) ),

				// 7. Statistics.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scroll_length' => 3.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'tech-wood' ),
					'bg_overlay'    => SCS::pct( 62 ),
					'text_position' => 'left',
					'text_vpos'     => 'middle',
					'stats_layout'  => 'row',
					'section_label' => 'Specifications',
				) ), array(
					SCS::h( 'The numbers.', 2, null ),
					SCS::stat( 'Hours of battery', 60, '', 16 ),
					SCS::stat( 'Millimetre beryllium drivers', 40, '', 36 ),
					SCS::stat( 'Decibels of noise removed', 38, ' dB', 56 ),
					SCS::stat( 'Grams on your head', 250, ' g', 76 ),
				) ) ) ),

				// 8. Colourway gallery.
				SCS::full( array( SCS::sc( $K( 'md', $light + array(
					'scene_layout'  => 'gallery',
					'scroll_length' => 5,
					'section_label' => 'Colourways',
				) ), array(
					SCS::h( 'Pick your finish.', 0 ),
					SCS::p( 'Four colourways. One sound.', 0 ),
					SCS::pic( 'tech-alphacolor', 'Silver headphones on a warm blurred table', 0, null, array(), 'Graphite' ),
					SCS::pic( 'tech-brown', 'Brown leather headphones resting on a loudspeaker', 0, null, array(), 'Walnut' ),
					SCS::pic( 'tech-cream', 'Cream headphones on soft white linen', 0, null, array(), 'Pearl' ),
					SCS::pic( 'tech-ipad', 'Brown headphones beside a tablet on a wooden table', 0, null, array(), 'Cognac' ),
				) ) ) ),

				// 9. Call to action.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'tech-cream' ),
					'bg_overlay'    => SCS::pct( 8 ),
					'color_canvas'  => '#f3f3ef',
					'color_ink'     => '#0a0a0c',
					'color_accent'  => '#0a0a0c',
					'text_position' => SCS::pos(),
					'section_label' => 'Pre-order',
				) ), array(
					SCS::h( 'Listen differently.', 6, null, array( 'effect' => 'reveal' ) ),
					SCS::btn( 'Pre-order Halden One', '#preorder', 40 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::text( 'Halden Audio and the Halden One are fictional, created to demonstrate the Scroll Craft plugin. Prices and specifications are invented. Photographs are CC0 (see the showcase credits). There is no custom code on this page.', array( 'font' => 'Manrope', 'size' => 13, 'color' => '#8a8a86', 'align' => 'center' ) ),
				), 780 ) ), array( 'bg' => '#f3f3ef', 'pt' => 50, 'pb' => 60 ) ),
			);
		},
	),
);
