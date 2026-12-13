/**
 * Scroll Craft Section: editor script.
 *
 * Plain JavaScript on purpose (no build step, no npm dependencies): it only uses
 * the packages WordPress already provides on `wp`. The block is dynamic: save()
 * returns null and the front end is rendered by PHP from the validated scene.
 *
 * The preview in the editor is STATIC: it shows each layer's cue window (the same
 * from/to the engine uses) but never loads the animation engine, so a pinned
 * 300vh stage can never trap the editor. The visual timeline (assets/timeline.js,
 * shared with the Elementor widget) edits those windows; presets, saved scenes and
 * import/export go through the plugin's REST API (scroll-craft/v1), which uses the
 * same PHP validator as the front end.
 */
( function ( wp ) {
	'use strict';

	var el = wp.element.createElement;
	var Fragment = wp.element.Fragment;
	var __ = wp.i18n.__;
	var sprintf = wp.i18n.sprintf;
	var _n = wp.i18n._n;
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


	var api = wp.apiFetch;
	var NS = '/scroll-craft/v1';
	var DEVICE_WIDTH = { desktop: '100%', tablet: '820px', mobile: '390px' };

	function cfg() { return window.ScrollCraftBlock || { i18n: {} }; }

	/** Layer label shown in the timeline when the person has not named it. */
	function plainLabel( l ) {
		var t = typeof l.text === 'string' ? l.text.trim() : '';
		return t.length > 24 ? t.slice( 0, 24 ) + '…' : t;
	}

	function timelineI18n() {
		return {
			timeline: __( 'Timeline', 'scroll-craft-wp' ),
			hint: __( 'Drag a bar to move it, drag its ends to change when it appears and when it goes. Or use the arrow keys on a selected end, or the number boxes below.', 'scroll-craft-wp' ),
			empty: __( 'No text pieces yet. Add one to see it here.', 'scroll-craft-wp' ),
			position: __( 'Position in the scroll', 'scroll-craft-wp' ),
			playhead: __( 'Playhead', 'scroll-craft-wp' ),
			appears: __( 'Appears at (%)', 'scroll-craft-wp' ),
			gone: __( 'Gone at (%)', 'scroll-craft-wp' ),
			stays: __( 'Stays until the end', 'scroll-craft-wp' ),
			show: __( 'Show on the page', 'scroll-craft-wp' ),
			hide: __( 'Hide from the page', 'scroll-craft-wp' ),
			hidden: __( 'hidden', 'scroll-craft-wp' ),
			up: __( 'Move earlier in the list', 'scroll-craft-wp' ),
			down: __( 'Move later in the list', 'scroll-craft-wp' ),
			duplicate: __( 'Duplicate', 'scroll-craft-wp' ),
			remove: __( 'Delete', 'scroll-craft-wp' ),
			reset: __( 'Reset timing', 'scroll-craft-wp' ),
			name: __( 'Name', 'scroll-craft-wp' ),
			length: __( 'Scroll length (screens)', 'scroll-craft-wp' ),
			noOverlap: __( 'Nothing overlaps.', 'scroll-craft-wp' ),
			overlapSummary: __( 'Pieces overlap from %1 to %2 (up to %3 at once).', 'scroll-craft-wp' ),
			piece: __( 'Piece', 'scroll-craft-wp' ),
			startHandle: __( 'Appears at', 'scroll-craft-wp' ),
			endHandle: __( 'Gone at', 'scroll-craft-wp' ),
			device: __( 'Preview device', 'scroll-craft-wp' ),
			desktop: __( 'Desktop', 'scroll-craft-wp' ),
			tablet: __( 'Tablet', 'scroll-craft-wp' ),
			mobile: __( 'Mobile', 'scroll-craft-wp' ),
		};
	}

	/**
	 * The shared timeline inside the inspector. The block owns the data; this only reflects it
	 * and reports changes. Drag updates are previewed through the playhead and committed once.
	 */
	function Timeline( props ) {
		var host = wp.element.useRef( null );
		var inst = wp.element.useRef( null );
		var latest = wp.element.useRef( props );
		latest.current = props;
		var rows = ( props.layers || [] ).map( function ( l, i ) {
			return { type: l.type, name: l.name || '', label: plainLabel( l ), from: layerFrom( l, i ), to: typeof l.to === 'number' ? l.to : null, hidden: !! l.hidden };
		} );
		wp.element.useEffect( function () {
			if ( ! window.ScrollCraftTimeline || ! host.current ) { return undefined; }
			inst.current = window.ScrollCraftTimeline.create( host.current, {
				layers: rows, span: props.span, device: props.device, selected: props.selected, i18n: timelineI18n(),
				onChange: function ( ch, final ) { latest.current.onChange( ch, final ); },
				onSeek: function ( p ) { latest.current.onSeek( p ); },
				onSelect: function ( i ) { latest.current.onSelect( i ); },
				onDevice: function ( d ) { latest.current.onDevice( d ); },
			} );
			return function () { if ( inst.current ) { inst.current.destroy(); inst.current = null; } };
		}, [] );
		var key = JSON.stringify( [ rows, props.span, props.selected ] );
		wp.element.useEffect( function () {
			if ( inst.current ) { inst.current.update( { layers: rows, span: props.span, selected: props.selected } ); }
		}, [ key ] );
		return el( 'div', { ref: host, className: 'scroll-craft-timeline-host' } );
	}

	/** Preset gallery: apply, duplicate, rename, delete; save the current scene as a new preset. */
	function PresetPanel( props ) {
		var st = wp.element.useState( { loading: true, builtin: [], user: [], error: '' } );
		var data = st[ 0 ];
		var setData = st[ 1 ];
		var nm = wp.element.useState( '' );
		var msg = wp.element.useState( '' );
		function load() {
			api( { path: NS + '/presets' } ).then( function ( r ) {
				setData( { loading: false, builtin: r.builtin, user: r.user, error: '' } );
			} ).catch( function () {
				setData( { loading: false, builtin: [], user: [], error: __( 'The preset list could not be loaded. Reload the editor to try again.', 'scroll-craft-wp' ) } );
			} );
		}
		wp.element.useEffect( load, [] );
		function call( opts, done ) {
			api( opts ).then( function ( r ) { msg[ 1 ]( done || '' ); load(); return r; } ).catch( function ( e ) {
				msg[ 1 ]( ( e && e.errors && e.errors[ 0 ] && e.errors[ 0 ].message ) || ( e && e.message ) || __( 'That did not work. Nothing was changed.', 'scroll-craft-wp' ) );
			} );
		}
		function card( p ) {
			return el( 'li', { key: p.id, className: 'scroll-craft-preset' },
				el( 'div', { className: 'scroll-craft-preset__thumb', dangerouslySetInnerHTML: { __html: p.thumbnail } } ),
				el( 'strong', null, p.name ),
				el( 'span', { className: 'scroll-craft-preset__desc' }, p.description ),
				p.needs && p.needs.length ? el( 'em', { className: 'scroll-craft-preset__needs' }, __( 'You will add: ', 'scroll-craft-wp' ) + p.needs.map( function ( n ) { return n.label; } ).join( '; ' ) ) : null,
				el( 'span', { className: 'scroll-craft-preset__actions' },
					el( c.Button, { variant: 'primary', size: 'small', onClick: function () { props.onApply( p ); } }, __( 'Use this', 'scroll-craft-wp' ) ),
					el( c.Button, { variant: 'tertiary', size: 'small', onClick: function () { call( { path: NS + '/presets/' + p.id + '/duplicate', method: 'POST' }, __( 'Duplicated. It is under "Your presets".', 'scroll-craft-wp' ) ); } }, __( 'Duplicate', 'scroll-craft-wp' ) ),
					! p.builtin && p.can_edit ? el( c.Button, { variant: 'tertiary', size: 'small', onClick: function () {
						var n = window.prompt( __( 'New name for this preset', 'scroll-craft-wp' ), p.name );
						if ( n ) { call( { path: NS + '/presets/' + p.id, method: 'POST', data: { name: n } }, __( 'Renamed.', 'scroll-craft-wp' ) ); }
					} }, __( 'Rename', 'scroll-craft-wp' ) ) : null,
					! p.builtin && p.can_delete ? el( c.Button, { variant: 'tertiary', size: 'small', isDestructive: true, onClick: function () {
						if ( window.confirm( __( 'Delete this preset? Sections already made from it are not affected.', 'scroll-craft-wp' ) ) ) { call( { path: NS + '/presets/' + p.id, method: 'DELETE' }, __( 'Deleted.', 'scroll-craft-wp' ) ); }
					} }, __( 'Delete', 'scroll-craft-wp' ) ) : null
				)
			);
		}
		return el( Fragment, null,
			el( 'p', null, __( 'Pick a starting point, then change the words and pictures. Undo (Ctrl or Cmd + Z) brings your previous version back.', 'scroll-craft-wp' ) ),
			data.loading ? el( c.Spinner ) : null,
			data.error ? el( c.Notice, { status: 'error', isDismissible: false }, data.error ) : null,
			el( 'ul', { className: 'scroll-craft-presets' }, data.builtin.map( card ) ),
			el( 'h3', null, __( 'Your presets', 'scroll-craft-wp' ) ),
			data.user.length ? el( 'ul', { className: 'scroll-craft-presets' }, data.user.map( card ) ) : el( 'p', null, __( 'None yet. Save this section below to reuse it.', 'scroll-craft-wp' ) ),
			el( c.TextControl, { label: __( 'Save this section as my preset', 'scroll-craft-wp' ), value: nm[ 0 ], placeholder: __( 'Name, for example "Team intro"', 'scroll-craft-wp' ), maxLength: 120, onChange: nm[ 1 ] } ),
			el( c.Button, { variant: 'secondary', disabled: ! nm[ 0 ].trim(), onClick: function () {
				call( { path: NS + '/presets', method: 'POST', data: { name: nm[ 0 ], scene: props.scene } }, __( 'Saved to "Your presets". Pictures and videos are not saved in presets: choose your own each time.', 'scroll-craft-wp' ) );
				nm[ 1 ]( '' );
			} }, __( 'Save preset', 'scroll-craft-wp' ) ),
			msg[ 0 ] ? el( 'p', { role: 'status', className: 'scroll-craft-note' }, msg[ 0 ] ) : null
		);
	}

	function download( filename, type, text ) {
		var blob = new Blob( [ text ], { type: type } );
		var a = document.createElement( 'a' );
		a.href = URL.createObjectURL( blob );
		a.download = filename;
		document.body.appendChild( a );
		a.click();
		setTimeout( function () { URL.revokeObjectURL( a.href ); a.remove(); }, 1000 );
	}

	/** Reuse across Gutenberg, Elementor and shortcodes: save, load, export, import. */
	function SharePanel( props ) {
		var info = wp.element.useState( '' );
		var paste = wp.element.useState( '' );
		var saved = useSelect( function ( select ) {
			return select( 'core' ).getEntityRecords( 'postType', 'scroll_craft_scene', { per_page: 50, status: 'publish,draft,private', context: 'edit' } );
		}, [] );
		function fail( e ) {
			info[ 1 ]( ( e && e.errors && e.errors.map( function ( x ) { return ( x.path ? x.path + ': ' : '' ) + x.message; } ).slice( 0, 6 ).join( ' · ' ) ) || ( e && e.message ) || __( 'That did not work. Nothing was changed.', 'scroll-craft-wp' ) );
		}
		return el( Fragment, null,
			el( 'h3', null, __( 'Use a saved scene', 'scroll-craft-wp' ) ),
			el( c.SelectControl, {
				label: __( 'Replace this section with a saved scene', 'scroll-craft-wp' ),
				value: '',
				options: [ { value: '', label: saved ? __( 'Choose…', 'scroll-craft-wp' ) : __( 'Loading…', 'scroll-craft-wp' ) } ].concat( ( saved || [] ).map( function ( p ) { return { value: String( p.id ), label: ( p.title && p.title.raw ) || ( '#' + p.id ) }; } ) ),
				onChange: function ( v ) {
					if ( ! v ) { return; }
					api( { path: NS + '/scenes/get', method: 'POST', data: { scene_id: parseInt( v, 10 ) } } ).then( function ( r ) {
						props.onApplyScene( r.scene, false );
						info[ 1 ]( __( 'Loaded. Undo brings your previous version back.', 'scroll-craft-wp' ) );
					} ).catch( fail );
				},
			} ),
			el( c.Button, { variant: 'secondary', onClick: function () {
				api( { path: NS + '/scenes/save', method: 'POST', data: { title: props.scene.title || '', scene: props.scene } } ).then( function ( r ) {
					info[ 1 ]( sprintf( /* translators: %s: shortcode */ __( 'Saved. Use %s anywhere, or pick it in Elementor.', 'scroll-craft-wp' ), r.shortcode ) );
				} ).catch( fail );
			} }, __( 'Save as a reusable scene', 'scroll-craft-wp' ) ),
			el( 'h3', null, __( 'Export', 'scroll-craft-wp' ) ),
			el( 'p', { className: 'scroll-craft-note' }, __( 'JSON can be imported on another site. HTML is a standalone page that needs no WordPress. Pictures and videos are listed, not included.', 'scroll-craft-wp' ) ),
			el( c.Button, { variant: 'secondary', style: { marginRight: '8px' }, onClick: function () {
				api( { path: NS + '/scenes/export', method: 'POST', data: { scene: props.scene } } ).then( function ( r ) { download( r.filename, 'application/json', r.json ); info[ 1 ]( __( 'Downloaded.', 'scroll-craft-wp' ) ); } ).catch( fail );
			} }, __( 'Export JSON', 'scroll-craft-wp' ) ),
			el( c.Button, { variant: 'secondary', onClick: function () {
				api( { path: NS + '/scenes/export-html', method: 'POST', data: { scene: props.scene } } ).then( function ( r ) {
					download( r.filename, 'text/html', r.html );
					info[ 1 ]( r.notes.join( ' ' ) );
				} ).catch( fail );
			} }, __( 'Export HTML', 'scroll-craft-wp' ) ),
			el( 'h3', null, __( 'Import', 'scroll-craft-wp' ) ),
			el( c.TextareaControl, { label: __( 'Paste the contents of a scene file', 'scroll-craft-wp' ), rows: 4, value: paste[ 0 ], onChange: paste[ 1 ], help: __( 'It becomes a new draft scene in your Scroll Craft list. This section is not changed.', 'scroll-craft-wp' ) } ),
			el( c.Button, { variant: 'secondary', disabled: ! paste[ 0 ].trim(), onClick: function () {
				api( { path: NS + '/scenes/import', method: 'POST', data: { json: paste[ 0 ] } } ).then( function ( r ) {
					paste[ 1 ]( '' );
					info[ 1 ]( sprintf( /* translators: %s: shortcode */ __( 'Imported as a draft scene (%s). Choose it above to use it here.', 'scroll-craft-wp' ), r.shortcode ) );
				} ).catch( fail );
			} }, __( 'Import', 'scroll-craft-wp' ) ),
			info[ 0 ] ? el( 'p', { role: 'status', className: 'scroll-craft-note' }, info[ 0 ] ) : null
		);
	}

	/** A text element on the canvas that can be typed into directly. Plain text only. */
	function InlineText( props ) {
		var ref = wp.element.useRef( null );
		wp.element.useEffect( function () {
			// Only overwrite the DOM when the value changed from outside (sidebar, undo, preset), never while typing.
			if ( ref.current && ref.current.textContent !== props.value && document.activeElement !== ref.current ) {
				ref.current.textContent = props.value;
			}
		}, [ props.value ] );
		var common = {
			ref: ref,
			role: 'textbox',
			'aria-label': props.label,
			'aria-multiline': props.multiline ? 'true' : 'false',
			tabIndex: 0,
			contentEditable: true,
			suppressContentEditableWarning: true,
			className: 'scroll-craft-editor__inline' + ( props.className ? ' ' + props.className : '' ) + ( props.selected ? ' is-selected' : '' ),
			style: props.style,
			'data-sc-inline': props.index,
			onFocus: props.onFocus,
			onKeyDown: function ( e ) {
				if ( e.key === 'Enter' && ! props.multiline ) { e.preventDefault(); e.currentTarget.blur(); }
				e.stopPropagation(); // typing here must not trigger block shortcuts
			},
			onPaste: function ( e ) {
				e.preventDefault();
				var t = ( e.clipboardData || window.clipboardData ).getData( 'text/plain' ).replace( /[<>]/g, '' );
				document.execCommand( 'insertText', false, props.multiline ? t : t.replace( /\s+/g, ' ' ) );
			},
			onBlur: function ( e ) {
				var t = e.currentTarget.textContent.replace( /[<>]/g, '' );
				if ( ! props.multiline ) { t = t.replace( /\s+/g, ' ' ).trim(); }
				if ( t !== props.value ) { props.onCommit( t ); }
			},
		};
		return el( props.tag, common );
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
			var s = { opacity: l.hidden ? 0.25 : Math.max( 0.12, visibility( l, i, pos ) ) };
			if ( l.hidden ) { s.textDecoration = 'line-through'; }
			var common = {
				key: i, index: i, style: s, value: l.text || '', selected: i === props.selected, multiline: l.type === 'text',
				label: sprintf( /* translators: %d: layer number */ __( 'Text of layer %d. Type to change it.', 'scroll-craft-wp' ), i + 1 ),
				onFocus: function () { props.onSelect( i ); },
				onCommit: function ( t ) { props.onText( i, t ); },
			};
			if ( l.type === 'heading' ) { return el( InlineText, Object.assign( { tag: 'h' + ( l.level || 2 ) }, common ) ); }
			if ( l.type === 'button' ) { common.className = 'scroll-craft-editor__button'; return el( InlineText, Object.assign( { tag: 'span' }, common ) ); }
			return el( InlineText, Object.assign( { tag: 'p' }, common ) );
		} );
		return el(
			'div',
			{ className: 'scroll-craft-editor', style: Object.assign( { maxWidth: DEVICE_WIDTH[ props.device ] || '100%', marginInline: 'auto' }, style ), 'data-device': props.device },
			media && media.source_url ? el( 'img', { className: 'scroll-craft-editor__bg', src: media.source_url, alt: '' } ) : null,
			media && media.source_url ? el( 'div', { className: 'scroll-craft-editor__shade', style: { opacity: overlay } } ) : null,
			el( 'span', { className: 'scroll-craft-editor__badge' }, __( 'Static preview: click any text to edit it. The animation plays on the published page.', 'scroll-craft-wp' ) ),
			layers.length ? el( 'div', { className: 'scroll-craft-editor__copy ' + align }, layers )
				: el( 'p', { className: 'scroll-craft-editor__empty' }, __( 'This section has no text yet. Open the settings and choose "Add a layer", or pick a preset.', 'scroll-craft-wp' ) )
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
			{ className: 'scroll-craft-layer' + ( props.selected ? ' is-selected' : '' ) + ( l.hidden ? ' is-hidden' : '' ), 'data-layer-index': i },
			el(
				'div',
				{ className: 'scroll-craft-layer__bar' },
				el( 'strong', null, l.name ? sprintf( /* translators: 1: layer number, 2: the layer's name */ __( 'Layer %1$d: %2$s', 'scroll-craft-wp' ), i + 1, l.name ) : sprintf( /* translators: 1: layer number, 2: start of the layer text */ __( 'Layer %1$d: %2$s', 'scroll-craft-wp' ), i + 1, summary( l ) ) ),
				el(
					'span',
					null,
					el( c.Button, { icon: 'arrow-up-alt2', label: __( 'Move up', 'scroll-craft-wp' ), disabled: i === 0, onClick: function () { props.onMove( -1 ); } } ),
					el( c.Button, { icon: 'arrow-down-alt2', label: __( 'Move down', 'scroll-craft-wp' ), disabled: props.last, onClick: function () { props.onMove( 1 ); } } ),
					el( c.Button, { icon: 'admin-page', label: __( 'Duplicate layer', 'scroll-craft-wp' ), disabled: props.full, onClick: props.onDuplicate } ),
					el( c.Button, { icon: 'trash', label: __( 'Remove layer', 'scroll-craft-wp' ), isDestructive: true, disabled: props.only, onClick: props.onRemove } )
				)
			),
			el( c.TextControl, { label: __( 'Name (just for you)', 'scroll-craft-wp' ), value: l.name || '', maxLength: 60, placeholder: __( 'For example: Opening line', 'scroll-craft-wp' ), help: __( 'Shown in the timeline. Visitors never see it.', 'scroll-craft-wp' ), onChange: function ( v ) { set( { name: v.replace( /[<>]/g, '' ) || undefined } ); } } ),
			el( c.ToggleControl, { label: __( 'Show on the published page', 'scroll-craft-wp' ), help: l.hidden ? __( 'Hidden: kept here, but visitors do not see it.', 'scroll-craft-wp' ) : undefined, checked: ! l.hidden, onChange: function ( v ) { set( { hidden: v ? undefined : true } ); } } ),
			el( c.SelectControl, {
				label: __( 'Kind', 'scroll-craft-wp' ),
				value: l.type,
				options: [
					{ value: 'heading', label: __( 'Heading', 'scroll-craft-wp' ) },
					{ value: 'text', label: __( 'Paragraph', 'scroll-craft-wp' ) },
					{ value: 'button', label: __( 'Button', 'scroll-craft-wp' ) },
				],
				onChange: function ( v ) {
					var next = { type: v, text: l.text, from: l.from, to: l.to, effect: l.effect, name: l.name, hidden: l.hidden };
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
			l.effect && l.effect !== 'rise' ? el( c.Button, { variant: 'link', onClick: function () { set( { effect: undefined } ); } }, __( 'Reset how it appears', 'scroll-craft-wp' ) ) : null,
			el( c.RangeControl, {
				label: __( 'Appears at (how far through the section)', 'scroll-craft-wp' ),
				value: Math.round( layerFrom( l, i ) * 100 ),
				min: 0,
				max: 95,
				allowReset: true,
				resetFallbackValue: Math.round( autoFrom( i ) * 100 ),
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
		var ps = wp.element.useState( 0.5 );
		var position = ps[ 0 ];
		var setPosition = ps[ 1 ];
		var ds = wp.element.useState( 'desktop' );
		var device = ds[ 0 ];
		var setDevice = ds[ 1 ];
		var ss = wp.element.useState( 0 );
		var selected = Math.min( ss[ 0 ], Math.max( 0, ( scene.layers || [] ).length - 1 ) );
		var setSelected = ss[ 1 ];
		var ns = wp.element.useState( '' );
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

		/* Scroll length for the device being previewed: desktop is `span`, the others are optional overrides. */
		function spanFor( d ) {
			var sp = scene.spans || {};
			if ( d === 'desktop' ) { return typeof scene.span === 'number' ? scene.span : 3; }
			if ( d === 'tablet' ) { return typeof sp.tablet === 'number' ? sp.tablet : ( typeof scene.span === 'number' ? scene.span : 3 ); }
			return typeof sp.mobile === 'number' ? sp.mobile : spanFor( 'tablet' );
		}
		function setSpan( d, v ) {
			if ( d === 'desktop' ) { update( { span: v } ); return; }
			var sp = Object.assign( {}, scene.spans || {} );
			sp[ d ] = v;
			update( { spans: sp } );
		}

		function onTimeline( ch, final ) {
			if ( ch.kind === 'timing' ) {
				if ( ! final ) { return; } // a drag in progress only moves the playhead; one undo step is recorded when it ends
				var copy = clone( layers );
				var l = copy[ ch.index ];
				if ( ! l ) { return; }
				l.from = ch.from;
				if ( ch.to === null ) { delete l.to; } else { l.to = ch.to; }
				setLayers( copy );
			} else if ( ch.kind === 'hidden' ) {
				var c2 = clone( layers );
				if ( ch.hidden ) { c2[ ch.index ].hidden = true; } else { delete c2[ ch.index ].hidden; }
				setLayers( c2 );
			} else if ( ch.kind === 'name' ) {
				var c3 = clone( layers );
				if ( ch.name ) { c3[ ch.index ].name = ch.name; } else { delete c3[ ch.index ].name; }
				setLayers( c3 );
			} else if ( ch.kind === 'move' ) {
				var c4 = layers.slice();
				var t = c4[ ch.index ];
				c4.splice( ch.index, 1 );
				c4.splice( ch.to, 0, t );
				setLayers( c4 );
				setSelected( ch.to );
			} else if ( ch.kind === 'duplicate' ) {
				duplicateLayer( ch.index );
			} else if ( ch.kind === 'delete' ) {
				removeLayer( ch.index );
			} else if ( ch.kind === 'span' ) {
				setSpan( device, ch.value );
			}
		}
		function duplicateLayer( i ) {
			if ( layers.length >= MAX_LAYERS ) { return; }
			var copy = clone( layers );
			var dup = clone( layers[ i ] );
			if ( dup.name ) { dup.name = sprintf( /* translators: %s: layer name */ __( '%s (copy)', 'scroll-craft-wp' ), dup.name ); }
			copy.splice( i + 1, 0, dup );
			setLayers( copy );
			setSelected( i + 1 );
		}
		function removeLayer( i ) {
			if ( layers.length <= 1 ) { return; }
			setLayers( layers.filter( function ( _l, k ) { return k !== i; } ) );
			setSelected( Math.max( 0, i - 1 ) );
		}
		function setText( i, t ) {
			var copy = clone( layers );
			if ( copy[ i ] ) { copy[ i ].text = t; setLayers( copy ); }
		}

		/* A preset replaces the content and look. A picture or video the person already chose is kept when the preset wants the same kind. */
		function applyScene( next, keepMedia ) {
			next = clone( next );
			var cur = scene.background || {};
			var wants = {};
			( ( next.__needs || [] ) ).forEach( function ( n ) { wants[ n.role ] = true; } );
			delete next.__needs;
			if ( keepMedia ) {
				var nbg = next.background || { type: 'color' };
				if ( cur.type === 'image' && cur.image && wants[ 'background.image' ] ) { next.background = { type: 'image', image: cur.image, overlay: nbg.overlay }; }
				else if ( cur.type === 'video' && cur.video && wants[ 'background.video' ] ) { next.background = { type: 'video', video: cur.video, overlay: nbg.overlay }; if ( cur.poster ) { next.background.poster = cur.poster; } }
			}
			if ( scene.title && ! next.title ) { next.title = scene.title; }
			setAttributes( { scene: next } );
			setSelected( 0 );
			setPosition( 0.5 );
		}
		function applyPreset( p ) {
			var sc = clone( p.scene );
			sc.__needs = p.needs;
			applyScene( sc, true );
			ns[ 1 ]( p.needs && p.needs.length
				? sprintf( /* translators: 1: preset name, 2: what to add */ __( '"%1$s" applied. Next: %2$s (Background panel).', 'scroll-craft-wp' ), p.name, p.needs.map( function ( n ) { return n.label; } ).join( '; ' ) )
				: sprintf( /* translators: %s: preset name */ __( '"%s" applied. Change the words and publish.', 'scroll-craft-wp' ), p.name ) );
		}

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
		var hiddenCount = layers.filter( function ( l ) { return l.hidden; } ).length;

		return el(
			Fragment,
			null,
			el(
				be.InspectorControls,
				null,
				el(
					c.PanelBody,
					{ title: __( 'Timeline', 'scroll-craft-wp' ), initialOpen: true },
					el( Timeline, {
						layers: layers, span: spanFor( device ), device: device, selected: selected,
						onChange: onTimeline,
						onSeek: setPosition,
						onSelect: setSelected,
						onDevice: setDevice,
					} )
				),
				el(
					c.PanelBody,
					{ title: __( 'Start from a preset', 'scroll-craft-wp' ), initialOpen: false },
					el( PresetPanel, { scene: scene, onApply: applyPreset } )
				),
				el(
					c.PanelBody,
					{ title: __( 'Text and animation', 'scroll-craft-wp' ), initialOpen: true },
					el( c.TextControl, { label: __( 'Section name (read by screen readers)', 'scroll-craft-wp' ), value: scene.title || '', maxLength: 120, onChange: function ( v ) { update( { title: v || undefined } ); } } ),
					layers.length === 0 ? el( c.Notice, { status: 'info', isDismissible: false }, __( 'No text yet. Choose "Add a layer" below, or start from a preset above.', 'scroll-craft-wp' ) ) : null,
					hiddenCount ? el( c.Notice, { status: 'info', isDismissible: false }, sprintf( /* translators: %d: number of hidden layers */ _n( '%d layer is hidden from the published page.', '%d layers are hidden from the published page.', hiddenCount, 'scroll-craft-wp' ), hiddenCount ) ) : null,
					layers.map( function ( l, i ) {
						return el( LayerEditor, {
							key: i,
							layer: l,
							index: i,
							selected: i === selected,
							last: i === layers.length - 1,
							only: layers.length === 1,
							full: layers.length >= MAX_LAYERS,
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
								setSelected( j );
							},
							onDuplicate: function () { duplicateLayer( i ); },
							onRemove: function () { removeLayer( i ); },
						} );
					} ),
					layers.length < MAX_LAYERS
						? el( c.Button, { variant: 'secondary', onClick: function () { setLayers( layers.concat( [ { type: 'text', text: __( 'New text', 'scroll-craft-wp' ) } ] ) ); setSelected( layers.length ); } }, __( 'Add a layer', 'scroll-craft-wp' ) )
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
						? el( c.RangeControl, { label: __( 'Darken the media (helps text stand out)', 'scroll-craft-wp' ), value: Math.round( ( typeof bg.overlay === 'number' ? bg.overlay : 0.35 ) * 100 ), min: 0, max: 85, allowReset: true, resetFallbackValue: 35, onChange: function ( v ) { updateBackground( { overlay: ( v || 0 ) / 100 } ); } } )
						: null
				),
				el(
					c.PanelBody,
					{ title: __( 'Layout and colours', 'scroll-craft-wp' ), initialOpen: false },
					el( c.RangeControl, { label: sprintf( /* translators: %s: device name */ __( 'Scroll length (screens), %s', 'scroll-craft-wp' ), device ), help: __( 'How much scrolling the animation takes. Tablet and mobile use the desktop number unless you set their own (use the device buttons in the timeline).', 'scroll-craft-wp' ), value: spanFor( device ), min: 1.5, max: 8, step: 0.5, allowReset: true, resetFallbackValue: device === 'desktop' ? 3 : undefined, onChange: function ( v ) { setSpan( device, v ); } } ),
					device !== 'desktop' && scene.spans && typeof scene.spans[ device ] === 'number'
						? el( c.Button, { variant: 'link', onClick: function () { var sp = Object.assign( {}, scene.spans ); delete sp[ device ]; update( { spans: Object.keys( sp ).length ? sp : undefined } ); } }, __( 'Use the desktop length again', 'scroll-craft-wp' ) )
						: null,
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
				),
				el(
					c.PanelBody,
					{ title: __( 'Reuse, export and import', 'scroll-craft-wp' ), initialOpen: false },
					el( SharePanel, { scene: scene, onApplyScene: applyScene } )
				)
			),
			el(
				'div',
				blockProps,
				el( Preview, { scene: scene, position: position, device: device, selected: selected, onSelect: setSelected, onText: setText } ),
				el(
					'div',
					{ className: 'scroll-craft-editor__preview' },
					ns[ 0 ] ? el( 'p', { className: 'scroll-craft-note', role: 'status' }, ns[ 0 ] ) : null,
					el(
						'p',
						{ className: 'scroll-craft-editor__help' },
						__( 'Click text above to edit it. Use the Timeline in the block settings to change when each piece appears. ', 'scroll-craft-wp' ),
						el( c.Button, { variant: 'link', onClick: openSettings }, __( 'Open block settings', 'scroll-craft-wp' ) )
					),
					layers.some( function ( l ) { return typeof l.text === 'string' && l.text.trim() === ''; } )
						? el( 'p', { className: 'scroll-craft-editor__warn', role: 'alert' }, __( 'A layer has no text. The section will not appear on your page until every layer has text.', 'scroll-craft-wp' ) )
						: null,
					layers.length && layers.every( function ( l ) { return l.hidden; } )
						? el( 'p', { className: 'scroll-craft-editor__warn', role: 'alert' }, __( 'Every layer is hidden, so visitors will see nothing. Show at least one.', 'scroll-craft-wp' ) )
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
