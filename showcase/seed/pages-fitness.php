<?php
/**
 * Concept 5: fitness and lifestyle ("Tempo", a fictional studio and club).
 * Shows: giant stacked type, a multi-stage sequence with different movements and easings, animated statistics,
 * a programme gallery, split-screen reveal and an animated call to action.
 */
$K = SCS::look( array( '#0e0e10', '#f6f3ec', '#ffd23f' ), array( 'Anton', '400', 'Barlow', '500', 'uppercase', 0.5, 1.0 ) );

return array(
	'fitness' => array(
		'title'  => 'Tempo: Fitness and lifestyle',
		'slug'   => 'fitness',
		'parent' => 'sc-hub',
		'order'  => 5,
		'excerpt' => 'A fitness club: stacked giant type, a multi-stage sequence with varied easing and entrances, statistics, programme gallery and split reveal.',
		'build'  => static function () use ( $K ) {
			return array(
				// 1. Hero.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 3,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'fit-gym' ),
					'bg_overlay'    => SCS::pct( 30 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Tempo',
				) ), array(
					SCS::h( 'Train like it matters.', 4, 88, array( 'effect' => 'kinetic', 'name' => 'Headline' ) ),
					SCS::p( 'Strength, flow and endurance in one membership. Find your tempo.', 36, 88 ),
					SCS::btn( 'Try a class free', '#trial', 56, 92 ),
				) ) ) ),

				// 2. Stacked giant words: each lands on its own beat.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'typographic',
					'scroll_length' => 4,
					'color_canvas'  => '#ffd23f',
					'color_ink'     => '#0e0e10',
					'color_accent'  => '#0e0e10',
					'text_position' => 'left',
					'section_label' => 'Breathe. Build. Beat.',
				) ), array(
					SCS::h( 'Breathe.', 3, null, array( 'effect' => 'reveal', 'ease' => 'out' ) ),
					SCS::h( 'Build.', 28, null, array( 'effect' => 'reveal', 'ease' => 'out' ) ),
					SCS::h( 'Beat.', 53, null, array( 'effect' => 'reveal', 'ease' => 'out' ) ),
				) ) ) ),

				// 3. Multi-stage sequence: every beat enters differently and eases differently.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scroll_length' => 7,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'fit-road' ),
					'bg_overlay'    => SCS::pct( 40 ),
					'text_position' => 'left',
					'text_width'    => SCS::size( 760 ),
					'section_label' => 'A session in four stages',
				) ), array(
					SCS::h( 'Warm up.', 2, 24, array( 'effect' => 'rise', 'fx' => 'fade', 'ease' => 'linear', 'name' => 'Stage 1' ) ),
					SCS::p( 'Ten easy minutes. Heart rate up, shoulders down.', 6, 24, array( 'fx' => 'fade', 'ease' => 'linear' ) ),
					SCS::h( 'Push.', 27, 50, array( 'effect' => 'rise', 'fx' => 'zoom', 'ease' => 'expo', 'name' => 'Stage 2' ) ),
					SCS::p( 'Intervals that make the hill feel small.', 31, 50, array( 'fx' => 'zoom', 'ease' => 'expo' ) ),
					SCS::h( 'Hold.', 53, 76, array( 'effect' => 'rise', 'fx' => 'slide-right', 'ease' => 'back', 'name' => 'Stage 3' ) ),
					SCS::p( 'Sixty seconds of stillness while everything burns.', 57, 76, array( 'fx' => 'slide-right', 'ease' => 'back' ) ),
					SCS::h( 'Release.', 79, null, array( 'effect' => 'kinetic', 'ease' => 'in-out', 'name' => 'Stage 4' ) ),
				) ) ) ),

				// 4. Statistics over a city-ride photograph.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scroll_length' => 3.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'fit-cyclists' ),
					'bg_overlay'    => SCS::pct( 58 ),
					'text_position' => 'left',
					'section_label' => 'Tempo in numbers',
				) ), array(
					SCS::h( 'Moving together.', 2, null ),
					SCS::stat( 'Members in 18 cities', 48000, '', 16 ),
					SCS::stat( 'Classes every week', 1200, '', 36 ),
					SCS::stat( 'Certified coaches', 210, '', 56 ),
					SCS::stat( 'Of members train 3 times a week', 81, '%', 76 ),
				) ) ) ),

				// 5. Programme gallery.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'gallery',
					'scroll_length' => 5.5,
					'color_canvas'  => '#141416',
					'section_label' => 'Programmes',
				) ), array(
					SCS::h( 'Find your programme.', 0 ),
					SCS::p( 'Scroll sideways. Five ways in.', 0 ),
					SCS::pic( 'fit-sunrise', 'A woman in a yoga pose in a meadow at sunrise', 0, null, array(), 'Sunrise Flow' ),
					SCS::pic( 'fit-cave', 'A silhouetted yoga pose in a cave opening at sunrise', 0, null, array(), 'Silent Sessions' ),
					SCS::pic( 'fit-mtb', 'A mountain biker riding a ridge at sunrise', 0, null, array(), 'Ridge Rides' ),
					SCS::pic( 'fit-cyclists', 'Three road cyclists racing through a city street', 0, null, array(), 'Tempo Road Club' ),
					SCS::pic( 'fit-salt', 'A yoga pose reflected in a mirror-flat salt lake at sunset', 0, null, array(), 'Sunset Stretch' ),
				) ) ) ),

				// 6. Split-screen reveal.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'split',
					'scroll_length' => 4,
					'color_canvas'  => '#ffd23f',
					'color_ink'     => '#0e0e10',
					'color_accent'  => '#0e0e10',
					'section_label' => 'Find your tempo',
				) ), array(
					SCS::pic( 'fit-beach', 'A woman practicing yoga on a rocky beach', 3, null, array( 'effect' => 'reveal', 'dir' => 'up', 'ease' => 'out' ), 'Beach flow, Saturdays' ),
					SCS::h( 'Everyone has a tempo.', 18, null, array( 'effect' => 'reveal' ) ),
					SCS::p( 'Slow and deep, or fast and loud. We will help you find the rhythm you can keep for years.', 42 ),
					SCS::btn( 'Book your first class', '#trial', 66 ),
				) ) ) ),

				// 7. Call to action.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'fit-mtb' ),
					'bg_overlay'    => SCS::pct( 48 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Join Tempo',
				) ), array(
					SCS::h( 'Your first week is free.', 6, null, array( 'effect' => 'kinetic' ) ),
					SCS::btn( 'Start moving', '#trial', 44 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::text( 'Tempo is a fictional club created to demonstrate the Scroll Craft plugin. Photographs are CC0 (see the showcase credits). There is no custom code on this page.', array( 'font' => 'Barlow', 'size' => 14, 'color' => '#86847d', 'align' => 'center' ) ),
				), 780 ) ), array( 'bg' => '#0e0e10', 'pt' => 50, 'pb' => 60 ) ),
			);
		},
	),
);
