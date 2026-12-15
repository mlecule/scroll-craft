<?php
/**
 * The shared Plugin Lab site: home, the Plugins index and the Scroll Craft hub.
 * Elementor Free native widgets for the structure; Scroll Craft widget settings for the moving parts.
 */
$K = SCS::look( array( '#0e1116', '#f6f4ef', '#d8ff3e' ), array( 'Space Grotesk', '600', 'Inter', '400', 'none', -1.5, 1.04 ) );

// A card: picture on top, title, line of text, link.
$card = static function ( string $img, string $title, string $text, string $url, string $tag, array $o = array() ): array {
	$dark = ! empty( $o['dark'] );
	$ink  = $dark ? '#f6f4ef' : '#0e1116';
	return SCS::cell( array(
		SCS::image( $img, array( 'radius' => 4, 'link' => $url ) ),
		SCS::heading( $tag, array( 'font' => 'Inter', 'size' => 12, 'weight' => '600', 'ls' => 2.5, 'transform' => 'uppercase', 'color' => $dark ? '#d8ff3e' : '#6a7a00' ) ),
		SCS::heading( $title, array( 'font' => 'Space Grotesk', 'size' => 26, 'weight' => '600', 'color' => $ink, 'lh' => 1.15, 'tag' => 'h3' ) ),
		SCS::text( $text, array( 'font' => 'Inter', 'size' => 16, 'color' => $dark ? '#aeb4bd' : '#4a5058' ) ),
	), $o['w'] ?? 31.5, array( 'gap' => 12, 'w_t' => 48 ) );
};
$soon = static function ( string $name, string $text ) {
	return SCS::cell( array(
		SCS::heading( 'Coming to the lab', array( 'font' => 'Inter', 'size' => 12, 'weight' => '600', 'ls' => 2.5, 'transform' => 'uppercase', 'color' => '#8a919b' ) ),
		SCS::heading( $name, array( 'font' => 'Space Grotesk', 'size' => 26, 'weight' => '600', 'color' => '#f6f4ef', 'lh' => 1.15, 'tag' => 'h3' ) ),
		SCS::text( $text, array( 'font' => 'Inter', 'size' => 16, 'color' => '#8a919b' ) ),
	), 22, array( 'gap' => 12, 'w_t' => 48, 'bg' => '#161a21', 'pad' => 28 ) );
};

