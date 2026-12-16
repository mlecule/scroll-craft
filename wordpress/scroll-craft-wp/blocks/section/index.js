/**
 * Scroll Craft Section: editor script.
 *
 * Plain JavaScript on purpose (no build step, no npm dependencies): it only uses
 * the packages WordPress already provides on `wp`. The block is dynamic: save()
 * returns null and the front end is rendered by PHP from the validated scene.
 *
 * Two previews. "Edit text" is STATIC: it shows each layer's cue window (the same
 * from/to the engine uses) and lets you type in place, without loading the engine, so a
 * pinned 300vh stage can never trap the editor. "Live preview" runs the REAL engine on the
 * REAL server-rendered markup inside a sandboxed frame (assets/preview.js) and is driven
 * by the timeline playhead through the engine's seek() API. The visual timeline (assets/timeline.js,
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


	/** Does this scene use anything that needs scene version 3? (Mirrors Scene::minimal_version in PHP.) */
	var V4_LAYER_KEYS = [ 'together', 'x', 'y', 'w', 'textSize', 'align', 'prefix' ];
	var V5_LAYER_KEYS = [ 'rot', 'anchor', 'opacity', 'color', 'tablet', 'mobile' ];
	/** Scene version 5: the free layout (every piece placed anywhere, with per-device placement). */
	function usesV5( s ) { return s.layout === 'free'; }
	/** Does the scene use anything that needs scene version 4 (design, background intent, grouping, placement, size, prefix)? */
	function usesV4( s ) {
		if ( s.design && Object.keys( s.design ).length ) { return true; }
		if ( s.background && s.background.want ) { return true; }
		return ( s.layers || [] ).some( function ( l ) {
			return V4_LAYER_KEYS.some( function ( k ) { return l[ k ] !== undefined && l[ k ] !== false && l[ k ] !== ''; } );
		} );
	}
	function usesV3( s ) {
		if ( ( s.layout && s.layout !== 'stage' ) || s.motionControl || s.inlineFormat ) { return true; }
		return ( s.layers || [] ).some( function ( l ) {
			return l.type === 'image' || l.type === 'stat' || ( l.ease && l.ease !== 'smooth' ) || ( l.fx && l.fx !== 'rise' );
		} );
	}
	/**
	 * The scene as it should be stored: default-valued version 3 keys are dropped and the lowest version that can express
	 * the scene is used, so a scene that does not use anything new stays readable by older versions of the plugin.
	 */
	function withVersion( s ) {
		var n = Object.assign( {}, s );
		if ( n.layout === 'stage' ) { delete n.layout; }
		if ( ! n.motionControl ) { delete n.motionControl; }
		if ( ! n.inlineFormat ) { delete n.inlineFormat; }
		n.layers = ( n.layers || [] ).map( function ( l ) {
			var m = Object.assign( {}, l );
			if ( m.ease === 'smooth' ) { delete m.ease; }
			if ( m.fx === 'rise' ) { delete m.fx; }
			return m;
		} );
		if ( n.design ) {
			var dd = {};
			Object.keys( n.design ).forEach( function ( k ) {
				var v = n.design[ k ];
				if ( v === undefined || v === null || v === '' ) { return; }
				if ( v && typeof v === 'object' ) {
					var t = {};
					Object.keys( v ).forEach( function ( tk ) { if ( v[ tk ] !== undefined && v[ tk ] !== null && v[ tk ] !== '' ) { t[ tk ] = v[ tk ]; } } );
					if ( Object.keys( t ).length ) { dd[ k ] = t; }
				} else { dd[ k ] = v; }
			} );
			if ( Object.keys( dd ).length ) { n.design = dd; } else { delete n.design; }
		}
		n.layers = n.layers.map( function ( l ) {
			var m = Object.assign( {}, l );
			if ( m.together === false ) { delete m.together; }
			[ 'x', 'y', 'w', 'textSize', 'align', 'prefix' ].concat( V5_LAYER_KEYS ).forEach( function ( k ) { if ( m[ k ] === undefined || m[ k ] === '' || m[ k ] === null ) { delete m[ k ]; } } );
			[ 'tablet', 'mobile' ].forEach( function ( dev ) {
				if ( m[ dev ] && typeof m[ dev ] === 'object' ) {
					var o = {};
					Object.keys( m[ dev ] ).forEach( function ( k ) { if ( m[ dev ][ k ] !== undefined && m[ dev ][ k ] !== null && m[ dev ][ k ] !== '' ) { o[ k ] = m[ dev ][ k ]; } } );
					if ( Object.keys( o ).length ) { m[ dev ] = o; } else { delete m[ dev ]; }
				}
			} );
			return m;
		} );
		n.version = usesV5( n ) ? 5 : usesV4( n ) ? 4 : usesV3( n ) ? 3 : Math.min( n.version || 2, 2 );
		return n;
	}

	var EASE_WORDS = { smooth: __( 'smoothly', 'scroll-craft-wp' ), linear: __( 'at a steady pace', 'scroll-craft-wp' ), 'in': __( 'starting slowly', 'scroll-craft-wp' ), out: __( 'slowing to a stop', 'scroll-craft-wp' ), 'in-out': __( 'slow at both ends', 'scroll-craft-wp' ), expo: __( 'in a quick burst', 'scroll-craft-wp' ), back: __( 'with a small overshoot', 'scroll-craft-wp' ) };
	var FX_WORDS = { rise: __( 'rises from below', 'scroll-craft-wp' ), fade: __( 'fades in', 'scroll-craft-wp' ), scale: __( 'grows in', 'scroll-craft-wp' ), zoom: __( 'zooms in', 'scroll-craft-wp' ), 'slide-left': __( 'slides in from the right', 'scroll-craft-wp' ), 'slide-right': __( 'slides in from the left', 'scroll-craft-wp' ) };
	var KIND_WORDS = { heading: __( 'The heading', 'scroll-craft-wp' ), text: __( 'The paragraph', 'scroll-craft-wp' ), button: __( 'The button', 'scroll-craft-wp' ), image: __( 'The picture', 'scroll-craft-wp' ), stat: __( 'The number', 'scroll-craft-wp' ) };

	/** One plain sentence about what a layer does, so nobody has to read a timeline to know. */
	function describeLayer( l, i ) {
		var from = Math.round( layerFrom( l, i ) * 100 );
		var how = l.effect === 'reveal' ? __( 'is wiped in', 'scroll-craft-wp' ) : l.effect === 'kinetic' ? __( 'appears word by word', 'scroll-craft-wp' ) : l.type === 'stat' ? __( 'counts up', 'scroll-craft-wp' ) : ( FX_WORDS[ l.fx || 'rise' ] || FX_WORDS.rise );
		var s = ( KIND_WORDS[ l.type ] || KIND_WORDS.text ) + ' ' + how + ' ' + ( EASE_WORDS[ l.ease || 'smooth' ] || EASE_WORDS.smooth ) + ', ' +
			sprintf( /* translators: %d: percent of the way through the scroll */ __( 'starting %d%% of the way through', 'scroll-craft-wp' ), from );
		s += typeof l.to === 'number' ? sprintf( /* translators: %d: percent */ __( ' and leaving at %d%%.', 'scroll-craft-wp' ), Math.round( l.to * 100 ) ) : __( ' and staying until the end.', 'scroll-craft-wp' );
		if ( l.hidden ) { s += ' ' + __( 'It is hidden from the published page.', 'scroll-craft-wp' ); }
		return s;
	}

	/** Is a picture layer finished (a file and a description, or marked decorative)? */
	function pictureReady( l ) {
		return !! l.image && ( !! l.decorative || ( typeof l.alt === 'string' && l.alt.trim() !== '' ) );
	}

	var VPOS_OPTIONS = [ { value: '', label: __( 'Layout default', 'scroll-craft-wp' ) }, { value: 'top', label: __( 'Top', 'scroll-craft-wp' ) }, { value: 'middle', label: __( 'Middle', 'scroll-craft-wp' ) }, { value: 'bottom', label: __( 'Bottom', 'scroll-craft-wp' ) } ];
	var HALIGN_OPTIONS = [ { value: '', label: __( 'Same as desktop', 'scroll-craft-wp' ) }, { value: 'left', label: __( 'Left', 'scroll-craft-wp' ) }, { value: 'center', label: __( 'Centre', 'scroll-craft-wp' ) }, { value: 'right', label: __( 'Right', 'scroll-craft-wp' ) } ];
	var RATIO_OPTIONS = [ { value: 'auto', label: __( 'As uploaded (default)', 'scroll-craft-wp' ) }, { value: '1:1', label: '1:1' }, { value: '4:3', label: '4:3' }, { value: '3:2', label: '3:2' }, { value: '16:9', label: '16:9' }, { value: '21:9', label: '21:9' }, { value: '3:4', label: '3:4' }, { value: '2:3', label: '2:3' } ];
	var LAYOUTS = [
		{ value: 'stage', label: __( 'Text over the background (default)', 'scroll-craft-wp' ) },
		{ value: 'hero', label: __( 'Hero: big centred headline', 'scroll-craft-wp' ) },
		{ value: 'cta', label: __( 'Call to action', 'scroll-craft-wp' ) },
		{ value: 'split', label: __( 'Split screen: picture and text', 'scroll-craft-wp' ) },
		{ value: 'gallery', label: __( 'Gallery that scrolls sideways', 'scroll-craft-wp' ) },
		{ value: 'horizontal', label: __( 'Horizontal journey', 'scroll-craft-wp' ) },
		{ value: 'sequence', label: __( 'Sequence: one at a time', 'scroll-craft-wp' ) },
		{ value: 'typographic', label: __( 'Giant type', 'scroll-craft-wp' ) },
		{ value: 'parallax', label: __( 'Layered parallax', 'scroll-craft-wp' ) },
		{ value: 'product', label: __( 'Product showcase', 'scroll-craft-wp' ) },
		{ value: 'reveal', label: __( 'Picture reveal', 'scroll-craft-wp' ) },
	];

	var api = wp.apiFetch;
	var NS = '/scroll-craft/v1';
	var DEVICE_WIDTH = { desktop: '100%', tablet: '820px', mobile: '390px' };

	function cfg() { return window.ScrollCraftBlock || { i18n: {} }; }

	/** Layer label shown in the timeline when the person has not named it. */
	function plainLabel( l ) {
		var t = typeof l.text === 'string' ? l.text.trim() : '';
		if ( t === '' && l.type === 'image' ) { t = __( 'Picture', 'scroll-craft-wp' ); }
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
				onDevice: props.onDevice ? function ( d ) { latest.current.onDevice( d ); } : undefined,
			} );
			return function () { if ( inst.current ) { inst.current.destroy(); inst.current = null; } };
		}, [] );
		var key = JSON.stringify( [ rows, props.span, props.selected ] );
		wp.element.useEffect( function () {
			if ( inst.current ) { inst.current.update( { layers: rows, span: props.span, selected: props.selected } ); }
		}, [ key ] );
		/* One progress value for everything: when the preview position changes anywhere (Play, the preview's own slider, a click on the
		   track), the timeline's playhead follows, so the two can never show different percentages. */
		wp.element.useEffect( function () {
			if ( inst.current && typeof props.position === 'number' && inst.current.getProgress && Math.abs( inst.current.getProgress() - props.position ) > 0.001 ) { inst.current.setProgress( props.position ); }
		}, [ props.position ] );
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
					var todo = ( r.missing || [] ).map( function ( n ) { return n.label || ( n.filename ? n.role + ' (' + n.filename + ')' : n.role ); } );
					var fonts = r.fonts || [];
					info[ 1 ]( sprintf( /* translators: %s: shortcode */ __( 'Imported as a draft scene (%s). Choose it above to use it here.', 'scroll-craft-wp' ), r.shortcode ) +
						( todo.length ? ' ' + __( 'Still to choose: ', 'scroll-craft-wp' ) + todo.join( '; ' ) + '.' : '' ) +
						( fonts.length ? ' ' + __( 'Fonts named in this scene (install them yourself; none are downloaded): ', 'scroll-craft-wp' ) + fonts.join( ', ' ) + '.' : '' ) );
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

	/* In the block editor MediaUploadCheck asks the core data store whether this person may upload. The Studio is a plain admin page where
	   that question never gets an answer (so the Choose and Replace buttons never appeared); there the server has already said, in the
	   page's own settings, whether the person has the upload_files capability. */
	function studioUploadCheck() {
		var st = window.ScrollCraftStudio;
		if ( ! st ) { return be.MediaUploadCheck; }
		return function ( p ) { return st.canUpload ? el( Fragment, null, p.children ) : null; };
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
				studioUploadCheck(),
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

	/**
	 * The live preview: the real engine on the real server-rendered markup, in a sandboxed frame, scrubbed with the
	 * timeline playhead. Nothing is mounted until the person opens it, and the frame is destroyed when it closes.
	 */
	function LiveFrame( props ) {
		var host = wp.element.useRef( null );
		var inst = wp.element.useRef( null );
		var latest = wp.element.useRef( props );
		latest.current = props;
		var st = wp.element.useState( { note: '', busy: true } );
		var SIZES = props.sizes || { desktop: [ '100%', 440 ], tablet: [ '820px', 520 ], mobile: [ '390px', 640 ] };
		wp.element.useEffect( function () {
			if ( ! window.ScrollCraftPreview || ! host.current ) { st[ 1 ]( { note: __( 'The live preview could not load. Use "Edit text" instead.', 'scroll-craft-wp' ), busy: false } ); return undefined; }
			var d = SIZES[ latest.current.device ] || SIZES.desktop;
			inst.current = window.ScrollCraftPreview.create( host.current, {
				title: __( 'Live preview of this section', 'scroll-craft-wp' ), width: d[ 0 ], height: d[ 1 ],
				onState: function ( s ) { st[ 1 ]( { note: s.mounted ? '' : ( s.error ? __( 'The animation engine reported a problem, so this is how the section looks without it.', 'scroll-craft-wp' ) : '' ), busy: false } ); },
			} );
			return function () { if ( inst.current ) { inst.current.destroy(); inst.current = null; } };
		}, [] );
		var key = JSON.stringify( props.scene );
		wp.element.useEffect( function () {
			var live = true;
			var t = setTimeout( function () {
				api( { path: NS + '/scenes/preview', method: 'POST', data: { scene: latest.current.scene } } ).then( function ( r ) {
					if ( ! live || ! inst.current ) { return; }
					if ( ! r.ok ) {
						st[ 1 ]( { note: __( 'This section has settings that cannot be shown yet: ', 'scroll-craft-wp' ) + ( r.errors || [] ).slice( 0, 3 ).map( function ( e ) { return e.message; } ).join( ' ' ), busy: false } );
						inst.current.render( '', latest.current.position );
					} else if ( ! r.html ) {
						st[ 1 ]( { note: __( 'Nothing to show yet: every piece is hidden or empty.', 'scroll-craft-wp' ), busy: false } );
						inst.current.render( '', latest.current.position );
					} else {
						st[ 1 ]( { note: '', busy: false } );
						inst.current.render( r.html, latest.current.position );
					}
				} ).catch( function () {
					if ( live ) { st[ 1 ]( { note: __( 'The preview could not be loaded. Check your connection and try again.', 'scroll-craft-wp' ), busy: false } ); }
				} );
			}, 350 );
			return function () { live = false; clearTimeout( t ); };
		}, [ key, props.device ] );
		wp.element.useEffect( function () { if ( inst.current ) { inst.current.seek( props.position ); } }, [ props.position ] );
		wp.element.useEffect( function () {
			var d = SIZES[ props.device ] || SIZES.desktop;
			if ( inst.current ) { inst.current.size( d[ 0 ], d[ 1 ] ); }
		}, [ props.device ] );
		return el( 'div', { className: 'scroll-craft-live-wrap' },
			el( 'div', { ref: host } ),
			st[ 0 ].busy ? el( 'p', { className: 'scroll-craft-note', role: 'status' }, __( 'Loading the preview…', 'scroll-craft-wp' ) ) : null,
			st[ 0 ].note ? el( 'p', { className: 'scroll-craft-editor__warn', role: 'status' }, st[ 0 ].note ) : null );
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
			if ( l.type === 'image' ) {
				return el( 'p', { key: i, className: 'scroll-craft-editor__pic' + ( i === props.selected ? ' is-selected' : '' ), style: s, tabIndex: 0, onFocus: function () { props.onSelect( i ); } },
					pictureReady( l ) ? sprintf( /* translators: %s: the picture's description */ __( 'Picture: %s', 'scroll-craft-wp' ), l.decorative ? __( '(decoration)', 'scroll-craft-wp' ) : l.alt ) : __( 'Picture: not finished yet. Choose a file and describe it in the settings.', 'scroll-craft-wp' ) );
			}
			if ( l.type === 'stat' ) {
				return el( 'p', { key: i, className: 'scroll-craft-editor__pic' + ( i === props.selected ? ' is-selected' : '' ), style: s, tabIndex: 0, onFocus: function () { props.onSelect( i ); } },
					String( typeof l.value === 'number' ? l.value : 0 ) + ( l.suffix || '' ) + ' ' + ( l.text || '' ) );
			}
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
		var kind = l.type === 'heading' ? __( 'Heading', 'scroll-craft-wp' ) : l.type === 'button' ? __( 'Button', 'scroll-craft-wp' ) : l.type === 'image' ? __( 'Picture', 'scroll-craft-wp' ) : l.type === 'stat' ? __( 'Number', 'scroll-craft-wp' ) : __( 'Paragraph', 'scroll-craft-wp' );
		if ( t === '' && l.type === 'image' ) { return kind + ( pictureReady( l ) ? '' : ' (' + __( 'not finished', 'scroll-craft-wp' ) + ')' ); }
		if ( t === '' ) { return kind + ' (' + __( 'empty', 'scroll-craft-wp' ) + ')'; }
		return kind + ' “' + ( t.length > 22 ? t.slice( 0, 22 ) + '…' : t ) + '”';
	}

	function LayerEditor( props ) {
		var l = props.layer;
		var i = props.index;
		var set = function ( patch ) {
			var next = Object.assign( {}, l, patch );
			// A picture waits, hidden, until it has a file and a description; it then shows itself once.
			if ( next.type === 'image' && next.hidden && ! pictureReady( l ) && pictureReady( next ) ) { delete next.hidden; }
			props.onChange( next );
		};
		var fmt = wp.element.useRef( null );
		/* Wrap the selected words in ** (bold) or * (italic). Plain characters only: no HTML is ever stored. */
		function format( mark ) {
			var ctl = fmt.current && fmt.current.querySelector( 'textarea, input[type="text"]' );
			if ( ! ctl ) { return; }
			var a = ctl.selectionStart || 0;
			var b = ctl.selectionEnd || 0;
			if ( a === b ) { return; }
			var v = ctl.value;
			set( { text: v.slice( 0, a ) + mark + v.slice( a, b ) + mark + v.slice( b ) } );
		}
		var empty = l.type !== 'image' && typeof l.text === 'string' && l.text.trim() === '';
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
					{ value: 'image', label: __( 'Picture', 'scroll-craft-wp' ) },
					{ value: 'stat', label: __( 'Number that counts up', 'scroll-craft-wp' ) },
				],
				onChange: function ( v ) {
					var next = { type: v, text: l.text || '', from: l.from, to: l.to, effect: l.effect, name: l.name, hidden: l.hidden, ease: l.ease, fx: l.fx };
					if ( v === 'heading' ) { next.level = 2; }
					if ( v === 'button' ) { next.url = l.url || '/'; if ( next.effect !== 'rise' ) { next.effect = 'rise'; } }
					if ( v === 'image' ) { next.hidden = true; next.text = ''; if ( next.effect === 'kinetic' ) { next.effect = 'rise'; } }
					if ( v === 'stat' ) { next.value = typeof l.value === 'number' ? l.value : 100; next.effect = 'rise'; next.text = next.text || __( 'What it counts', 'scroll-craft-wp' ); }
					if ( v !== 'heading' && next.effect === 'kinetic' ) { next.effect = 'rise'; }
					Object.keys( next ).forEach( function ( k ) { if ( next[ k ] === undefined ) { delete next[ k ]; } } );
					props.onChange( next );
				},
			} ),
			l.type === 'image' ? el( Fragment, null,
				el( MediaPicker, { label: __( 'Picture', 'scroll-craft-wp' ), value: l.image, allowedTypes: [ 'image' ], onChange: function ( id ) { set( { image: id } ); } } ),
				el( c.ToggleControl, { label: __( 'Decoration only (no description needed)', 'scroll-craft-wp' ), help: __( 'Turn on only when the picture adds no information, for example a pattern.', 'scroll-craft-wp' ), checked: !! l.decorative, onChange: function ( v ) { set( v ? { decorative: true, alt: undefined } : { decorative: undefined } ); } } ),
				! l.decorative ? el( c.TextControl, { label: __( 'Describe the picture (alternative text)', 'scroll-craft-wp' ), help: __( 'Read aloud to people who cannot see it. Say what the picture shows, in a short sentence.', 'scroll-craft-wp' ), value: l.alt || '', maxLength: 250, onChange: function ( v ) { set( { alt: v.replace( /[<>]/g, '' ) || undefined } ); } } ) : null,
				el( c.TextControl, { label: __( 'Caption (optional)', 'scroll-craft-wp' ), value: l.text || '', maxLength: 160, onChange: function ( v ) { set( { text: v.replace( /[<>]/g, '' ) } ); } } ),
				! pictureReady( l ) ? el( c.Notice, { status: 'info', isDismissible: false }, __( 'This picture is not finished: choose a file and describe it. Until then it stays hidden from your page and the rest of the section still works.', 'scroll-craft-wp' ) ) : null
			) : null,
			l.type === 'stat' ? el( Fragment, null,
				el( c.TextControl, { label: __( 'Final number', 'scroll-craft-wp' ), type: 'number', min: 0, max: 999999999, value: String( typeof l.value === 'number' ? l.value : 0 ), onChange: function ( v ) { var n = Math.round( Number( v ) ); set( { value: isFinite( n ) ? clamp( n, 0, 999999999 ) : 0 } ); } } ),
				el( c.TextControl, { label: __( 'Before the number (for example $)', 'scroll-craft-wp' ), value: l.prefix || '', maxLength: 8, onChange: function ( v ) { set( { prefix: v.replace( /[<>]/g, '' ) || undefined } ); } } ),
				el( c.TextControl, { label: __( 'After the number (for example + or %)', 'scroll-craft-wp' ), value: l.suffix || '', maxLength: 8, onChange: function ( v ) { set( { suffix: v.replace( /[<>]/g, '' ) || undefined } ); } } )
			) : null,
			l.type === 'image' ? null : ( l.type === 'text' || l.type === 'heading' ) && props.inlineFormat && l.effect !== 'kinetic'
				? el( 'div', { ref: fmt },
					el( 'div', { className: 'scroll-craft-formatbar', role: 'group', 'aria-label': __( 'Format the selected words', 'scroll-craft-wp' ) },
						el( c.Button, { variant: 'secondary', size: 'small', onClick: function () { format( '**' ); }, label: __( 'Bold: select words first', 'scroll-craft-wp' ), showTooltip: true }, el( 'strong', null, 'B' ) ),
						el( c.Button, { variant: 'secondary', size: 'small', onClick: function () { format( '*' ); }, label: __( 'Italic: select words first', 'scroll-craft-wp' ), showTooltip: true }, el( 'em', null, 'I' ) ) ),
					l.type === 'text'
						? el( c.TextareaControl, { label: __( 'Text', 'scroll-craft-wp' ), value: l.text, rows: 3, maxLength: 600, help: __( 'Select words, then press B or I. They are stored as **bold** and *italic*.', 'scroll-craft-wp' ), onChange: function ( v ) { set( { text: v } ); } } )
						: el( c.TextControl, { label: __( 'Text', 'scroll-craft-wp' ), value: l.text, maxLength: 160, help: __( 'Select words, then press B or I.', 'scroll-craft-wp' ), onChange: function ( v ) { set( { text: v } ); } } ) )
				: l.type === 'text'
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
					.concat( l.type !== 'button' && l.type !== 'stat' ? [ { value: 'reveal', label: __( 'Wipe in', 'scroll-craft-wp' ) } ] : [] )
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
			} ),
			el( 'p', { className: 'scroll-craft-layer__desc' }, describeLayer( l, i ) ),
			el( c.PanelBody, { title: __( 'Size, alignment, grouping and placement (advanced)', 'scroll-craft-wp' ), initialOpen: false },
				l.type !== 'image' ? el( Fragment, null,
					el( c.ToggleControl, { label: __( 'Show together with the piece above', 'scroll-craft-wp' ), help: __( 'Sequence arrangement: shares the previous piece\'s step and keeps its own timing.', 'scroll-craft-wp' ), checked: !! l.together, disabled: i === 0, onChange: function ( v ) { set( { together: v ? true : undefined } ); } } ),
					el( c.RangeControl, { label: __( 'Size of this piece (% of normal)', 'scroll-craft-wp' ), value: typeof l.textSize === 'number' ? Math.round( l.textSize * 100 ) : 100, min: 50, max: 250, allowReset: true, resetFallbackValue: 100, onChange: function ( v ) { set( { textSize: ! v || v === 100 ? undefined : v / 100 } ); } } ),
					el( c.SelectControl, { label: __( 'Alignment of this piece', 'scroll-craft-wp' ), value: l.align || '', options: [ { value: '', label: __( 'Same as the section', 'scroll-craft-wp' ) }, { value: 'left', label: __( 'Left', 'scroll-craft-wp' ) }, { value: 'center', label: __( 'Centre', 'scroll-craft-wp' ) }, { value: 'right', label: __( 'Right', 'scroll-craft-wp' ) } ], onChange: function ( v ) { set( { align: v || undefined } ); } } )
				) : el( Fragment, null,
					el( c.RangeControl, { label: __( 'Picture position, across (%)', 'scroll-craft-wp' ), help: __( 'Layered parallax arrangement. The picture always stays on screen.', 'scroll-craft-wp' ), value: typeof l.x === 'number' ? l.x : 0, min: 0, max: 100, allowReset: true, resetFallbackValue: undefined, onChange: function ( v ) { set( { x: typeof v === 'number' ? v : undefined } ); } } ),
					el( c.RangeControl, { label: __( 'Picture position, down (%)', 'scroll-craft-wp' ), value: typeof l.y === 'number' ? l.y : 0, min: 0, max: 100, allowReset: true, resetFallbackValue: undefined, onChange: function ( v ) { set( { y: typeof v === 'number' ? v : undefined } ); } } ),
					el( c.RangeControl, { label: __( 'Picture width (% of the screen)', 'scroll-craft-wp' ), value: typeof l.w === 'number' ? l.w : 30, min: 8, max: 100, allowReset: true, resetFallbackValue: undefined, onChange: function ( v ) { set( { w: typeof v === 'number' ? v : undefined } ); } } ) ) ),
			el( c.PanelBody, { title: __( 'More animation options', 'scroll-craft-wp' ), initialOpen: false },
				el( c.SelectControl, { label: __( 'Feel of the movement', 'scroll-craft-wp' ), help: __( 'Changes how the movement feels, never when it happens.', 'scroll-craft-wp' ), value: l.ease || 'smooth',
					options: [ { value: 'smooth', label: __( 'Smooth (default)', 'scroll-craft-wp' ) }, { value: 'linear', label: __( 'Steady', 'scroll-craft-wp' ) }, { value: 'in', label: __( 'Starts slow', 'scroll-craft-wp' ) }, { value: 'out', label: __( 'Ends slow', 'scroll-craft-wp' ) }, { value: 'in-out', label: __( 'Slow at both ends', 'scroll-craft-wp' ) }, { value: 'expo', label: __( 'Quick burst', 'scroll-craft-wp' ) }, { value: 'back', label: __( 'Overshoots a little', 'scroll-craft-wp' ) } ],
					onChange: function ( v ) { set( { ease: v === 'smooth' ? undefined : v } ); } } ),
				l.effect !== 'reveal' && l.effect !== 'kinetic' ? el( c.SelectControl, { label: __( 'Direction it comes from', 'scroll-craft-wp' ), value: l.fx || 'rise',
					options: [ { value: 'rise', label: __( 'From below (default)', 'scroll-craft-wp' ) }, { value: 'fade', label: __( 'Just fade', 'scroll-craft-wp' ) }, { value: 'scale', label: __( 'Grow in', 'scroll-craft-wp' ) }, { value: 'zoom', label: __( 'Zoom in', 'scroll-craft-wp' ) }, { value: 'slide-left', label: __( 'From the right', 'scroll-craft-wp' ) }, { value: 'slide-right', label: __( 'From the left', 'scroll-craft-wp' ) } ],
					onChange: function ( v ) { set( { fx: v === 'rise' ? undefined : v } ); } } ) : null,
				l.type === 'image' && l.effect === 'reveal' ? el( c.SelectControl, { label: __( 'Wipe direction', 'scroll-craft-wp' ), value: l.direction || 'up',
					options: [ { value: 'up', label: __( 'Upwards', 'scroll-craft-wp' ) }, { value: 'down', label: __( 'Downwards', 'scroll-craft-wp' ) }, { value: 'left', label: __( 'From the left', 'scroll-craft-wp' ) }, { value: 'right', label: __( 'From the right', 'scroll-craft-wp' ) }, { value: 'iris', label: __( 'Opens from the middle', 'scroll-craft-wp' ) } ],
					onChange: function ( v ) { set( { direction: v === 'up' ? undefined : v } ); } } ) : null,
				l.type === 'image' ? el( Fragment, null,
					el( c.RangeControl, { label: __( 'Depth (parallax)', 'scroll-craft-wp' ), help: __( 'Positive moves faster than the page, negative slower. 0 keeps it still.', 'scroll-craft-wp' ), value: Math.round( ( l.depth || 0 ) * 100 ), min: -60, max: 60, allowReset: true, resetFallbackValue: 0, onChange: function ( v ) { set( { depth: v ? v / 100 : undefined } ); } } ),
					el( c.RangeControl, { label: __( 'Grow or shrink to (% size)', 'scroll-craft-wp' ), value: typeof l.scaleTo === 'number' ? Math.round( l.scaleTo * 100 ) : 100, min: 50, max: 250, allowReset: true, resetFallbackValue: 100, onChange: function ( v ) { set( { scaleTo: ! v || v === 100 ? undefined : v / 100 } ); } } ),
					el( c.RangeControl, { label: __( 'Turn by (degrees)', 'scroll-craft-wp' ), value: l.rotateTo || 0, min: -30, max: 30, allowReset: true, resetFallbackValue: 0, onChange: function ( v ) { set( { rotateTo: v ? v : undefined } ); } } )
				) : null )
		);
	}

	/**
	 * All of the editing state and handlers for one scene. Used by the block (Edit, below) and by the Scene Studio
	 * (assets/studio.js), so both edit the same scene model with the same code. `setAttributes( { scene } )` is the only write.
	 */
	function useSceneEditor( attributes, setAttributes ) {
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
		var ms = wp.element.useState( 'edit' );
		var mode = ms[ 0 ];
		var setMode = ms[ 1 ];
		var pl = wp.element.useState( false );
		var playing = pl[ 0 ];
		var setPlaying = pl[ 1 ];
		/* Play: sweep the playhead from the start to the end over about six seconds (live preview only). */
		wp.element.useEffect( function () {
			if ( ! playing ) { return undefined; }
			var start = null;
			var from = position >= 0.98 ? 0 : position;
			var raf = 0;
			function tick( t ) {
				if ( start === null ) { start = t; }
				var p = Math.min( 1, from + ( t - start ) / 6000 * ( 1 - from ) );
				setPosition( p );
				if ( p < 1 ) { raf = requestAnimationFrame( tick ); } else { setPlaying( false ); }
			}
			raf = requestAnimationFrame( tick );
			return function () { cancelAnimationFrame( raf ); };
		}, [ playing ] );

		function update( patch ) {
			setAttributes( { scene: withVersion( Object.assign( {}, scene, patch ) ) } );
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
			setAttributes( { scene: withVersion( next ) } );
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

		var design = scene.design || {};
		function updateDesign( patch ) {
			update( { design: Object.assign( {}, scene.design || {}, patch ) } );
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

		return {
			applyPreset: applyPreset,
			applyScene: applyScene,
			bg: bg,
			design: design,
			device: device,
			ds: ds,
			duplicateLayer: duplicateLayer,
			hiddenCount: hiddenCount,
			layers: layers,
			mode: mode,
			ms: ms,
			ns: ns,
			onTimeline: onTimeline,
			openSettings: openSettings,
			palette: palette,
			pl: pl,
			playing: playing,
			position: position,
			ps: ps,
			removeLayer: removeLayer,
			scene: scene,
			selected: selected,
			setDevice: setDevice,
			setLayers: setLayers,
			setMode: setMode,
			setPlaying: setPlaying,
			setPosition: setPosition,
			setSelected: setSelected,
			setSpan: setSpan,
			setText: setText,
			spanFor: spanFor,
			ss: ss,
			swatches: swatches,
			update: update,
			updateBackground: updateBackground,
			updateDesign: updateDesign,
			updatePalette: updatePalette,
		};
	}

	/** The settings panels (everything the sidebar shows). `ctx.hideTimeline` leaves out the Timeline panel for the Studio, which shows it full width. */
	function Inspector( props ) {
		var ctx = props.ctx;
		var applyPreset = ctx.applyPreset;
		var applyScene = ctx.applyScene;
		var bg = ctx.bg;
		var design = ctx.design;
		var device = ctx.device;
		var duplicateLayer = ctx.duplicateLayer;
		var hiddenCount = ctx.hiddenCount;
		var layers = ctx.layers;
		var onTimeline = ctx.onTimeline;
		var palette = ctx.palette;
		var position = ctx.position;
		var removeLayer = ctx.removeLayer;
		var scene = ctx.scene;
		var selected = ctx.selected;
		var setDevice = ctx.setDevice;
		var setLayers = ctx.setLayers;
		var setPosition = ctx.setPosition;
		var setSelected = ctx.setSelected;
		var setSpan = ctx.setSpan;
		var spanFor = ctx.spanFor;
		var swatches = ctx.swatches;
		var update = ctx.update;
		var updateBackground = ctx.updateBackground;
		var updateDesign = ctx.updateDesign;
		var updatePalette = ctx.updatePalette;
		return el(
			Fragment,
			null,
				ctx.hideTimeline ? null : el(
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
							inlineFormat: !! scene.inlineFormat,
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
						? el( 'div', { className: 'scroll-craft-addrow', role: 'group', 'aria-label': __( 'Add a layer', 'scroll-craft-wp' ) },
							el( c.Button, { variant: 'secondary', onClick: function () { setLayers( layers.concat( [ { type: 'text', text: __( 'New text', 'scroll-craft-wp' ) } ] ) ); setSelected( layers.length ); } }, __( 'Add text', 'scroll-craft-wp' ) ),
							el( c.Button, { variant: 'secondary', onClick: function () { setLayers( layers.concat( [ { type: 'image', hidden: true, text: '' } ] ) ); setSelected( layers.length ); } }, __( 'Add picture', 'scroll-craft-wp' ) ),
							el( c.Button, { variant: 'secondary', onClick: function () { setLayers( layers.concat( [ { type: 'stat', value: 100, text: __( 'What it counts', 'scroll-craft-wp' ) } ] ) ); setSelected( layers.length ); } }, __( 'Add number', 'scroll-craft-wp' ) ) )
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
							el( 'p', { className: 'scroll-craft-note' }, __( 'The video is scrubbed by scrolling, not played. Best: MP4 (H.264), no sound, 5 to 15 seconds, about 1280 px wide, with a keyframe every 8 frames (ffmpeg: -g 8). A normal video seeks about eight times slower and feels choppy. Always set a cover picture. See docs/VIDEO-GUIDE.md.', 'scroll-craft-wp' ) ),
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
					el( c.SelectControl, { label: __( 'Arrangement', 'scroll-craft-wp' ), help: __( 'Changes how the pieces are arranged. Timing always comes from each layer. If something looks off, pick "Text over the background".', 'scroll-craft-wp' ), value: scene.layout || 'stage', options: LAYOUTS, onChange: function ( v ) { update( { layout: v === 'stage' ? undefined : v } ); } } ),
					el( c.ToggleControl, { label: __( 'Let visitors turn motion off', 'scroll-craft-wp' ), help: __( 'Adds a small "Pause animations" button. Reduced-motion settings are always respected.', 'scroll-craft-wp' ), checked: !! scene.motionControl, onChange: function ( v ) { update( { motionControl: v ? true : undefined } ); } } ),
					el( c.ToggleControl, { label: __( 'Allow bold and italic in text', 'scroll-craft-wp' ), help: __( 'Adds B and I buttons to headings and paragraphs. Nothing else is allowed, and no HTML is stored.', 'scroll-craft-wp' ), checked: !! scene.inlineFormat, onChange: function ( v ) { update( { inlineFormat: v ? true : undefined } ); } } ),
					el( c.RangeControl, { label: sprintf( /* translators: %s: device name */ __( 'Scroll length (screens), %s', 'scroll-craft-wp' ), device ), help: __( 'How much scrolling the animation takes. Tablet and mobile use the desktop number unless you set their own (use the device buttons in the timeline).', 'scroll-craft-wp' ), value: spanFor( device ), min: 1.5, max: 8, step: 0.5, allowReset: true, resetFallbackValue: device === 'desktop' ? 3 : undefined, onChange: function ( v ) { setSpan( device, v ); } } ),
					device !== 'desktop' && scene.spans && typeof scene.spans[ device ] === 'number'
						? el( c.Button, { variant: 'link', onClick: function () { var sp = Object.assign( {}, scene.spans ); delete sp[ device ]; update( { spans: Object.keys( sp ).length ? sp : undefined } ); } }, __( 'Use the desktop length again', 'scroll-craft-wp' ) )
						: null,
					el( c.SelectControl, {
						label: __( 'Text position (side)', 'scroll-craft-wp' ),
						value: scene.align || 'left',
						options: [ { value: 'left', label: __( 'Left', 'scroll-craft-wp' ) }, { value: 'center', label: __( 'Centre', 'scroll-craft-wp' ) }, { value: 'right', label: __( 'Right', 'scroll-craft-wp' ) } ],
						onChange: function ( v ) { update( { align: v } ); },
					} ),
					el( c.SelectControl, { label: __( 'Text height on the screen', 'scroll-craft-wp' ), help: __( 'Text over the background, Hero, Call to action and Giant type. "Layout default" keeps the bottom.', 'scroll-craft-wp' ), value: design.vpos || '', options: VPOS_OPTIONS, onChange: function ( v ) { updateDesign( { vpos: v || undefined } ); } } ),
					el( c.PanelBody, { title: __( 'Tablet and mobile text position', 'scroll-craft-wp' ), initialOpen: false },
						el( c.SelectControl, { label: __( 'Tablet: height', 'scroll-craft-wp' ), value: design.vposTablet || '', options: VPOS_OPTIONS, onChange: function ( v ) { updateDesign( { vposTablet: v || undefined } ); } } ),
						el( c.SelectControl, { label: __( 'Tablet: side', 'scroll-craft-wp' ), value: design.alignTablet || '', options: HALIGN_OPTIONS, onChange: function ( v ) { updateDesign( { alignTablet: v || undefined } ); } } ),
						el( c.SelectControl, { label: __( 'Mobile: height', 'scroll-craft-wp' ), value: design.vposMobile || '', options: VPOS_OPTIONS, onChange: function ( v ) { updateDesign( { vposMobile: v || undefined } ); } } ),
						el( c.SelectControl, { label: __( 'Mobile: side', 'scroll-craft-wp' ), value: design.alignMobile || '', options: HALIGN_OPTIONS, onChange: function ( v ) { updateDesign( { alignMobile: v || undefined } ); } } ) ),
					el( c.RangeControl, { label: __( 'Text size for the whole section (% of normal)', 'scroll-craft-wp' ), value: typeof design.scale === 'number' ? Math.round( design.scale * 100 ) : 100, min: 50, max: 160, allowReset: true, resetFallbackValue: 100, onChange: function ( v ) { updateDesign( { scale: ! v || v === 100 ? undefined : v / 100 } ); } } ),
					el( c.SelectControl, { label: __( 'Numbers that count up', 'scroll-craft-wp' ), value: design.stats || 'stack', options: [ { value: 'stack', label: __( 'One below the other (default)', 'scroll-craft-wp' ) }, { value: 'row', label: __( 'In a row (wraps on small screens)', 'scroll-craft-wp' ) }, { value: 'grid', label: __( 'In a grid', 'scroll-craft-wp' ) } ], onChange: function ( v ) { updateDesign( { stats: v === 'stack' ? undefined : v, statCols: v === 'grid' ? ( design.statCols || 2 ) : undefined } ); } } ),
					design.stats === 'grid' ? el( c.RangeControl, { label: __( 'Grid columns', 'scroll-craft-wp' ), value: design.statCols || 2, min: 1, max: 4, onChange: function ( v ) { updateDesign( { statCols: v } ); } } ) : null,
					scene.layout === 'split' ? el( c.RangeControl, { label: __( 'Picture share of the screen (%)', 'scroll-craft-wp' ), value: design.split || 50, min: 25, max: 75, allowReset: true, resetFallbackValue: 50, onChange: function ( v ) { updateDesign( { split: ! v || v === 50 ? undefined : v } ); } } ) : null,
					[ 'split', 'gallery', 'horizontal', 'reveal', 'product' ].indexOf( scene.layout ) >= 0 ? el( Fragment, null,
						el( c.SelectControl, { label: __( 'Picture shape', 'scroll-craft-wp' ), value: design.ratio || 'auto', options: RATIO_OPTIONS, onChange: function ( v ) { updateDesign( { ratio: v === 'auto' ? undefined : v, fit: v === 'auto' ? undefined : design.fit } ); } } ),
						el( c.RangeControl, { label: __( 'Picture height (% of the screen)', 'scroll-craft-wp' ), value: design.mediaHeight || 70, min: 30, max: 90, allowReset: true, resetFallbackValue: undefined, onChange: function ( v ) { updateDesign( { mediaHeight: v || undefined } ); } } ),
						design.ratio && design.ratio !== 'auto' ? el( c.SelectControl, { label: __( 'When cropping', 'scroll-craft-wp' ), value: design.fit || 'cover', options: [ { value: 'cover', label: __( 'Fill the shape (crop the edges)', 'scroll-craft-wp' ) }, { value: 'contain', label: __( 'Show the whole picture', 'scroll-craft-wp' ) } ], onChange: function ( v ) { updateDesign( { fit: v === 'cover' ? undefined : v } ); } } ) : null
					) : null,
					el( c.PanelBody, { title: __( 'Typography (advanced)', 'scroll-craft-wp' ), initialOpen: false },
						el( 'p', { className: 'scroll-craft-layer__desc' }, __( 'Names a font that is already on your site; nothing is downloaded. Empty keeps your theme\'s font.', 'scroll-craft-wp' ) ),
						[ [ 'heading', __( 'Headings', 'scroll-craft-wp' ) ], [ 'body', __( 'Paragraphs', 'scroll-craft-wp' ) ] ].map( function ( pair ) {
							var t = design[ pair[ 0 ] ] || {};
							function setT( patch ) { var d = {}; d[ pair[ 0 ] ] = Object.assign( {}, t, patch ); updateDesign( d ); }
							return el( Fragment, { key: pair[ 0 ] },
								el( c.TextControl, { label: sprintf( /* translators: %s: headings or paragraphs */ __( '%s: font family', 'scroll-craft-wp' ), pair[ 1 ] ), value: t.font || '', maxLength: 60, onChange: function ( v ) { setT( { font: /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$/.test( v ) ? v : undefined } ); } } ),
								el( c.SelectControl, { label: sprintf( /* translators: %s: headings or paragraphs */ __( '%s: weight', 'scroll-craft-wp' ), pair[ 1 ] ), value: String( t.weight || '' ), options: [ { value: '', label: __( 'Default', 'scroll-craft-wp' ) } ].concat( [ 300, 400, 500, 600, 700, 800, 900 ].map( function ( w ) { return { value: String( w ), label: String( w ) }; } ) ), onChange: function ( v ) { setT( { weight: v ? parseInt( v, 10 ) : undefined } ); } } ) );
						} ) ),
					[ [ 'canvas', __( 'Background colour', 'scroll-craft-wp' ) ], [ 'ink', __( 'Text colour', 'scroll-craft-wp' ) ], [ 'accent', __( 'Accent colour (buttons)', 'scroll-craft-wp' ) ] ].map( function ( pair ) {
						return el(
							'div',
							{ key: pair[ 0 ], style: { marginBottom: '12px' } },
							el( 'p', { style: { margin: '0 0 4px', fontWeight: 600 } }, pair[ 1 ] ),
							el( c.ColorPalette, { colors: swatches, value: palette[ pair[ 0 ] ], enableAlpha: false, clearable: true, onChange: function ( v ) { updatePalette( pair[ 0 ], /^#[0-9a-fA-F]{3,6}$/.test( v || '' ) ? v : undefined ); } } )
						);
					} )
				),
				ctx.hideShare ? null : el(
					c.PanelBody,
					{ title: __( 'Reuse, export and import', 'scroll-craft-wp' ), initialOpen: false },
					el( SharePanel, { scene: scene, onApplyScene: applyScene } )
				)
		);
	}

	/** The preview area: mode bar, static or live preview, help and warnings, preview position. */
	function Canvas( props ) {
		var ctx = props.ctx;
		var device = ctx.device;
		var layers = ctx.layers;
		var mode = ctx.mode;
		var ns = ctx.ns;
		var openSettings = ctx.openSettings;
		var playing = ctx.playing;
		var position = ctx.position;
		var scene = ctx.scene;
		var selected = ctx.selected;
		var setMode = ctx.setMode;
		var setPlaying = ctx.setPlaying;
		var setPosition = ctx.setPosition;
		var setSelected = ctx.setSelected;
		var setText = ctx.setText;
		var blockProps = props.blockProps;
		return el(
			Fragment,
			null,
			el(
				'div',
				blockProps,
				el( 'div', { className: 'scroll-craft-modebar', role: 'group', 'aria-label': __( 'Preview mode', 'scroll-craft-wp' ) },
					el( c.Button, { variant: mode === 'edit' ? 'primary' : 'secondary', size: 'small', 'aria-pressed': mode === 'edit' ? 'true' : 'false', onClick: function () { setMode( 'edit' ); setPlaying( false ); } }, __( 'Edit text', 'scroll-craft-wp' ) ),
					el( c.Button, { variant: mode === 'live' ? 'primary' : 'secondary', size: 'small', 'aria-pressed': mode === 'live' ? 'true' : 'false', onClick: function () { setMode( 'live' ); } }, __( 'Live preview', 'scroll-craft-wp' ) ),
					mode === 'live' ? el( c.Button, { variant: 'tertiary', size: 'small', onClick: function () { setPlaying( ! playing ); } }, playing ? __( 'Pause', 'scroll-craft-wp' ) : __( 'Play through', 'scroll-craft-wp' ) ) : null ),
				mode === 'live'
					? el( LiveFrame, { scene: scene, position: position, device: device } )
					: el( Preview, { scene: scene, position: position, device: device, selected: selected, onSelect: setSelected, onText: setText } ),
				el(
					'div',
					{ className: 'scroll-craft-editor__preview' },
					ns[ 0 ] ? el( 'p', { className: 'scroll-craft-note', role: 'status' }, ns[ 0 ] ) : null,
					el(
						'p',
						{ className: 'scroll-craft-editor__help' },
						mode === 'live' ? __( 'This is the real animation. Drag the Preview position slider below or the playhead in the Timeline to scrub through it. ', 'scroll-craft-wp' ) : __( 'Click text above to edit it. Use the Timeline in the block settings to change when each piece appears. ', 'scroll-craft-wp' ),
						el( c.Button, { variant: 'link', onClick: openSettings }, __( 'Open block settings', 'scroll-craft-wp' ) )
					),
					layers.some( function ( l ) { return l.type !== 'image' && typeof l.text === 'string' && l.text.trim() === ''; } )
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

	function Edit( props ) {
		var ctx = useSceneEditor( props.attributes, props.setAttributes );
		var blockProps = be.useBlockProps();
		return el(
			Fragment,
			null,
			el( be.InspectorControls, null, el( Inspector, { ctx: ctx } ) ),
			el( Canvas, { ctx: ctx, blockProps: blockProps } )
		);
	}

	/* The pieces below are also used by the Scene Studio (assets/studio.js); the block keeps working exactly as before. */
	window.ScrollCraftParts = { useSceneEditor: useSceneEditor, Inspector: Inspector, Canvas: Canvas, Timeline: Timeline, LiveFrame: LiveFrame, Preview: Preview, LayerEditor: LayerEditor, MediaPicker: MediaPicker, SharePanel: SharePanel, PresetPanel: PresetPanel, withVersion: withVersion, describeLayer: describeLayer, plainLabel: plainLabel };

	registerBlockType( 'scroll-craft/section', {
		edit: Edit,
		save: function () {
			return null;
		},
	} );
}( window.wp ) );
