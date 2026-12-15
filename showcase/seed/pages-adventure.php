<?php
/**
 * Concept 3: outdoor adventure ("Northbound Expeditions", a fictional guide company).
 * Shows: a hero over scroll-controlled video, pinned storytelling with timed beats, layered landscape parallax,
 * animated statistics, a horizontal expedition gallery, giant type and an animated call to action.
 */
$K = SCS::look( array( '#0c1512', '#f4efe6', '#ff6a2b' ), array( 'Oswald', '600', 'Source Sans 3', '400', 'uppercase', 1, 1.02 ) );

return array(
	'adventure' => array(
		'title'  => 'Northbound: Outdoor adventure',
		'slug'   => 'adventure',
		'parent' => 'sc-hub',
		'order'  => 3,
		'excerpt' => 'A mountain guiding company: scroll-controlled video hero, pinned storytelling, landscape parallax, statistics and an expedition gallery.',
		'build'  => static function () use ( $K ) {
			return array(
				// 1. Hero on a scroll-controlled video: the ascent plays as you scroll.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 6,
					'bg_type'       => 'video',
					'bg_video'      => SCS::m( 'video-summit' ),
					'bg_poster'     => SCS::m( 'video-summit-poster' ),
					'bg_overlay'    => SCS::pct( 30 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Northbound Expeditions',
				) ), array(
					SCS::h( 'Above the cloud line.', 3, 60, array( 'effect' => 'kinetic', 'name' => 'Headline' ) ),
					SCS::p( 'Guided ascents in the Alps, the Rockies and the Dolomites. Small groups. Real summits.', 22, 60 ),
					SCS::h( 'Keep climbing.', 66, null, array( 'effect' => 'rise', 'name' => 'Second line' ) ),
				) ) ) ),

				// Native band: what we do.
				SCS::band( array( SCS::col( array(
					SCS::cell( array(
						SCS::heading( 'Since 2008', array( 'font' => 'Oswald', 'size' => 14, 'weight' => '500', 'ls' => 4, 'transform' => 'uppercase', 'color' => '#ff6a2b' ) ),
						SCS::heading( 'Eighteen seasons. Six guides to a group of twelve, never more.', array( 'font' => 'Oswald', 'size' => 52, 'size_tablet' => 42, 'size_mobile' => 32, 'weight' => '600', 'transform' => 'uppercase', 'color' => '#f4efe6', 'lh' => 1.05 ) ),
					), 60, array( 'gap' => 18 ) ),
					SCS::cell( array(
						SCS::text( '<p>Northbound guides climb for a living and teach for a reason. Every expedition is led by certified mountain guides and sized so nobody is ever just following the person in front.</p>', array( 'font' => 'Source Sans 3', 'size' => 18, 'color' => '#b9c2bb' ) ),
					), 40, array( 'justify' => 'center' ) ),
				), 1180, array( 'row' => true, 'gap' => 56 ) ) ), array( 'bg' => '#0c1512', 'pt' => 110, 'pb' => 100 ) ),

				// 2. Pinned storytelling: nine days compressed into one pinned screen, each beat timed on the scroll.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scroll_length' => 8,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'adv-sunrise' ),
					'bg_overlay'    => SCS::pct( 38 ),
					'text_position' => 'left',
					'text_width'    => SCS::size( 780 ),
					'section_label' => 'Nine days on the Haute Route',
				) ), array(
					SCS::h( 'Day 1. The trailhead.', 2, 24, array( 'effect' => 'reveal', 'name' => 'Day 1' ) ),
					SCS::p( 'Boots laced at 4 a.m. The valley is still asleep.', 6, 24 ),
					SCS::h( 'Day 4. The col.', 28, 52, array( 'effect' => 'reveal', 'name' => 'Day 4' ) ),
					SCS::p( 'Three hours of switchbacks to a gap in the ridge and the first sight of the glacier.', 32, 52 ),
					SCS::h( 'Day 7. The ridge.', 56, 80, array( 'effect' => 'reveal', 'name' => 'Day 7' ) ),
					SCS::p( 'Crampons on. Roped up. One step, one breath, one step.', 60, 80 ),
					SCS::h( 'Day 9. The summit.', 84, null, array( 'effect' => 'kinetic', 'name' => 'Day 9' ) ),
				) ) ) ),

				// 3. Layered landscape parallax.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'parallax',
					'scroll_length' => 5,
					'color_canvas'  => '#0c1512',
					'text_position' => SCS::pos(),
					'section_label' => 'Five ranges, one summer',
				) ), array(
					SCS::pic( 'adv-peyto', 'A turquoise glacial lake below snowy peaks at sunrise', 2, null, array( 'depth' => 30, 'effect' => 'reveal', 'dir' => 'up' ) ),
					SCS::pic( 'adv-sunset', 'Mountain ridges glowing orange at sunset', 8, null, array( 'depth' => -26, 'effect' => 'reveal', 'dir' => 'left' ) ),
					SCS::pic( 'adv-icy', 'Icy mountain peaks under a pale sky', 14, null, array( 'depth' => 50, 'effect' => 'reveal', 'dir' => 'right' ) ),
					SCS::pic( 'adv-dolomites', 'Pale limestone peaks of the Dolomites in morning mist', 20, null, array( 'depth' => -44, 'effect' => 'reveal', 'dir' => 'down' ) ),
					SCS::pic( 'adv-fog', 'A mountain peak breaking through white fog', 26, null, array( 'depth' => 16, 'effect' => 'reveal', 'dir' => 'iris' ) ),
					SCS::h( 'Five ranges. One summer.', 42, null, array( 'effect' => 'kinetic' ) ),
				) ) ) ),

				// 4. Statistics over a summit photograph.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scroll_length' => 3.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'adv-summit' ),
					'bg_overlay'    => SCS::pct( 52 ),
					'text_position' => 'left',
					'section_label' => 'Eighteen seasons in numbers',
				) ), array(
					SCS::h( 'Eighteen seasons.', 2, null ),
					SCS::stat( 'Summits reached with guests', 1840, '', 16 ),
					SCS::stat( 'Metres climbed, all trips', 312000, '', 38 ),
					SCS::stat( 'Certified mountain guides', 36, '', 58 ),
					SCS::stat( 'Of guests who come back', 74, '%', 78 ),
				) ) ) ),

				// 5. Horizontal gallery of expeditions.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'gallery',
					'scroll_length' => 5.5,
					'color_canvas'  => '#101c18',
					'section_label' => '2027 expeditions',
				) ), array(
					SCS::h( '2027 expeditions.', 0 ),
					SCS::p( 'Scroll sideways through next season.', 0 ),
					SCS::pic( 'adv-ridge', 'A hiker on a golden mountain ridge at sunrise', 0, null, array(), 'Bernese Ridge. 7 days.' ),
					SCS::pic( 'adv-silhouette', 'A silhouette of a person looking out over layered mountains', 0, null, array(), 'Rocky Mountain Traverse. 9 days.' ),
					SCS::pic( 'adv-snow', 'A lone hiker crossing a snowy mountain ridge', 0, null, array(), 'Glacier Skills Week. 5 days.' ),
					SCS::pic( 'adv-tall', 'Two hikers on a mountain path above the clouds', 0, null, array(), 'Dolomites Via Ferrata. 6 days.' ),
					SCS::pic( 'adv-peyto', 'A turquoise glacial lake below snowy peaks at sunrise', 0, null, array(), 'Icefields Parkway. 8 days.' ),
				) ) ) ),

				// 6. Giant type.
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'typographic',
					'scroll_length' => 3.5,
					'color_canvas'  => '#ff6a2b',
					'color_ink'     => '#0c1512',
					'color_accent'  => '#0c1512',
					'text_position' => 'left',
					'section_label' => 'Wild is closer than you think',
				) ), array(
					SCS::h( 'Wild is closer.', 4, null, array( 'effect' => 'kinetic' ) ),
					SCS::p( 'Three hours from the airport. A world away from everything else.', 44 ),
				) ) ) ),

				// 7. Split: a guide.
				SCS::full( array( SCS::sc( $K( 'md', array(
					'scene_layout'  => 'split',
					'scroll_length' => 4,
					'section_label' => 'Our guides',
				) ), array(
					SCS::pic( 'adv-silhouette', 'A silhouette of a person looking out over layered mountains', 3, null, array( 'effect' => 'reveal', 'dir' => 'iris' ), 'Guide Marta Keller, 412 summits' ),
					SCS::h( 'Guides who have done it four hundred times.', 18, null, array( 'effect' => 'reveal' ) ),
					SCS::p( 'Marta has stood on the Matterhorn 211 times. She still checks the weather twice and your harness three times.', 42 ),
				) ) ) ),

				// 8. Call to action over a sunset ridge.
				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'adv-sunset' ),
					'bg_overlay'    => SCS::pct( 45 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Book a summit',
				) ), array(
					SCS::h( 'Your summit season starts here.', 6, null, array( 'effect' => 'rise' ) ),
					SCS::btn( 'See 2027 expeditions', '#expeditions', 40 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::text( 'Northbound Expeditions is a fictional company created to demonstrate the Scroll Craft plugin. Photographs are CC0 (see the showcase credits); the climbing video is original and assembled from those photographs. There is no custom code on this page.', array( 'font' => 'Source Sans 3', 'size' => 14, 'color' => '#7d8a82', 'align' => 'center' ) ),
				), 780 ) ), array( 'bg' => '#0c1512', 'pt' => 50, 'pb' => 60 ) ),
			);
		},
	),
);
