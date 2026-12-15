<?php
/**
 * Concept 6: high-end hospitality ("Casa Lumina", a fictional resort).
 * Shows: a hero on scroll-controlled video, an iris picture reveal, layered parallax, a split-screen salon,
 * a day-in-three-parts sequence, statistics, a gallery and an animated call to action.
 */
$K = SCS::look( array( '#14110f', '#f6efe4', '#e0b87a' ), array( 'Playfair Display', '400', 'Jost', '400', 'none', -0.5, 1.06 ) );

return array(
	'hotel' => array(
		'title'  => 'Casa Lumina: High-end hospitality',
		'slug'   => 'hospitality',
		'parent' => 'sc-hub',
		'order'  => 6,
		'excerpt' => 'A boutique resort: scroll-controlled video hero, iris picture reveal, layered parallax, a three-part day, statistics and a gallery.',
		'build'  => static function () use ( $K ) {
			return array(
				// 1. Hero on scroll-controlled video.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 6,
					'bg_type'       => 'video',
					'bg_video'      => SCS::m( 'video-resort' ),
					'bg_poster'     => SCS::m( 'video-resort-poster' ),
					'bg_overlay'    => SCS::pct( 28 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Casa Lumina',
				) ), array(
					SCS::h( 'Where the day slows down.', 3, 58, array( 'effect' => 'kinetic', 'name' => 'Headline' ) ),
					SCS::p( 'Forty-two suites above a quiet bay. No schedule. No hurry.', 20, 58 ),
					SCS::btn( 'Check availability', '#stay', 36, 58 ),
					SCS::h( 'Arrive. Exhale.', 66, null, array( 'effect' => 'rise', 'name' => 'Second line' ) ),
				) ) ) ),

				// Native band: welcome.
				SCS::band( array( SCS::col( array(
					SCS::cell( array(
						SCS::heading( 'Welcome', array( 'font' => 'Jost', 'size' => 13, 'weight' => '500', 'ls' => 5, 'transform' => 'uppercase', 'color' => '#e0b87a' ) ),
						SCS::heading( 'A resort that remembers how you take your coffee.', array( 'font' => 'Playfair Display', 'size' => 50, 'size_tablet' => 42, 'size_mobile' => 33, 'weight' => '400', 'color' => '#f6efe4', 'lh' => 1.1 ) ),
					), 58, array( 'gap' => 18 ) ),
					SCS::cell( array(
						SCS::text( '<p>Casa Lumina has forty-two suites, seven pools and a staff who outnumber the guests. Mornings start slowly, afternoons are for the water, and dinner is whenever you are hungry.</p>', array( 'font' => 'Jost', 'size' => 18, 'color' => '#cdbfa8' ) ),
					), 42, array( 'justify' => 'center' ) ),
				), 1180, array( 'row' => true, 'gap' => 60 ) ) ), array( 'bg' => '#14110f', 'pt' => 120, 'pb' => 100 ) ),

				// 2. Iris reveal: the infinity pool opens from the middle.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'reveal',
					'scroll_length' => 4,
					'section_label' => 'The infinity pool',
				) ), array(
					SCS::pic( 'hotel-meditate', 'A guest at the edge of an infinity pool looking over forest', 2, null, array( 'effect' => 'reveal', 'dir' => 'iris', 'ease' => 'in-out' ), 'The infinity pool, 6 a.m.' ),
				) ) ) ),

				// 3. Layered pool parallax.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'parallax',
					'scroll_length' => 5,
					'text_position' => SCS::pos(),
					'section_label' => 'Seven pools',
				) ), array(
					SCS::pic( 'hotel-palms', 'A resort pool at dusk lit under tall palm trees', 2, null, array( 'depth' => 30, 'effect' => 'reveal', 'dir' => 'up' ) ),
					SCS::pic( 'hotel-sea', 'An infinity pool built into the edge of the sea', 8, null, array( 'depth' => -24, 'effect' => 'reveal', 'dir' => 'left' ) ),
					SCS::pic( 'hotel-deck', 'An aerial view of a pool deck with sun loungers', 14, null, array( 'depth' => 50, 'effect' => 'reveal', 'dir' => 'right' ) ),
					SCS::pic( 'hotel-dusk', 'A swimmer in a calm pool at dusk', 20, null, array( 'depth' => -42, 'effect' => 'reveal', 'dir' => 'down' ) ),
					SCS::pic( 'hotel-mountain', 'A quiet mountain pool house in green hills', 26, null, array( 'depth' => 16, 'effect' => 'reveal', 'dir' => 'iris' ) ),
					SCS::h( 'Seven pools. No hurry.', 42, null, array( 'effect' => 'kinetic' ) ),
				) ) ) ),

				// 4. Split-screen: the salon.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'split',
					'scroll_length' => 4,
					'color_canvas'  => '#1c1713',
					'section_label' => 'The Salon',
				) ), array(
					SCS::pic( 'hotel-chandelier', 'A warm interior with a chandelier, art and flowers', 3, null, array( 'effect' => 'reveal', 'dir' => 'right', 'ease' => 'out' ), 'The Salon, open from four' ),
					SCS::h( 'Every evening begins in the Salon.', 18, null, array( 'effect' => 'reveal' ) ),
					SCS::p( 'Candlelight, a piano nobody is paid to play, and the first drink of the evening on the house.', 42 ),
					SCS::btn( 'Reserve a table', '#dine', 66 ),
				) ) ) ),

				// 5. A day in three parts.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'sequence',
					'scroll_length' => 5.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'hotel-sunset' ),
					'bg_overlay'    => SCS::pct( 42 ),
					'section_label' => 'A day at Casa Lumina',
				) ), array(
					SCS::h( 'Morning: coffee on the terrace.', 3, 32, array( 'effect' => 'rise' ) ),
					SCS::h( 'Afternoon: the water.', 36, 64, array( 'effect' => 'rise' ) ),
					SCS::h( 'Evening: dinner, eventually.', 68, null, array( 'effect' => 'rise' ) ),
				) ) ) ),

				// 6. Statistics.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scroll_length' => 3.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'hotel-infinity' ),
					'bg_overlay'    => SCS::pct( 56 ),
					'text_position' => 'left',
					'section_label' => 'Casa Lumina in numbers',
				) ), array(
					SCS::h( 'Rather small, on purpose.', 2, null ),
					SCS::stat( 'Suites', 42, '', 16 ),
					SCS::stat( 'Pools', 7, '', 36 ),
					SCS::stat( 'Hours of sunshine a year', 3100, '', 56 ),
					SCS::stat( 'Of guests return within two years', 87, '%', 76 ),
				) ) ) ),

				// 7. Gallery.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'gallery',
					'scroll_length' => 5,
					'color_canvas'  => '#17130f',
					'section_label' => 'Around the resort',
				) ), array(
					SCS::h( 'Around the resort.', 0 ),
					SCS::p( 'A slow walk, sideways.', 0 ),
					SCS::pic( 'hotel-hall', 'A grand empty hotel hall with tall windows', 0, null, array(), 'The Great Hall' ),
					SCS::pic( 'hotel-bar', 'Cocktails on a restaurant table', 0, null, array(), 'The Terrace Bar' ),
					SCS::pic( 'hotel-sunset', 'A beach resort pool and palms silhouetted at sunset', 0, null, array(), 'The Sunset Pool' ),
					SCS::pic( 'hotel-sea', 'An infinity pool built into the edge of the sea', 0, null, array(), 'The Sea Pool' ),
				) ) ) ),

				// 8. Call to action.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'hotel-infinity' ),
					'bg_overlay'    => SCS::pct( 45 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Reserve your stay',
				) ), array(
					SCS::h( 'Your suite is waiting.', 6, null, array( 'effect' => 'rise' ) ),
					SCS::btn( 'Reserve your stay', '#stay', 40 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::text( 'Casa Lumina is a fictional resort created to demonstrate the Scroll Craft plugin. Photographs are CC0 (see the showcase credits); the video is original and assembled from those photographs. There is no custom code on this page.', array( 'font' => 'Jost', 'size' => 14, 'color' => '#8c8070', 'align' => 'center' ) ),
				), 780 ) ), array( 'bg' => '#14110f', 'pt' => 50, 'pb' => 60 ) ),
			);
		},
	),
);
