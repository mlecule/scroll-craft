/**
 * Scroll Craft Section: editor script.
 *
 * Plain JavaScript on purpose (no build step, no npm dependencies): it only uses
 * the packages WordPress already provides on `wp`. The block is dynamic: save()
 * returns null and the front end is rendered by PHP from the validated scene.
 *
 * The preview in the editor is STATIC. It shows the layers with a slider to scrub
 * through them, but it never loads the animation engine.
 */
( function ( wp ) {
	'use strict';

	var el = wp.element.createElement;
	var Fragment = wp.element.Fragment;
	var __ = wp.i18n.__;
	var sprintf = wp.i18n.sprintf;
	var registerBlockType = wp.blocks.registerBlockType;
	var be = wp.blockEditor;
	var c = wp.components;
	var useSelect = wp.data.useSelect;

	var MAX_LAYERS = 12;
	var MARKUP = /<\s*\/?\s*[a-zA-Z!?]/;

	function clone( o ) {
		return JSON.parse( JSON.stringify( o ) );
	}
	function clamp( n, a, b ) {
		return Math.min( b, Math.max( a, n ) );
	}
	function pad( n ) {
		return Math.round( n * 100 ) / 100;
	}
	function autoFrom( i ) {
		return Math.min( Math.round( ( 0.05 + i * 0.15 ) * 10000 ) / 10000, 0.9 );
	}
	function layerFrom( l, i ) {
		return typeof l.from === 'number' ? l.from : autoFrom( i );
	}

	/** Opacity of a layer at preview position p (0..1), approximating the engine. */
	function visibility( l, i, p ) {
		var from = layerFrom( l, i );
		var inn = clamp( ( p - from ) / 0.12, 0, 1 );
		if ( typeof l.to === 'number' ) {
			return Math.min( inn, clamp( ( l.to - p ) / 0.12, 0, 1 ) );
		}
		return inn;
	}

	function MediaPicker( props ) {
		var media = useSelect(
			function ( select ) {
				return props.value ? select( 'core' ).getMedia( props.value ) : null;
			},
			[ props.value ]
		);
		var label = props.value
			? ( media && media.title && media.title.rendered ) || sprintf( /* translators: %d: attachment ID */ __( 'File #%d', 'scroll-craft-wp' ), props.value )
			: __( 'Nothing chosen', 'scroll-craft-wp' );
		return el(
			'div',
			{ style: { marginBottom: '12px' } },
			el( 'p', { style: { margin: '0 0 4px', fontWeight: 600 } }, props.label ),
			el( 'p', { style: { margin: '0 0 6px', fontSize: '12px' } }, label ),
			el(
				be.MediaUploadCheck,
				null,
				el( be.MediaUpload, {
					allowedTypes: props.allowedTypes,
					value: props.value,
					onSelect: function ( m ) {
						props.onChange( m && m.id ? m.id : undefined );
					},
					render: function ( r ) {
						return el(
							c.Button,
							{ variant: 'secondary', onClick: r.open, style: { marginRight: '8px' } },
							props.value ? __( 'Replace', 'scroll-craft-wp' ) : __( 'Choose from Media Library', 'scroll-craft-wp' )
						);
					},
				} )
			),
			props.value
				? el( c.Button, { variant: 'tertiary', isDestructive: true, onClick: function () { props.onChange( undefined ); } }, __( 'Remove', 'scroll-craft-wp' ) )
				: null
		);
	}

	function Preview( props ) {
		var scene = props.scene;
		var bg = scene.background || { type: 'color' };
		var palette = scene.palette || {};
		var pos = props.position;
		var imageId = bg.type === 'image' ? bg.image : bg.type === 'video' ? bg.poster : null;
		var media = useSelect(
			function ( select ) {
				return imageId ? select( 'core' ).getMedia( imageId ) : null;
			},
			[ imageId ]
		);
		var style = {
			'--sc-canvas': palette.canvas || '#0b0c10',
			'--sc-ink': palette.ink || '#f4f2ef',
			'--sc-accent': palette.accent || '#d8ff3e',
		};
		var align = scene.align === 'center' ? 'is-center' : scene.align === 'right' ? 'is-right' : '';
		var overlay = typeof bg.overlay === 'number' ? bg.overlay : 0.35;
		var layers = ( scene.layers || [] ).map( function ( l, i ) {
			var s = { opacity: Math.max( 0.12, visibility( l, i, pos ) ) };
			if ( l.type === 'heading' ) {
				return el( 'h' + ( l.level || 2 ), { key: i, style: s }, l.text );
			}
			if ( l.type === 'button' ) {
				return el( 'span', { key: i, className: 'scroll-craft-editor__button', style: s }, l.text );
			}
			return el( 'p', { key: i, style: s }, l.text );
		} );
		return el(
			'div',
			{ className: 'scroll-craft-editor', style: style },
			media && media.source_url ? el( 'img', { className: 'scroll-craft-editor__bg', src: media.source_url, alt: '' } ) : null,
			media && media.source_url ? el( 'div', { className: 'scroll-craft-editor__shade', style: { opacity: overlay } } ) : null,
			el( 'span', { className: 'scroll-craft-editor__badge' }, __( 'Static preview. The animation plays on the published page.', 'scroll-craft-wp' ) ),
			el( 'div', { className: 'scroll-craft-editor__copy ' + align }, layers )
		);
	}

	function summary( l ) {
		var t = typeof l.text === 'string' ? l.text.trim() : '';
		var kind = l.type === 'heading' ? __( 'Heading', 'scroll-craft-wp' ) : l.type === 'button' ? __( 'Button', 'scroll-craft-wp' ) : __( 'Paragraph', 'scroll-craft-wp' );
		if ( t === '' ) { return kind + ' (' + __( 'empty', 'scroll-craft-wp' ) + ')'; }
		return kind + ' “' + ( t.length > 22 ? t.slice( 0, 22 ) + '…' : t ) + '”';
	}

	function LayerEditor( props ) {
		var l = props.layer;
		var i = props.index;
		var set = function ( patch ) {
			props.onChange( Object.assign( {}, l, patch ) );
		};
		var empty = typeof l.text === 'string' && l.text.trim() === '';
			var tagged = typeof l.text === 'string' && MARKUP.test( l.text );
		return el(
			'div',
			{ className: 'scroll-craft-layer' },
			el(
				'div',
				{ className: 'scroll-craft-layer__bar' },
				el( 'strong', null, sprintf( /* translators: 1: layer number, 2: start of the layer text */ __( 'Layer %1$d: %2$s', 'scroll-craft-wp' ), i + 1, summary( l ) ) ),
				el(
					'span',
					null,
					el( c.Button, { icon: 'arrow-up-alt2', label: __( 'Move up', 'scroll-craft-wp' ), disabled: i === 0, onClick: function () { props.onMove( -1 ); } } ),
					el( c.Button, { icon: 'arrow-down-alt2', label: __( 'Move down', 'scroll-craft-wp' ), disabled: props.last, onClick: function () { props.onMove( 1 ); } } ),
					el( c.Button, { icon: 'trash', label: __( 'Remove layer', 'scroll-craft-wp' ), isDestructive: true, disabled: props.only, onClick: props.onRemove } )
				)
			),
			el( c.SelectControl, {
				label: __( 'Kind', 'scroll-craft-wp' ),
				value: l.type,
				options: [
					{ value: 'heading', label: __( 'Heading', 'scroll-craft-wp' ) },
					{ value: 'text', label: __( 'Paragraph', 'scroll-craft-wp' ) },
					{ value: 'button', label: __( 'Button', 'scroll-craft-wp' ) },
				],
				onChange: function ( v ) {
					var next = { type: v, text: l.text, from: l.from, to: l.to, effect: l.effect };
					if ( v === 'heading' ) { next.level = 2; }
					if ( v === 'button' ) { next.url = l.url || '/'; if ( next.effect !== 'rise' ) { next.effect = 'rise'; } }
					if ( v !== 'heading' && next.effect === 'kinetic' ) { next.effect = 'rise'; }
					props.onChange( next );
				},
			} ),
			l.type === 'text'
				? el( c.TextareaControl, { label: __( 'Text', 'scroll-craft-wp' ), value: l.text, rows: 3, maxLength: 600, placeholder: __( 'Type the words visitors will read', 'scroll-craft-wp' ), onChange: function ( v ) { set( { text: v } ); } } )
				: el( c.TextControl, { label: __( 'Text', 'scroll-craft-wp' ), value: l.text, maxLength: l.type === 'heading' ? 160 : 60, placeholder: l.type === 'button' ? __( 'Button label, for example Learn more', 'scroll-craft-wp' ) : __( 'Type your headline', 'scroll-craft-wp' ), onChange: function ( v ) { set( { text: v } ); } } ),
			empty ? el( c.Notice, { status: 'warning', isDismissible: false }, __( 'This layer is empty. The section will not appear on your page until you type some text here or remove the layer.', 'scroll-craft-wp' ) ) : null,
			tagged ? el( c.Notice, { status: 'warning', isDismissible: false }, __( 'HTML is not allowed here. This text will not be shown until the tags are removed.', 'scroll-craft-wp' ) ) : null,
			l.type === 'button'
				? el( c.TextControl, { label: __( 'Link', 'scroll-craft-wp' ), help: __( 'https://…, /page, #section, mailto: or tel:', 'scroll-craft-wp' ), value: l.url || '', onChange: function ( v ) { set( { url: v } ); } } )
				: null,
			l.type === 'heading'
				? el( c.SelectControl, {
					label: __( 'Heading level', 'scroll-craft-wp' ),
					value: String( l.level || 2 ),
					options: [ { value: '2', label: 'H2' }, { value: '3', label: 'H3' }, { value: '4', label: 'H4' } ],
					onChange: function ( v ) { set( { level: parseInt( v, 10 ) } ); },
				} )
				: null,
			el( c.SelectControl, {
				label: __( 'How it appears', 'scroll-craft-wp' ),
				value: l.effect || 'rise',
				options: [ { value: 'rise', label: __( 'Fade and rise', 'scroll-craft-wp' ) } ]
					.concat( l.type !== 'button' ? [ { value: 'reveal', label: __( 'Wipe in', 'scroll-craft-wp' ) } ] : [] )
					.concat( l.type === 'heading' ? [ { value: 'kinetic', label: __( 'Word by word', 'scroll-craft-wp' ) } ] : [] ),
				onChange: function ( v ) { set( { effect: v } ); },
			} ),
			el( c.RangeControl, {
				label: __( 'Appears at (how far through the section)', 'scroll-craft-wp' ),
				value: Math.round( layerFrom( l, i ) * 100 ),
				min: 0,
				max: 95,
				onChange: function ( v ) {
					var from = ( v || 0 ) / 100;
					var patch = { from: from };
					if ( typeof l.to === 'number' && l.to <= from ) { patch.to = undefined; }
					set( patch );
				},
			} )
		);
	}

	function Edit( props ) {
		var attributes = props.attributes;
		var setAttributes = props.setAttributes;
		var scene = attributes.scene;
		var preview = wp.element.useState( 0.5 );
		var position = preview[ 0 ];
		var setPosition = preview[ 1 ];
		var blockProps = be.useBlockProps();

		function update( patch ) {
			setAttributes( { scene: Object.assign( {}, scene, patch ) } );
		}
		function updateBackground( patch ) {
			var next = Object.assign( {}, scene.background || { type: 'color' }, patch );
			Object.keys( next ).forEach( function ( k ) { if ( next[ k ] === undefined ) { delete next[ k ]; } } );
			if ( next.type !== 'image' ) { delete next.image; }
			if ( next.type !== 'video' ) { delete next.video; delete next.poster; }
			update( { background: next } );
		}
		function updatePalette( key, value ) {
			var next = Object.assign( {}, scene.palette || {} );
			if ( value ) { next[ key ] = value; } else { delete next[ key ]; }
			update( { palette: next } );
		}
		function setLayers( layers ) {
			update( { layers: layers } );
		}
		var layers = scene.layers || [];
		function openSettings() {
			[ 'core/edit-post', 'core/editor' ].some( function ( store ) {
				var d = wp.data.dispatch( store );
				if ( d && d.openGeneralSidebar ) {
					d.openGeneralSidebar( 'edit-post/block' );
					return true;
				}
				return false;
			} );
		}
		var bg = scene.background || { type: 'color' };
		var palette = scene.palette || {};
		var swatches = [ '#0b0c10', '#ffffff', '#f4f2ef', '#d8ff3e', '#ff5a36', '#2563eb', '#16a34a', '#f59e0b' ].map( function ( col ) { return { name: col, color: col }; } );

		return el(
			Fragment,
			null,
			el(
				be.InspectorControls,
				null,
				el(
					c.PanelBody,
					{ title: __( 'Content', 'scroll-craft-wp' ), initialOpen: true },
					el( c.TextControl, { label: __( 'Section name (read by screen readers)', 'scroll-craft-wp' ), value: scene.title || '', maxLength: 120, onChange: function ( v ) { update( { title: v || undefined } ); } } ),
					layers.map( function ( l, i ) {
						return el( LayerEditor, {
							key: i,
							layer: l,
							index: i,
							last: i === layers.length - 1,
							only: layers.length === 1,
							onChange: function ( next ) {
								var copy = clone( layers );
								Object.keys( next ).forEach( function ( k ) { if ( next[ k ] === undefined ) { delete next[ k ]; } } );
								copy[ i ] = next;
								setLayers( copy );
							},
							onMove: function ( dir ) {
								var copy = layers.slice();
								var j = i + dir;
								var t = copy[ i ];
								copy[ i ] = copy[ j ];
								copy[ j ] = t;
								setLayers( copy );
							},
							onRemove: function () {
								setLayers( layers.filter( function ( _l, k ) { return k !== i; } ) );
							},
						} );
					} ),
					layers.length < MAX_LAYERS
						? el( c.Button, { variant: 'secondary', onClick: function () { setLayers( layers.concat( [ { type: 'text', text: __( 'New text', 'scroll-craft-wp' ) } ] ) ); } }, __( 'Add a layer', 'scroll-craft-wp' ) )
						: el( 'p', null, __( 'Maximum of 12 layers reached.', 'scroll-craft-wp' ) )
				),
				el(
					c.PanelBody,
					{ title: __( 'Background', 'scroll-craft-wp' ), initialOpen: false },
					el( c.SelectControl, {
						label: __( 'Type', 'scroll-craft-wp' ),
						value: bg.type || 'color',
						options: [
							{ value: 'color', label: __( 'Solid colour', 'scroll-craft-wp' ) },
							{ value: 'image', label: __( 'Image', 'scroll-craft-wp' ) },
							{ value: 'video', label: __( 'Scroll-controlled video', 'scroll-craft-wp' ) },
						],
						onChange: function ( v ) { updateBackground( { type: v } ); },
					} ),
					bg.type === 'image'
						? el( MediaPicker, { label: __( 'Image', 'scroll-craft-wp' ), value: bg.image, allowedTypes: [ 'image' ], onChange: function ( id ) { updateBackground( { image: id } ); } } )
						: null,
					bg.type === 'video'
						? el(
							Fragment,
							null,
							el( MediaPicker, { label: __( 'Video (MP4 or WebM)', 'scroll-craft-wp' ), value: bg.video, allowedTypes: [ 'video' ], onChange: function ( id ) { updateBackground( { video: id } ); } } ),
							el( MediaPicker, { label: __( 'Poster image (shown first, and when motion is reduced)', 'scroll-craft-wp' ), value: bg.poster, allowedTypes: [ 'image' ], onChange: function ( id ) { updateBackground( { poster: id } ); } } )
						)
						: null,
					bg.type !== 'color'
						? el( c.RangeControl, { label: __( 'Darken the media (helps text stand out)', 'scroll-craft-wp' ), value: Math.round( ( typeof bg.overlay === 'number' ? bg.overlay : 0.35 ) * 100 ), min: 0, max: 85, onChange: function ( v ) { updateBackground( { overlay: ( v || 0 ) / 100 } ); } } )
						: null
				),
				el(
					c.PanelBody,
					{ title: __( 'Layout and colours', 'scroll-craft-wp' ), initialOpen: false },
					el( c.RangeControl, { label: __( 'Scroll length (screens)', 'scroll-craft-wp' ), help: __( 'How much scrolling the animation takes.', 'scroll-craft-wp' ), value: typeof scene.span === 'number' ? scene.span : 3, min: 1.5, max: 8, step: 0.5, onChange: function ( v ) { update( { span: v } ); } } ),
					el( c.SelectControl, {
						label: __( 'Text position', 'scroll-craft-wp' ),
						value: scene.align || 'left',
						options: [ { value: 'left', label: __( 'Bottom left', 'scroll-craft-wp' ) }, { value: 'center', label: __( 'Centre', 'scroll-craft-wp' ) }, { value: 'right', label: __( 'Bottom right', 'scroll-craft-wp' ) } ],
						onChange: function ( v ) { update( { align: v } ); },
					} ),
					[ [ 'canvas', __( 'Background colour', 'scroll-craft-wp' ) ], [ 'ink', __( 'Text colour', 'scroll-craft-wp' ) ], [ 'accent', __( 'Accent colour (buttons)', 'scroll-craft-wp' ) ] ].map( function ( pair ) {
						return el(
							'div',
							{ key: pair[ 0 ], style: { marginBottom: '12px' } },
							el( 'p', { style: { margin: '0 0 4px', fontWeight: 600 } }, pair[ 1 ] ),
							el( c.ColorPalette, { colors: swatches, value: palette[ pair[ 0 ] ], enableAlpha: false, clearable: true, onChange: function ( v ) { updatePalette( pair[ 0 ], /^#[0-9a-fA-F]{3,6}$/.test( v || '' ) ? v : undefined ); } } )
						);
					} )
				)
			),
			el(
				'div',
				blockProps,
				el( Preview, { scene: scene, position: position } ),
				el(
					'div',
					{ className: 'scroll-craft-editor__preview' },
					el(
						'p',
						{ className: 'scroll-craft-editor__help' },
						__( 'Change the words, background and animation in the block settings panel on the right. ', 'scroll-craft-wp' ),
						el( c.Button, { variant: 'link', onClick: openSettings }, __( 'Open block settings', 'scroll-craft-wp' ) )
					),
					layers.some( function ( l ) { return typeof l.text === 'string' && l.text.trim() === ''; } )
						? el( 'p', { className: 'scroll-craft-editor__warn', role: 'alert' }, __( 'A layer has no text. The section will not appear on your page until every layer has text.', 'scroll-craft-wp' ) )
						: null,
					el( c.RangeControl, { label: __( 'Preview position', 'scroll-craft-wp' ), value: Math.round( position * 100 ), min: 0, max: 100, onChange: function ( v ) { setPosition( ( v || 0 ) / 100 ); }, __nextHasNoMarginBottom: true } )
				)
			)
		);
	}

	registerBlockType( 'scroll-craft/section', {
		edit: Edit,
		save: function () {
			return null;
		},
	} );
}( window.wp ) );