return array(
	'home' => array(
		'title'  => 'Plugin Lab',
		'slug'   => 'plugin-lab',
		'order'  => 0,
		'excerpt' => 'A working demonstration site for our WordPress plugins.',
		'build'  => static function () use ( $K, $card, $soon ) {
			$base = home_url( '/plugins/scroll-craft/' );
			return array(
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 4,
					'bg_type'       => 'video',
					'bg_video'      => SCS::m( 'video-auto' ),
					'bg_poster'     => SCS::m( 'video-auto-poster' ),
					'bg_overlay'    => SCS::pct( 48 ),
					'text_position' => SCS::pos(),
					'section_label' => 'Plugin Lab',
				) ), array(
					SCS::h( 'Plugins, in motion.', 4, 90, array( 'effect' => 'kinetic', 'name' => 'Headline' ) ),
					SCS::p( 'A working demonstration site for our WordPress plugins. Scroll to see what they do.', 34, 90 ),
					SCS::btn( 'Explore Scroll Craft', $base, 54, 95 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::heading( 'The plugins', array( 'font' => 'Inter', 'size' => 13, 'weight' => '600', 'ls' => 4, 'transform' => 'uppercase', 'color' => '#6a7a00' ) ),
					SCS::heading( 'One lab. Every plugin, shown properly.', array( 'font' => 'Space Grotesk', 'size' => 54, 'size_tablet' => 44, 'size_mobile' => 34, 'weight' => '600', 'color' => '#0e1116', 'lh' => 1.05, 'ls' => -1.5 ) ),
					SCS::spacer( 18 ),
					SCS::col( array(
						$card( 'adv-summit', 'Scroll Craft', 'Scroll-driven storytelling for Elementor and the block editor. Six full concept sites are live now.', $base, 'Live demos', array( 'w' => 27 ) ),
						$soon( 'WP Author Studio', 'Tools for authors and publishers. Its showcase will live here.' ),
						$soon( 'SliderStudio', 'Sliders and galleries. Showcase to follow.' ),
						$soon( 'Site Essentials', 'The basics every site needs. Showcase to follow.' ),
					), 1180, array( 'row' => true, 'gap' => 20, 'tablet_row' => 'row' ) ),
				), 1180, array( 'gap' => 14 ) ) ), array( 'bg' => '#f6f4ef', 'pt' => 120, 'pb' => 110 ) ),

				SCS::band( array( SCS::col( array(
					SCS::heading( 'Scroll Craft showcase', array( 'font' => 'Inter', 'size' => 13, 'weight' => '600', 'ls' => 4, 'transform' => 'uppercase', 'color' => '#d8ff3e' ) ),
					SCS::heading( 'Six brands. Six stories. One plugin.', array( 'font' => 'Space Grotesk', 'size' => 54, 'size_tablet' => 44, 'size_mobile' => 34, 'weight' => '600', 'color' => '#f6f4ef', 'lh' => 1.05, 'ls' => -1.5 ) ),
					SCS::spacer( 18 ),
					SCS::col( array(
						$card( 'auto-hero', 'Aurelio', 'Luxury automotive: scroll-controlled video, statistics, picture reveal.', $base . 'automotive/', 'Automotive', array( 'dark' => true ) ),
						$card( 'arch-concrete', 'Atelier Nord', 'Architecture and interiors: layered parallax, iris reveal, horizontal journey.', $base . 'architecture/', 'Architecture', array( 'dark' => true ) ),
						$card( 'adv-ridge', 'Northbound', 'Outdoor adventure: pinned storytelling and landscape parallax.', $base . 'adventure/', 'Adventure', array( 'dark' => true ) ),
						$card( 'tech-black', 'Halden Audio', 'Premium technology: product showcase and giant type.', $base . 'technology/', 'Technology', array( 'dark' => true ) ),
						$card( 'fit-salt', 'Tempo', 'Fitness and lifestyle: stacked type and a multi-stage sequence.', $base . 'fitness/', 'Fitness', array( 'dark' => true ) ),
						$card( 'hotel-infinity', 'Casa Lumina', 'High-end hospitality: video hero and an iris reveal.', $base . 'hospitality/', 'Hospitality', array( 'dark' => true ) ),
					), 1180, array( 'row' => true, 'gap' => 30, 'tablet_row' => 'row' ) ),
				), 1180, array( 'gap' => 14 ) ) ), array( 'bg' => '#0e1116', 'pt' => 120, 'pb' => 120 ) ),

				SCS::full( array( SCS::sc( $K( 'md', array(
					'scroll_length' => 3.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'arch-sky' ),
					'bg_overlay'    => SCS::pct( 55 ),
					'text_position' => 'left',
					'color_ink'     => '#ffffff',
					'section_label' => 'The lab in numbers',
				) ), array(
					SCS::h( 'Built to be judged.', 2, null ),
					SCS::stat( 'Concept websites', 6, '', 16 ),
					SCS::stat( 'Animated scenes', 53, '', 38 ),
					SCS::stat( 'Lines of custom JavaScript', 0, '', 60 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::cell( array(
						SCS::heading( 'Real tools', array( 'font' => 'Space Grotesk', 'size' => 24, 'weight' => '600', 'color' => '#0e1116', 'tag' => 'h3' ) ),
						SCS::text( 'Every page is a normal Elementor Free page on the Hello Elementor theme. There is nothing here a customer could not build.', array( 'font' => 'Inter', 'size' => 16, 'color' => '#4a5058' ) ),
					), 31.5, array( 'gap' => 10 ) ),
					SCS::cell( array(
						SCS::heading( 'Real settings', array( 'font' => 'Space Grotesk', 'size' => 24, 'weight' => '600', 'color' => '#0e1116', 'tag' => 'h3' ) ),
						SCS::text( 'Every animation is a setting of the plugin: a layout, a timeline of pieces, a background. No custom scripts, no extra animation libraries.', array( 'font' => 'Inter', 'size' => 16, 'color' => '#4a5058' ) ),
					), 31.5, array( 'gap' => 10 ) ),
					SCS::cell( array(
						SCS::heading( 'Safe to explore', array( 'font' => 'Space Grotesk', 'size' => 24, 'weight' => '600', 'color' => '#0e1116', 'tag' => 'h3' ) ),
						SCS::text( 'A local lab with fictional brands, original and CC0 imagery, and no real customer data.', array( 'font' => 'Inter', 'size' => 16, 'color' => '#4a5058' ) ),
					), 31.5, array( 'gap' => 10 ) ),
				), 1180, array( 'row' => true, 'gap' => 30, 'tablet_row' => 'row' ) ) ), array( 'bg' => '#f6f4ef', 'pt' => 100, 'pb' => 100 ) ),

				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'adv-peyto' ),
					'bg_overlay'    => SCS::pct( 40 ),
					'text_position' => SCS::pos(),
					'color_ink'     => '#ffffff',
					'section_label' => 'See Scroll Craft in action',
				) ), array(
					SCS::h( 'See it move.', 6, null, array( 'effect' => 'reveal' ) ),
					SCS::btn( 'Open the Scroll Craft showcase', $base, 40 ),
				) ) ) ),
			);
		},
	),

	'plugins' => array(
		'title'  => 'Plugins',
		'slug'   => 'plugins',
		'order'  => 1,
		'excerpt' => 'All plugins demonstrated in the lab.',
		'build'  => static function () use ( $card, $soon ) {
			$base = home_url( '/plugins/scroll-craft/' );
			return array(
				SCS::band( array( SCS::col( array(
					SCS::heading( 'Plugins', array( 'font' => 'Inter', 'size' => 13, 'weight' => '600', 'ls' => 4, 'transform' => 'uppercase', 'color' => '#6a7a00' ) ),
					SCS::heading( 'Every plugin in the lab.', array( 'font' => 'Space Grotesk', 'size' => 64, 'size_tablet' => 50, 'size_mobile' => 38, 'weight' => '600', 'color' => '#0e1116', 'lh' => 1.03, 'ls' => -2 ) ),
					SCS::text( 'Each plugin gets its own section with realistic demonstration pages instead of technical test fixtures. New plugins are added as a new child page here and a new menu entry; see the lab documentation.', array( 'font' => 'Inter', 'size' => 19, 'color' => '#4a5058' ) ),
					SCS::spacer( 30 ),
					SCS::col( array(
						$card( 'adv-summit', 'Scroll Craft', 'Scroll-driven storytelling for Elementor and the block editor.', $base, 'Live demos', array( 'w' => 27 ) ),
						$soon( 'WP Author Studio', 'Showcase pending.' ),
						$soon( 'SliderStudio', 'Showcase pending.' ),
						$soon( 'Site Essentials', 'Showcase pending.' ),
					), 1180, array( 'row' => true, 'gap' => 20, 'tablet_row' => 'row' ) ),
				), 1180, array( 'gap' => 16 ) ) ), array( 'bg' => '#f6f4ef', 'pt' => 130, 'pb' => 140, 'minh' => 70 ) ),
			);
		},
	),

	'sc-hub' => array(
		'title'  => 'Scroll Craft',
		'slug'   => 'scroll-craft',
		'parent' => 'plugins',
		'order'  => 1,
		'excerpt' => 'Scroll Craft showcase: six concept sites built only with the plugin.',
		'build'  => static function () use ( $K, $card ) {
			$base = home_url( '/plugins/scroll-craft/' );
			$eff  = static function ( string $name, string $where ) {
				return SCS::cell( array(
					SCS::heading( $name, array( 'font' => 'Space Grotesk', 'size' => 20, 'weight' => '600', 'color' => '#0e1116', 'tag' => 'h3', 'lh' => 1.2 ) ),
					SCS::text( $where, array( 'font' => 'Inter', 'size' => 15, 'color' => '#4a5058', 'lh' => 1.6 ) ),
				), 48.5, array( 'gap' => 6, 'w_t' => 100, 'bg' => '#ffffff', 'pad' => 22 ) );
			};
			$a = static fn( string $slug, string $label ) => '<a href="' . esc_url( home_url( '/plugins/scroll-craft/' . $slug . '/' ) ) . '">' . esc_html( $label ) . '</a>';
			return array(
				SCS::full( array( SCS::sc( $K( 'xl', array(
					'scene_layout'  => 'hero',
					'scroll_length' => 3,
					'bg_type'       => 'image',
					'bg_image'      => SCS::m( 'adv-ridge' ),
					'bg_overlay'    => SCS::pct( 40 ),
					'text_position' => SCS::pos(),
					'color_ink'     => '#ffffff',
					'section_label' => 'Scroll Craft showcase',
				) ), array(
					SCS::h( 'Scroll Craft.', 4, 88, array( 'effect' => 'kinetic', 'name' => 'Title' ) ),
					SCS::p( 'Scroll-driven storytelling for WordPress. Six concept sites, built only with the plugin.', 34, 88 ),
					SCS::btn( 'See the concepts', '#concepts', 54, 92 ),
				) ) ) ),

				SCS::band( array( SCS::col( array(
					SCS::heading( 'Concepts', array( 'font' => 'Inter', 'size' => 13, 'weight' => '600', 'ls' => 4, 'transform' => 'uppercase', 'color' => '#6a7a00' ) ),
					SCS::heading( 'Pick a brand. Scroll.', array( 'font' => 'Space Grotesk', 'size' => 56, 'size_tablet' => 46, 'size_mobile' => 34, 'weight' => '600', 'color' => '#0e1116', 'lh' => 1.05, 'ls' => -1.5 ) ),
					SCS::text( 'Each concept is a complete page with seven to nine independent Scroll Craft sections and a little ordinary Elementor between them. Every brand is fictional.', array( 'font' => 'Inter', 'size' => 18, 'color' => '#4a5058' ) ),
					SCS::spacer( 22 ),
					SCS::col( array(
						$card( 'auto-hero', 'Aurelio: luxury automotive', 'Video that scrubs with your scroll, animated statistics, a picture reveal, a horizontal detail gallery.', $base . 'automotive/', 'Automotive' ),
						$card( 'arch-concrete', 'Atelier Nord: architecture and interiors', 'Five-layer parallax, split screens, a horizontal project journey, an iris reveal.', $base . 'architecture/', 'Architecture' ),
						$card( 'adv-ridge', 'Northbound: outdoor adventure', 'A scroll-controlled video hero, pinned nine-day storytelling, landscape parallax.', $base . 'adventure/', 'Adventure' ),
						$card( 'tech-black', 'Halden Audio: premium technology', 'A product showcase, giant type, a three-mode sequence, a colourway gallery.', $base . 'technology/', 'Technology' ),
						$card( 'fit-salt', 'Tempo: fitness and lifestyle', 'Stacked giant words and a four-stage sequence with varied easing and entrances.', $base . 'fitness/', 'Fitness' ),
						$card( 'hotel-infinity', 'Casa Lumina: high-end hospitality', 'A video hero, an iris reveal, pool parallax and a three-part day.', $base . 'hospitality/', 'Hospitality' ),
					), 1180, array( 'row' => true, 'gap' => 30, 'tablet_row' => 'row' ) ),
				), 1180, array( 'gap' => 14 ) ) ), array( 'bg' => '#f6f4ef', 'pt' => 120, 'pb' => 110 ) ),

				SCS::band( array( SCS::col( array(
					SCS::heading( 'Where to see each effect', array( 'font' => 'Space Grotesk', 'size' => 44, 'size_tablet' => 38, 'size_mobile' => 30, 'weight' => '600', 'color' => '#0e1116', 'lh' => 1.08, 'ls' => -1 ) ),
					SCS::spacer( 14 ),
					SCS::col( array(
						$eff( 'Cinematic hero banners', $a( 'automotive', 'Aurelio' ) . ', ' . $a( 'architecture', 'Atelier Nord' ) . ', ' . $a( 'technology', 'Halden' ) . ', ' . $a( 'fitness', 'Tempo' ) . ', plus the Northbound and Casa Lumina video heroes.' ),
						$eff( 'Scroll-controlled video', $a( 'automotive', 'Aurelio' ) . ' (the second section), ' . $a( 'adventure', 'Northbound' ) . ' and ' . $a( 'hospitality', 'Casa Lumina' ) . ' (their heroes).' ),
						$eff( 'Layered parallax imagery', $a( 'architecture', 'Atelier Nord' ) . ', ' . $a( 'adventure', 'Northbound' ) . ' and ' . $a( 'hospitality', 'Casa Lumina' ) . ': five pictures at different depths.' ),
						$eff( 'Horizontal scrolling galleries', $a( 'automotive', 'Aurelio' ) . ', ' . $a( 'adventure', 'Northbound' ) . ', ' . $a( 'technology', 'Halden' ) . ', ' . $a( 'fitness', 'Tempo' ) . ', ' . $a( 'hospitality', 'Casa Lumina' ) . '; a horizontal journey in ' . $a( 'architecture', 'Atelier Nord' ) . '.' ),
						$eff( 'Animated typography', 'Word-by-word, wipe and rise headlines on every page; giant type in ' . $a( 'automotive', 'Aurelio' ) . ', ' . $a( 'adventure', 'Northbound' ) . ', ' . $a( 'technology', 'Halden' ) . ' and ' . $a( 'fitness', 'Tempo' ) . '.' ),
						$eff( 'Pinned storytelling', $a( 'adventure', 'Northbound' ) . ': nine days on one pinned screen. ' . $a( 'fitness', 'Tempo' ) . ': a four-stage session.' ),
						$eff( 'Product showcase', $a( 'technology', 'Halden One' ) . ': a picture with features appearing around it.' ),
						$eff( 'Animated statistics', 'Counting numbers on ' . $a( 'automotive', 'Aurelio' ) . ', ' . $a( 'architecture', 'Atelier Nord' ) . ', ' . $a( 'adventure', 'Northbound' ) . ', ' . $a( 'technology', 'Halden' ) . ', ' . $a( 'fitness', 'Tempo' ) . ' and ' . $a( 'hospitality', 'Casa Lumina' ) . '.' ),
						$eff( 'Split-screen layouts', 'Every page has one: picture on one side, story on the other.' ),
						$eff( 'Image and video reveals', 'Wipe, iris and directional reveals in ' . $a( 'architecture', 'Atelier Nord' ) . ', ' . $a( 'hospitality', 'Casa Lumina' ) . ' and ' . $a( 'technology', 'Halden' ) . '.' ),
						$eff( 'Multi-stage sequences', $a( 'fitness', 'Tempo' ) . ': each stage has its own entrance and easing. One-at-a-time statements on four pages.' ),
						$eff( 'Animated calls to action', 'The last Scroll Craft section on every page.' ),
						$eff( 'Many independent animations on one page', 'Every concept page has seven to nine separate sections, each with its own timeline and length.' ),
					), 1180, array( 'row' => true, 'gap' => 16, 'tablet_row' => 'row' ) ),
				), 1180, array( 'gap' => 8 ) ) ), array( 'bg' => '#e9e6dd', 'pt' => 100, 'pb' => 100 ) ),

				SCS::full( array( SCS::sc( $K( 'lg', array(
					'scene_layout'  => 'cta',
					'scroll_length' => 2.5,
					'color_canvas'  => '#d8ff3e',
					'color_ink'     => '#0e1116',
					'color_accent'  => '#0e1116',
					'text_position' => SCS::pos(),
					'section_label' => 'Start with Aurelio',
				) ), array(
					SCS::h( 'Start with a brand you like.', 6, null, array( 'effect' => 'reveal' ) ),
					SCS::btn( 'Open Aurelio', $base . 'automotive/', 40 ),
				) ) ) ),
			);
		},
	),
	'about' => array(
		'title'  => 'About the lab',
		'slug'   => 'about',
		'order'  => 9,
		'excerpt' => 'What this site is, how it is built and where the imagery comes from.',
		'build'  => static function () {
			$t = static fn( string $html ) => SCS::text( $html, array( 'font' => 'Inter', 'size' => 18, 'color' => '#2d3239' ) );
			return array( SCS::band( array( SCS::col( array(
				SCS::heading( 'About the lab', array( 'font' => 'Inter', 'size' => 13, 'weight' => '600', 'ls' => 4, 'transform' => 'uppercase', 'color' => '#6a7a00' ) ),
				SCS::heading( 'A shop window for plugins that are still being built.', array( 'font' => 'Space Grotesk', 'size' => 54, 'size_tablet' => 44, 'size_mobile' => 34, 'weight' => '600', 'color' => '#0e1116', 'lh' => 1.05, 'ls' => -1.5 ) ),
				$t( '<p>This is a local WordPress site used to judge our plugins the way a customer would: as real pages, in a real theme, in a real browser. It is not public and it is not a client site.</p>' ),
				SCS::heading( 'How it is built', array( 'font' => 'Space Grotesk', 'size' => 28, 'weight' => '600', 'color' => '#0e1116', 'tag' => 'h3' ) ),
				$t( '<p>Hello Elementor and Elementor Free, nothing else. Every animation is a setting of the Scroll Craft Elementor widget: a layout, a timeline of pieces, a background. There is no custom JavaScript, no animation library and no other animation plugin. The only custom CSS styles this header and footer.</p>' ),
				SCS::heading( 'Brands and imagery', array( 'font' => 'Space Grotesk', 'size' => 28, 'weight' => '600', 'color' => '#0e1116', 'tag' => 'h3' ) ),
				$t( '<p>Aurelio, Atelier Nord, Northbound, Halden Audio, Tempo and Casa Lumina are fictional. Photographs are CC0 or public domain images from Wikimedia Commons; the scroll videos are original, assembled from those photographs. No assets were bought. Full credits are kept with the showcase source files.</p>' ),
				SCS::heading( 'Adding another plugin', array( 'font' => 'Space Grotesk', 'size' => 28, 'weight' => '600', 'color' => '#0e1116', 'tag' => 'h3' ) ),
				$t( '<p>Create a page under Plugins for the new plugin, give it concept pages as children, and add them to the Plugin Lab navigation menu. The regression fixtures for each plugin stay where they are, outside the navigation.</p>' ),
			), 820, array( 'gap' => 18 ) ) ), array( 'bg' => '#f6f4ef', 'pt' => 130, 'pb' => 140, 'minh' => 70 ) ) );
		},
	),
);
