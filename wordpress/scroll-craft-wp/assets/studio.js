/**
 * Scroll Craft Studio: a dedicated workspace for one scene.
 *
 * Plain JavaScript on purpose (no build step, no npm dependencies); it only uses the packages WordPress provides on `wp`.
 *
 * One scene model, one editing implementation: the block's editor script exposes its editing code as
 * window.ScrollCraftParts (useSceneEditor, Inspector, Timeline, LiveFrame, MediaPicker). The Studio drives those with the same
 * scene object the block stores, so a scene edited here is exactly a scene edited in the block editor. This file adds only the
 * workspace around them: the header, undo and redo, saving, the Beginner panel, the layer list, the help drawer and the
 * "Use this scene" panel. It never talks to the database directly: it reads and writes the scene post through WordPress'
 * REST API (the person's own permissions apply) and validates through the plugin's own validator before it saves.
 */
( function ( wp ) {
	'use strict';

	var P = window.ScrollCraftParts;
	var cfg = window.ScrollCraftStudio || {};
	var root = document.getElementById( 'scroll-craft-studio' );
	if ( ! root ) { return; }
	var el = wp.element.createElement;
	var Fragment = wp.element.Fragment;
	var useState = wp.element.useState;
	var useEffect = wp.element.useEffect;
	var useRef = wp.element.useRef;
	var __ = wp.i18n.__;
	var sprintf = wp.i18n.sprintf;
	var _n = wp.i18n._n;
	var c = wp.components;
	var api = wp.apiFetch;
	var NS = '/scroll-craft/v1';
	/* Outside the block editor nothing supplies the Media Library dialog to the block editor's MediaUpload, so the Choose and Replace
	   buttons were missing. The Studio supplies it from @wordpress/media-utils (wp_enqueue_media() loads the dialog itself). */
	if ( wp.hooks && wp.mediaUtils && wp.mediaUtils.MediaUpload ) {
		wp.hooks.addFilter( 'editor.MediaUpload', 'scroll-craft/studio-media-upload', function () { return wp.mediaUtils.MediaUpload; } );
	}
	var urls = cfg.urls || {};

	if ( ! P || ! wp.blocks || ! wp.blockEditor ) {
		root.innerHTML = '';
		var p0 = document.createElement( 'p' );
		p0.className = 'scroll-craft-studio__fail';
		p0.textContent = __( 'The Studio could not start because part of WordPress did not load. Reload the page. If it keeps happening, edit this scene in the block editor instead.', 'scroll-craft-wp' );
		root.appendChild( p0 );
		return;
	}

	/* The saved form of the block: one comment holding the scene as JSON, escaped the way WordPress's own serializer does it. */
	function blockMarkup( scene ) {
		var json = JSON.stringify( { scene: scene } )
			.replace( /--/g, '\\u002d\\u002d' ).replace( /</g, '\\u003c' ).replace( />/g, '\\u003e' ).replace( /&/g, '\\u0026' ).replace( /\\"/g, '\\u0022' );
		return '<!-- wp:scroll-craft/section ' + json + ' /-->';
	}
	function clone( o ) { return JSON.parse( JSON.stringify( o ) ); }
	function messageOf( e ) {
		if ( e && e.errors && e.errors.length ) {
			return e.errors.slice( 0, 4 ).map( function ( x ) { return ( x.path ? x.path + ': ' : '' ) + x.message; } ).join( ' · ' );
		}
		return ( e && e.message ) || __( 'Something went wrong.', 'scroll-craft-wp' );
	}
	function isTyping() {
		var a = document.activeElement;
		return !! a && ( a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable );
	}

	/* ---------------------------------------------------------------------------------------------------- the draft (state, history) */

	/** Scene history for undo and redo. Rapid edits (typing, dragging a slider) are merged into one step. */
	function useHistory( initial ) {
		var st = useState( { scene: initial, past: [], future: [], at: 0 } );
		var s = st[ 0 ];
		var ref = useRef( s );
		ref.current = s;
		function commit( next, merge ) {
			var cur = ref.current;
			var now = Date.now();
			var past = cur.past;
			if ( ! ( merge && now - cur.at < 700 && past.length ) ) { past = past.concat( [ cur.scene ] ).slice( -80 ); }
			var n = { scene: next, past: past, future: [], at: now };
			ref.current = n;
			st[ 1 ]( n );
		}
		function undo() {
			var cur = ref.current;
			if ( ! cur.past.length ) { return null; }
			var prev = cur.past[ cur.past.length - 1 ];
			var n = { scene: prev, past: cur.past.slice( 0, -1 ), future: [ cur.scene ].concat( cur.future ), at: 0 };
			ref.current = n;
			st[ 1 ]( n );
			return prev;
		}
		function redo() {
			var cur = ref.current;
			if ( ! cur.future.length ) { return null; }
			var nxt = cur.future[ 0 ];
			var n = { scene: nxt, past: cur.past.concat( [ cur.scene ] ), future: cur.future.slice( 1 ), at: 0 };
			ref.current = n;
			st[ 1 ]( n );
			return nxt;
		}
		return { scene: s.scene, canUndo: s.past.length > 0, canRedo: s.future.length > 0, commit: commit, undo: undo, redo: redo, ref: ref };
	}

	/* ---------------------------------------------------------------------------------------------------- small pieces */

	function Seg( props ) {
		return el( 'div', { className: 'sc-seg', role: 'group', 'aria-label': props.label },
			props.options.map( function ( o ) {
				return el( 'button', {
					key: o.value, type: 'button', className: 'sc-seg__btn' + ( props.value === o.value ? ' is-on' : '' ),
					'aria-pressed': props.value === o.value ? 'true' : 'false', onClick: function () { props.onChange( o.value ); },
				}, o.icon ? el( 'span', { className: 'dashicons ' + o.icon, 'aria-hidden': 'true' } ) : null, el( 'span', null, o.label ) );
			} ) );
	}

	function Section( props ) {
		return el( 'section', { className: 'sc-sec' }, el( 'h3', { className: 'sc-sec__title' }, props.title ),
			props.help ? el( 'p', { className: 'sc-sec__help' }, props.help ) : null, props.children );
	}

	/* ---------------------------------------------------------------------------------------------------- beginner panel */

	var MOVES = [
		{ value: 'rise', label: __( 'Rise', 'scroll-craft-wp' ), help: __( 'Fades in while moving up a little.', 'scroll-craft-wp' ) },
		{ value: 'fade', label: __( 'Fade', 'scroll-craft-wp' ), help: __( 'Fades in without moving.', 'scroll-craft-wp' ) },
		{ value: 'grow', label: __( 'Grow', 'scroll-craft-wp' ), help: __( 'Starts small and grows to full size.', 'scroll-craft-wp' ) },
		{ value: 'slide', label: __( 'Slide in', 'scroll-craft-wp' ), help: __( 'Slides in from the side.', 'scroll-craft-wp' ) },
		{ value: 'wipe', label: __( 'Wipe', 'scroll-craft-wp' ), help: __( 'Is uncovered from left to right.', 'scroll-craft-wp' ) },
		{ value: 'words', label: __( 'Word by word', 'scroll-craft-wp' ), help: __( 'Headlines appear one word at a time.', 'scroll-craft-wp' ) },
	];
	var PACES = [ { value: 5, label: __( 'Slow', 'scroll-craft-wp' ) }, { value: 3, label: __( 'Medium', 'scroll-craft-wp' ) }, { value: 2, label: __( 'Quick', 'scroll-craft-wp' ) } ];

	function currentMove( layers ) {
		var h = layers.filter( function ( l ) { return l.type === 'heading' || l.type === 'text'; } )[ 0 ];
		if ( ! h ) { return 'rise'; }
		if ( h.effect === 'kinetic' ) { return 'words'; }
		if ( h.effect === 'reveal' ) { return 'wipe'; }
		return { fade: 'fade', scale: 'grow', zoom: 'grow', 'slide-left': 'slide', 'slide-right': 'slide' }[ h.fx || 'rise' ] || 'rise';
	}
	function applyMove( layers, move ) {
		return layers.map( function ( l ) {
			var n = Object.assign( {}, l );
			if ( l.type === 'image' ) { return n; }
			var textual = l.type === 'heading' || l.type === 'text';
			delete n.fx;
			n.effect = 'rise';
			if ( move === 'fade' ) { n.fx = 'fade'; }
			else if ( move === 'grow' ) { n.fx = 'scale'; }
			else if ( move === 'slide' ) { n.fx = 'slide-left'; }
			else if ( move === 'wipe' && textual ) { n.effect = 'reveal'; }
			else if ( move === 'words' && l.type === 'heading' ) { n.effect = 'kinetic'; }
			return n;
		} );
	}

	/** Which of the things a template asked the person to add are still missing. */
	function missingNeeds( scene ) {
		var bg = scene.background || {};
		var layers = scene.layers || [];
		return ( cfg.needs || [] ).filter( function ( n ) {
			if ( n.role === 'background.image' ) { return bg.type !== 'image' || ! bg.image; }
			if ( n.role === 'background.video' ) { return bg.type !== 'video' || ! bg.video; }
			if ( n.role === 'background.poster' ) { return ! bg.poster; }
			if ( n.role === 'layer.image' ) { return ! layers.some( function ( l ) { return l.type === 'image' && l.image; } ); }
			return false;
		} );
	}

	function WordsEditor( props ) {
		var ctx = props.ctx;
		var layers = ctx.layers;
		function patch( i, change ) {
			var copy = clone( layers );
			var next = Object.assign( {}, copy[ i ], change );
			Object.keys( next ).forEach( function ( k ) { if ( next[ k ] === undefined ) { delete next[ k ]; } } );
			if ( next.type === 'image' && next.hidden && ! ( copy[ i ].image && ( copy[ i ].decorative || ( copy[ i ].alt || '' ).trim() ) ) && next.image && ( next.decorative || ( next.alt || '' ).trim() ) ) { delete next.hidden; }
			copy[ i ] = next;
			ctx.setLayers( copy );
		}
		if ( ! layers.length ) {
			return el( 'p', { className: 'sc-empty' }, __( 'This scene has no words yet. Switch to Advanced to add a heading, text, button, picture or number.', 'scroll-craft-wp' ) );
		}		var free = isFree( ctx.scene );
		function spotPicker( l, i ) {
			if ( ! free ) { return null; }
			var cur = SPOTS.filter( function ( sp ) { var g = geo( l, 'desktop' ); return sp.x === g.x && sp.y === g.y && ( l.anchor || 'c' ) === sp.id; } )[ 0 ];
			return el( c.SelectControl, {
				label: __( 'Where on the screen', 'scroll-craft-wp' ),
				help: ( l.rot || l.tablet || l.mobile || ( ! cur && ( l.x !== undefined || l.y !== undefined ) ) ) ? __( 'This piece has a custom position (set in Advanced). Choosing a place here replaces the desktop position only.', 'scroll-craft-wp' ) : undefined,
				value: cur ? cur.id : '',
				options: [ { value: '', label: ( ! cur && ( l.x !== undefined || l.y !== undefined ) ) ? __( 'Custom position (set in Advanced)', 'scroll-craft-wp' ) : __( 'Choose a place…', 'scroll-craft-wp' ) } ].concat( SPOTS.map( function ( sp ) { return { value: sp.id, label: sp.label }; } ) ),
				onChange: function ( v ) {
					var sp = SPOTS.filter( function ( q ) { return q.id === v; } )[ 0 ];
					if ( sp ) { patch( i, { x: sp.x, y: sp.y, anchor: sp.id === 'c' ? undefined : sp.id } ); }
				},
			} );
		}
		return el( Fragment, null, layers.map( function ( l, i ) {
			var key = 'l' + i;
			var onSel = function () { ctx.setSelected( i ); };
			if ( l.type === 'image' ) {
				return el( 'div', { key: key, className: 'sc-field', onFocus: onSel },
					el( P.MediaPicker, { label: l.name || __( 'Picture', 'scroll-craft-wp' ), value: l.image, allowedTypes: [ 'image' ], onChange: function ( id ) { patch( i, { image: id } ); } } ),					l.image ? el( c.TextControl, { label: __( 'Describe the picture', 'scroll-craft-wp' ), help: __( 'Read aloud to people who cannot see it. Say what it shows.', 'scroll-craft-wp' ), value: l.alt || '', maxLength: 200, onChange: function ( v ) { patch( i, { alt: v } ); } } ) : null,
					el( c.TextControl, { label: __( 'Caption', 'scroll-craft-wp' ), value: l.text || '', maxLength: 120, onChange: function ( v ) { patch( i, { text: v } ); } } ), spotPicker( l, i ) );
			}
			if ( l.type === 'stat' ) {
				return el( 'div', { key: key, className: 'sc-field', onFocus: onSel },
					el( c.TextControl, { label: l.name || __( 'Number', 'scroll-craft-wp' ), type: 'number', value: typeof l.value === 'number' ? l.value : 0, onChange: function ( v ) { var n = parseFloat( v ); patch( i, { value: isNaN( n ) ? 0 : n } ); } } ),
					el( c.TextControl, { label: __( 'What it counts', 'scroll-craft-wp' ), value: l.text || '', maxLength: 80, onChange: function ( v ) { patch( i, { text: v } ); } } ), spotPicker( l, i ) );
			}
			var label = l.type === 'heading' ? __( 'Headline', 'scroll-craft-wp' ) : l.type === 'button' ? __( 'Button text', 'scroll-craft-wp' ) : __( 'Text', 'scroll-craft-wp' );
			if ( l.name && l.type !== 'button' ) { label = l.name; }
			var tagged = typeof l.text === 'string' && /<\s*\/?\s*[a-zA-Z!?]/.test( l.text );
			return el( 'div', { key: key, className: 'sc-field', onFocus: onSel },
				l.type === 'text'
					? el( c.TextareaControl, { label: label, rows: 3, value: l.text || '', onChange: function ( v ) { patch( i, { text: v } ); } } )
					: el( c.TextControl, { label: label, value: l.text || '', maxLength: 300, onChange: function ( v ) { patch( i, { text: v } ); } } ),
				tagged ? el( 'p', { className: 'sc-warn', role: 'alert' }, __( 'Web code (HTML) is not allowed here, so this text will not show. Remove the < and > parts.', 'scroll-craft-wp' ) ) : null,
				l.type === 'button' ? el( c.TextControl, { label: __( 'Where the button goes', 'scroll-craft-wp' ), help: __( 'A web address (https://…), a page (/contact), a spot on this page (#order), mailto: or tel:', 'scroll-craft-wp' ), value: l.url || '', onChange: function ( v ) { patch( i, { url: v } ); } } ) : null, spotPicker( l, i ) );
		} ) );
	}

	function BackgroundEditor( props ) {
		var ctx = props.ctx;
		var bg = ctx.bg;
		return el( Fragment, null,
			el( Seg, {
				label: __( 'Background type', 'scroll-craft-wp' ), value: bg.type || 'color', onChange: function ( v ) { ctx.updateBackground( { type: v } ); },
				options: [ { value: 'color', label: __( 'Colour', 'scroll-craft-wp' ), icon: 'dashicons-admin-appearance' }, { value: 'image', label: __( 'Picture', 'scroll-craft-wp' ), icon: 'dashicons-format-image' }, { value: 'video', label: __( 'Video', 'scroll-craft-wp' ), icon: 'dashicons-video-alt3' } ],
			} ),
			bg.type === 'image' ? el( P.MediaPicker, { label: __( 'Background picture', 'scroll-craft-wp' ), value: bg.image, allowedTypes: [ 'image' ], onChange: function ( id ) { ctx.updateBackground( { image: id } ); } } ) : null,
			bg.type === 'video' ? el( Fragment, null,
				el( P.MediaPicker, { label: __( 'Video (MP4 or WebM)', 'scroll-craft-wp' ), value: bg.video, allowedTypes: [ 'video' ], onChange: function ( id ) { ctx.updateBackground( { video: id } ); } } ),
				el( 'p', { className: 'sc-sec__help' }, __( 'The video follows the scrolling instead of playing by itself. Best: MP4, no sound, 5 to 15 seconds.', 'scroll-craft-wp' ) ),
				el( P.MediaPicker, { label: __( 'Cover picture (shown while the video loads)', 'scroll-craft-wp' ), value: bg.poster, allowedTypes: [ 'image' ], onChange: function ( id ) { ctx.updateBackground( { poster: id } ); } } ) ) : null,
			bg.type !== 'color' ? el( c.RangeControl, { label: __( 'Darken the background (helps text stand out)', 'scroll-craft-wp' ), value: Math.round( ( typeof bg.overlay === 'number' ? bg.overlay : 0.35 ) * 100 ), min: 0, max: 85, onChange: function ( v ) { ctx.updateBackground( { overlay: ( v || 0 ) / 100 } ); } } ) : null );
	}

	function BeginnerPanel( props ) {
		var ctx = props.ctx;
		var scene = ctx.scene;
		var todo = missingNeeds( scene );
		var span = typeof scene.span === 'number' ? scene.span : 3;
		var pace = PACES.reduce( function ( best, p ) { return Math.abs( p.value - span ) < Math.abs( best.value - span ) ? p : best; }, PACES[ 1 ] ).value;
		var palette = ctx.palette;
		var move = currentMove( ctx.layers );
		var moveInfo = MOVES.filter( function ( m ) { return m.value === move; } )[ 0 ];
		return el( 'div', { className: 'sc-beginner' },
			todo.length ? el( 'div', { className: 'sc-next', role: 'note' }, el( 'strong', null, __( 'Next step', 'scroll-craft-wp' ) ), el( 'ul', null, todo.map( function ( n, i ) { return el( 'li', { key: i }, n.label ); } ) ), el( 'p', { className: 'sc-sec__help' }, __( 'Choose them below under "Background" or "Words and pictures". Until then the preview shows plain colour.', 'scroll-craft-wp' ) ) ) : null,
			el( Section, { title: __( 'Words and pictures', 'scroll-craft-wp' ), help: __( 'Click a box and type. The preview changes as you type.', 'scroll-craft-wp' ) }, el( WordsEditor, { ctx: ctx } ) ),
			el( Section, { title: __( 'Background', 'scroll-craft-wp' ) }, el( BackgroundEditor, { ctx: ctx } ) ),
			el( Section, { title: __( 'Colours', 'scroll-craft-wp' ), help: __( 'Pick from the swatches or choose any colour.', 'scroll-craft-wp' ) },
				[ [ 'canvas', __( 'Background colour', 'scroll-craft-wp' ) ], [ 'ink', __( 'Text colour', 'scroll-craft-wp' ) ], [ 'accent', __( 'Accent colour (buttons and numbers)', 'scroll-craft-wp' ) ] ].map( function ( pair ) {
					return el( 'div', { key: pair[ 0 ], className: 'sc-field' }, el( 'p', { className: 'sc-label' }, pair[ 1 ] ),
						el( c.ColorPalette, { colors: ctx.swatches, value: palette[ pair[ 0 ] ], enableAlpha: false, clearable: true, onChange: function ( v ) { ctx.updatePalette( pair[ 0 ], /^#[0-9a-fA-F]{3,6}$/.test( v || '' ) ? v : undefined ); } } ) );
				} ) ),				isFree( scene ) ? el( Section, { title: __( 'Text position', 'scroll-craft-wp' ) }, el( 'p', { className: 'sc-sec__help' }, __( 'Each piece has its own place on the screen. Choose it under "Where on the screen" in the piece, or switch to Advanced to drag pieces in the preview. Nothing is lost when you switch.', 'scroll-craft-wp' ) ) ) : el( Section, { title: __( 'Text position', 'scroll-craft-wp' ) },
					el( Seg, { label: __( 'Text position', 'scroll-craft-wp' ), value: scene.align || 'left', onChange: function ( v ) { ctx.update( { align: v } ); }, options: [ { value: 'left', label: __( 'Left', 'scroll-craft-wp' ), icon: 'dashicons-align-left' }, { value: 'center', label: __( 'Centre', 'scroll-craft-wp' ), icon: 'dashicons-align-center' }, { value: 'right', label: __( 'Right', 'scroll-craft-wp' ), icon: 'dashicons-align-right' } ] } ) ),
			el( Section, { title: __( 'Movement', 'scroll-craft-wp' ), help: __( 'How the text arrives while the visitor scrolls.', 'scroll-craft-wp' ) },
				el( c.SelectControl, { label: __( 'Style', 'scroll-craft-wp' ), value: move, options: MOVES.map( function ( m ) { return { value: m.value, label: m.label }; } ), help: moveInfo ? moveInfo.help : '', onChange: function ( v ) { ctx.setLayers( applyMove( ctx.layers, v ) ); } } ),
				el( 'p', { className: 'sc-label' }, __( 'Pace', 'scroll-craft-wp' ) ),
				el( Seg, { label: __( 'Pace', 'scroll-craft-wp' ), value: pace, onChange: function ( v ) { ctx.update( { span: v } ); }, options: PACES } ),
				el( 'p', { className: 'sc-sec__help' }, __( 'Slow means the visitor scrolls further while it plays, so it feels calmer.', 'scroll-craft-wp' ) ),
				el( c.Button, { variant: 'secondary', onClick: function () {
					ctx.setLayers( ctx.layers.map( function ( l ) { var n = Object.assign( {}, l ); delete n.from; delete n.to; return n; } ) );
					props.notify( __( 'Spread out one after another. Press Undo if you prefer the earlier timing.', 'scroll-craft-wp' ) );
				} }, __( 'Spread pieces out evenly', 'scroll-craft-wp' ) ) ),
			el( 'p', { className: 'sc-more' }, __( 'Want to time each piece yourself, or change layout and fonts? Switch to ', 'scroll-craft-wp' ), el( c.Button, { variant: 'link', onClick: props.goAdvanced }, __( 'Advanced', 'scroll-craft-wp' ) ), '.' ) );
	}

	/* ---------------------------------------------------------------------------------------------------- free layout: model helpers */

	/* The free layout places every piece by percentages of the stage (see Scene version 5). Desktop values live on the piece; tablet and
	   mobile may override x, y, width, rotation and size in piece.tablet / piece.mobile, falling back to the larger screen. */
	var ANCHORS = [ 'tl', 'tc', 'tr', 'ml', 'c', 'mr', 'bl', 'bc', 'br' ];
	var DEV_KEYS = [ 'x', 'y', 'w', 'rot', 'textSize', 'anchor' ];
	var DEVICE_SIZE = { desktop: [ 1280, 720 ], tablet: [ 820, 1000 ], mobile: [ 390, 780 ] };
	var DEFAULT_W = { heading: 60, text: 42, button: 24, stat: 30, image: 30 };
	function isFree( scene ) { return !! scene && scene.layout === 'free'; }
	function round1( n ) { return Math.round( n * 10 ) / 10; }
	function clampN( n, lo, hi ) { return Math.min( hi, Math.max( lo, n ) ); }
	/** The value that applies on a device: its own override, else the next larger screen's, else the piece's own, else the default. */
	function eff( l, dev, key, def ) {
		if ( dev === 'mobile' && l.mobile && l.mobile[ key ] !== undefined ) { return l.mobile[ key ]; }
		if ( ( dev === 'mobile' || dev === 'tablet' ) && l.tablet && l.tablet[ key ] !== undefined ) { return l.tablet[ key ]; }
		return l[ key ] !== undefined ? l[ key ] : def;
	}
	function geo( l, dev ) {
		return { x: eff( l, dev, 'x', 50 ), y: eff( l, dev, 'y', 50 ), w: eff( l, dev, 'w', DEFAULT_W[ l.type ] || 40 ), rot: eff( l, dev, 'rot', 0 ), anchor: eff( l, dev, 'anchor', 'c' ) || 'c' };
	}
	function hasOverride( l, dev ) { return dev !== 'desktop' && !! l[ dev ] && Object.keys( l[ dev ] ).length > 0; }
	/** A piece with a change applied for one device. Position, width, turn, size and anchor follow the device; opacity, colour and alignment are global. */
	function withGeo( l, dev, patch ) {
		var n = Object.assign( {}, l );
		Object.keys( patch ).forEach( function ( k ) {
			var v = patch[ k ];
			if ( dev === 'desktop' || DEV_KEYS.indexOf( k ) < 0 ) { n[ k ] = v; return; }
			var o = Object.assign( {}, n[ dev ] || {} );
			if ( v === undefined ) { delete o[ k ]; } else { o[ k ] = v; }
			if ( Object.keys( o ).length ) { n[ dev ] = o; } else { delete n[ dev ]; }
		} );
		Object.keys( n ).forEach( function ( k ) { if ( n[ k ] === undefined ) { delete n[ k ]; } } );
		return n;
	}
	/** The same custom properties the PHP renderer writes on a slot, so a piece can be moved on screen before the server re-draws it. */
	function slotCss( l, dev ) {
		var g = geo( l, dev );
		var a = g.anchor;
		var hx = a === 'c' ? 'c' : a.charAt( 1 );
		var vy = a === 'c' ? 'm' : a.charAt( 0 );
		var css = '--sc-ax:' + { l: 0, c: 50, r: 100 }[ hx ] + ';--sc-ay:' + { t: 0, m: 50, b: 100 }[ vy ] + ';--sc-x:' + g.x + ';--sc-y:' + g.y + ';--sc-w:' + g.w + ';--sc-rot:' + g.rot + ';';
		if ( typeof l.opacity === 'number' ) { css += '--sc-op:' + l.opacity + ';'; }
		if ( l.type !== 'image' && /^#[0-9a-f]{6}$/i.test( l.color || '' ) ) { css += '--sc-lc:' + l.color + ';'; }
		if ( typeof l.textSize === 'number' && l.type !== 'image' ) { css += '--sc-ls-d:' + l.textSize + ';'; }
		[ [ 'tablet', 't' ], [ 'mobile', 'm' ] ].forEach( function ( p ) {
			var o = l[ p[ 0 ] ] || {};
			[ 'x', 'y', 'w', 'rot' ].forEach( function ( k ) { if ( typeof o[ k ] === 'number' ) { css += '--sc-' + k + '-' + p[ 1 ] + ':' + o[ k ] + ';'; } } );
			if ( typeof o.textSize === 'number' ) { css += '--sc-ls-' + p[ 1 ] + ':' + o.textSize + ';'; }
			if ( ANCHORS.indexOf( o.anchor ) >= 0 ) {
				var da = o.anchor;
				css += '--sc-ax-' + p[ 1 ] + ':' + { l: 0, c: 50, r: 100 }[ da === 'c' ? 'c' : da.charAt( 1 ) ] + ';--sc-ay-' + p[ 1 ] + ':' + { t: 0, m: 50, b: 100 }[ da === 'c' ? 'm' : da.charAt( 0 ) ] + ';';
			}
		} );
		return css;
	}
	/** Quick starting positions for the Beginner panel: where on the screen a piece sits. */
	var SPOTS = [
		{ id: 'tl', label: __( 'Top left', 'scroll-craft-wp' ), x: 8, y: 10 }, { id: 'tc', label: __( 'Top centre', 'scroll-craft-wp' ), x: 50, y: 10 }, { id: 'tr', label: __( 'Top right', 'scroll-craft-wp' ), x: 92, y: 10 },
		{ id: 'ml', label: __( 'Middle left', 'scroll-craft-wp' ), x: 8, y: 50 }, { id: 'c', label: __( 'Centre', 'scroll-craft-wp' ), x: 50, y: 50 }, { id: 'mr', label: __( 'Middle right', 'scroll-craft-wp' ), x: 92, y: 50 },
		{ id: 'bl', label: __( 'Bottom left', 'scroll-craft-wp' ), x: 8, y: 90 }, { id: 'bc', label: __( 'Bottom centre', 'scroll-craft-wp' ), x: 50, y: 90 }, { id: 'br', label: __( 'Bottom right', 'scroll-craft-wp' ), x: 92, y: 90 },
	];
	/** Give every piece of a scene made with another layout a sensible free position (top to bottom, on the side the text was aligned to). */
	function toFreeLayout( scene ) {
		var side = scene.align === 'right' ? 'tr' : scene.align === 'center' ? 'tc' : 'tl';
		var x = scene.align === 'right' ? 92 : scene.align === 'center' ? 50 : 8;
		var y = 26;
		var pics = 0;
		var layers = ( scene.layers || [] ).map( function ( l ) {
			var n = Object.assign( {}, l );
			delete n.together;
			if ( l.type === 'image' ) {
				n.x = 78 - pics * 8; n.y = 30 + pics * 22; n.w = 30; pics++;
				return n;
			}
			n.x = x; n.y = y; n.anchor = side; n.w = l.type === 'heading' ? 60 : l.type === 'button' ? 22 : l.type === 'stat' ? 28 : 46;
			y += l.type === 'heading' ? 18 : l.type === 'button' ? 12 : l.type === 'stat' ? 16 : 14;
			return n;
		} );
		return Object.assign( {}, scene, { layout: 'free', layers: layers } );
	}

	/* ---------------------------------------------------------------------------------------------------- free layout: the stage you edit on */

	/**
	 * The stage for the free layout. The scene is drawn by the real engine in a sandboxed frame at the true width of the chosen device
	 * (scaled down to fit), with an overlay of selectable boxes on top. "Edit layout" shows every piece finished and still, so it can
	 * be placed; "Preview animation" is the real animation, scrubbed or played, with no editing in the way.
	 */
	function FreeStage( props ) {
		var hostRef = useRef( null );
		var wrapRef = useRef( null );
		var innerRef = useRef( null );
		var inst = useRef( null );
		var latest = useRef( props );
		latest.current = props;
		var rs = useState( [] );
		var rects = rs[ 0 ];
		var av = useState( { w: 700, h: 460 } );
		var avail = av[ 0 ];
		var gd = useState( [] );
		var guides = gd[ 0 ];
		var nt = useState( '' );
		var note = nt[ 0 ];
		var drag = useRef( null );
		var dev = props.device;
		var size = DEVICE_SIZE[ dev ] || DEVICE_SIZE.desktop;
		var scale = Math.min( 1, avail.w / size[ 0 ], avail.h / size[ 1 ] );
		var editMode = props.editMode;

		useEffect( function () { if ( wrapRef.current ) { window.dispatchEvent( new Event( 'resize' ) ); } }, [ props.maxH ] );
		useEffect( function () {
			if ( ! wrapRef.current ) { return undefined; }
			function measure() {
				var r = wrapRef.current.getBoundingClientRect();
				av[ 1 ]( { w: Math.max( 200, r.width - 8 ), h: Math.max( 200, latest.current.maxH || 460 ) } );
			}
			measure();
			var ro = window.ResizeObserver ? new window.ResizeObserver( measure ) : null;
			if ( ro ) { ro.observe( wrapRef.current ); }
			window.addEventListener( 'resize', measure );
			return function () { if ( ro ) { ro.disconnect(); } window.removeEventListener( 'resize', measure ); };
		}, [] );

		useEffect( function () {
			if ( ! window.ScrollCraftPreview || ! hostRef.current ) { nt[ 1 ]( __( 'The live preview could not load.', 'scroll-craft-wp' ) ); return undefined; }
			inst.current = window.ScrollCraftPreview.create( hostRef.current, {
				title: __( 'Live preview of this scene', 'scroll-craft-wp' ), width: size[ 0 ] + 'px', height: size[ 1 ],
				onState: function ( s ) { nt[ 1 ]( s.mounted ? '' : ( s.error ? __( 'The animation engine reported a problem, so this is how the scene looks without it.', 'scroll-craft-wp' ) : '' ) ); },
				onRects: function ( r ) { rs[ 1 ]( r ); },
			} );
			if ( inst.current.frame ) { inst.current.frame.style.maxWidth = 'none'; inst.current.frame.style.margin = '0'; inst.current.frame.style.borderRadius = '0'; }
			return function () { if ( inst.current ) { inst.current.destroy(); inst.current = null; } };
		}, [] );
		useEffect( function () {
			if ( inst.current ) { inst.current.size( size[ 0 ] + 'px', size[ 1 ] ); setTimeout( function () { if ( inst.current ) { inst.current.measure(); } }, 250 ); }
		}, [ dev ] );

		/* Re-draw from the server when the scene changes (after a short quiet moment, so a drag does not hammer the server). */
		var key = JSON.stringify( props.scene );
		useEffect( function () {
			var live = true;
			var t = setTimeout( function () {
				api( { path: NS + '/scenes/preview', method: 'POST', data: { scene: latest.current.scene } } ).then( function ( r ) {
					if ( ! live || ! inst.current ) { return; }
					if ( ! r.ok || ! r.html ) {
						nt[ 1 ]( r.ok ? __( 'Nothing to show yet: every piece is hidden or empty.', 'scroll-craft-wp' ) : __( 'Some settings cannot be shown yet: ', 'scroll-craft-wp' ) + ( r.errors || [] ).slice( 0, 2 ).map( function ( e ) { return e.message; } ).join( ' ' ) );
						if ( r.ok ) { inst.current.render( '', 1 ); }
						return; /* an invalid scene keeps the last good picture on screen, with the reason above it */
					}
					nt[ 1 ]( '' );
					inst.current.render( r.html, latest.current.editMode ? 1 : latest.current.position );
					inst.current.edit( latest.current.editMode, 1 );
				} ).catch( function () { if ( live ) { nt[ 1 ]( __( 'The preview could not be loaded. Check your connection.', 'scroll-craft-wp' ) ); } } );
			}, 220 );
			return function () { live = false; clearTimeout( t ); };
		}, [ key, dev ] );
		useEffect( function () {
			if ( inst.current ) { inst.current.edit( editMode, 1 ); inst.current.seek( editMode ? 1 : latest.current.position ); }
		}, [ editMode ] );
		useEffect( function () { if ( inst.current && ! editMode ) { inst.current.seek( props.position ); } }, [ props.position ] );

		/* ---- pointer editing ---- */
		function layerAt( i ) { return ( latest.current.layers || [] )[ i ]; }
		function toInner( e ) {
			var r = innerRef.current.getBoundingClientRect();
			return { x: ( e.clientX - r.left ) / scale, y: ( e.clientY - r.top ) / scale };
		}
		function rectOf( i ) { return rects.filter( function ( r ) { return r.i === i; } )[ 0 ]; }
		function snapDelta( i, dx, dy, off ) {
			var r = rectOf( i );
			if ( ! r || off ) { gd[ 1 ]( [] ); return { dx: dx, dy: dy }; }
			var th = 8 / scale;
			var xs = [ 0, size[ 0 ] / 2, size[ 0 ] ];
			var ys = [ 0, size[ 1 ] / 2, size[ 1 ] ];
			rects.forEach( function ( o ) { if ( o.i !== i ) { xs.push( o.l, o.cx, o.r ); ys.push( o.t, o.cy, o.b ); } } );
			var best = { x: null, y: null };
			[ r.l + dx, r.cx + dx, r.r + dx ].forEach( function ( v ) { xs.forEach( function ( t ) { var d = t - v; if ( Math.abs( d ) < th && ( best.x === null || Math.abs( d ) < Math.abs( best.x.d ) ) ) { best.x = { d: d, at: t }; } } ); } );
			[ r.t + dy, r.cy + dy, r.b + dy ].forEach( function ( v ) { ys.forEach( function ( t ) { var d = t - v; if ( Math.abs( d ) < th && ( best.y === null || Math.abs( d ) < Math.abs( best.y.d ) ) ) { best.y = { d: d, at: t }; } } ); } );
			var g = [];
			if ( best.x ) { dx += best.x.d; g.push( { v: true, at: best.x.at } ); }
			if ( best.y ) { dy += best.y.d; g.push( { v: false, at: best.y.at } ); }
			gd[ 1 ]( g );
			return { dx: dx, dy: dy };
		}
		function apply( i, patch ) {
			var l = layerAt( i );
			if ( ! l ) { return; }
			var next = withGeo( l, dev, patch );
			if ( inst.current ) { inst.current.place( i, slotCss( next, dev ) ); }
			latest.current.onGeo( i, patch );
		}
		function remeasure() { setTimeout( function () { if ( inst.current ) { inst.current.measure(); } }, 300 ); }
		function down( e, i, mode ) {
			if ( ! editMode ) { return; }
			if ( e.button !== undefined && e.button !== 0 ) { return; }
			e.preventDefault();
			e.stopPropagation();
			var l = layerAt( i );
			if ( ! l ) { return; }
			latest.current.onSelect( i );
			var g = geo( l, dev );
			var r = rectOf( i ) || { cx: 0, cy: 0, w: 1, h: 1 };
			var p = toInner( e );
			var axp = g.x / 100 * size[ 0 ];
			var ayp = g.y / 100 * size[ 1 ];
			drag.current = { i: i, mode: mode, start: p, g: g, r: r, ax: axp, ay: ayp, a0: Math.atan2( p.y - ayp, p.x - axp ) };
			try { e.currentTarget.setPointerCapture( e.pointerId ); } catch ( err ) { /* not capturable */ }
		}
		function move( e ) {
			var d = drag.current;
			if ( ! d ) { return; }
			var p = toInner( e );
			var dx = p.x - d.start.x;
			var dy = p.y - d.start.y;
			if ( d.mode === 'move' ) {
				var s = snapDelta( d.i, dx, dy, e.altKey );
				apply( d.i, { x: round1( clampN( d.g.x + s.dx / size[ 0 ] * 100, 0, 100 ) ), y: round1( clampN( d.g.y + s.dy / size[ 1 ] * 100, 0, 100 ) ) } );
			} else if ( d.mode === 'rotate' ) {
				var a = Math.atan2( p.y - d.ay, p.x - d.ax );
				var rot = d.g.rot + ( a - d.a0 ) * 180 / Math.PI;
				rot = ( ( ( rot + 180 ) % 360 ) + 360 ) % 360 - 180;
				if ( e.shiftKey ) { rot = Math.round( rot / 15 ) * 15; }
				apply( d.i, { rot: Math.round( rot ) } );
			} else if ( d.mode === 'e' || d.mode === 'w' ) {
				// Width along the piece's own axis. East keeps the left edge still, west keeps the right edge still: the anchor point moves with it.
				var th = d.g.rot * Math.PI / 180;
				var ldx = dx * Math.cos( th ) + dy * Math.sin( th );
				var W0 = d.r.w;
				var nW = clampN( W0 + ( d.mode === 'e' ? ldx : -ldx ), size[ 0 ] * 0.08, size[ 0 ] );
				var dW = nW - W0;
				var ax = d.g.anchor === 'c' ? 0.5 : { l: 0, c: 0.5, r: 1 }[ d.g.anchor.charAt( 1 ) ];
				var shift = d.mode === 'e' ? ax * dW : -( 1 - ax ) * dW;
				apply( d.i, { w: round1( nW / size[ 0 ] * 100 ), x: round1( clampN( ( d.ax + shift * Math.cos( th ) ) / size[ 0 ] * 100, 0, 100 ) ), y: round1( clampN( ( d.ay + shift * Math.sin( th ) ) / size[ 1 ] * 100, 0, 100 ) ) } );
			}
		}
		function up( e ) {
			if ( ! drag.current ) { return; }
			drag.current = null;
			gd[ 1 ]( [] );
			try { e.currentTarget.releasePointerCapture( e.pointerId ); } catch ( err ) { /* already released */ }
			remeasure();
		}
		function onKey( e, i ) {
			var l = layerAt( i );
			if ( ! l || ! editMode ) { return; }
			var g = geo( l, dev );
			var step = e.shiftKey ? 5 : 1;
			var k = e.key;
			var patch = null;
			if ( e.altKey && ( k === 'ArrowLeft' || k === 'ArrowRight' ) ) { patch = { w: round1( clampN( g.w + ( k === 'ArrowRight' ? step : -step ), 8, 100 ) ) }; }
			else if ( k === 'ArrowLeft' ) { patch = { x: round1( clampN( g.x - step, 0, 100 ) ) }; }
			else if ( k === 'ArrowRight' ) { patch = { x: round1( clampN( g.x + step, 0, 100 ) ) }; }
			else if ( k === 'ArrowUp' ) { patch = { y: round1( clampN( g.y - step, 0, 100 ) ) }; }
			else if ( k === 'ArrowDown' ) { patch = { y: round1( clampN( g.y + step, 0, 100 ) ) }; }
			else if ( k === '[' || k === ']' ) { patch = { rot: clampN( Math.round( g.rot + ( e.shiftKey ? 15 : 1 ) * ( k === ']' ? 1 : -1 ) ), -180, 180 ) }; }
			if ( patch ) { e.preventDefault(); e.stopPropagation(); apply( i, patch ); remeasure(); }
		}

		var hs = 12 / scale;
		var KIND = { heading: __( 'Heading', 'scroll-craft-wp' ), text: __( 'Text', 'scroll-craft-wp' ), button: __( 'Button', 'scroll-craft-wp' ), image: __( 'Picture', 'scroll-craft-wp' ), stat: __( 'Number', 'scroll-craft-wp' ) };
		var boxes = editMode ? rects.map( function ( r ) {
			var l = layerAt( r.i );
			if ( ! l ) { return null; }
			var on = r.i === props.selected;
			var label = sprintf( /* translators: 1: kind of piece, 2: its words */ __( '%1$s: %2$s. Arrow keys move it, Alt with left or right arrow resizes it, [ and ] turn it.', 'scroll-craft-wp' ), KIND[ l.type ] || __( 'Piece', 'scroll-craft-wp' ), l.name || P.plainLabel( l ) || '' );
			var handle = function ( id, cls, cursor, side ) {
				var st = { width: hs, height: hs, cursor: cursor, marginTop: -hs / 2 };
				st[ side ] = -hs / 2;
				return el( 'span', { key: id, className: 'sc-h ' + cls, 'aria-hidden': 'true', style: st, onPointerDown: function ( ev ) { down( ev, r.i, id ); }, onPointerMove: move, onPointerUp: up, onPointerCancel: up } );
			};
			return el( 'div', {
				key: 'b' + r.i, className: 'sc-box' + ( on ? ' is-on' : '' ), role: 'button', tabIndex: 0, 'aria-pressed': on ? 'true' : 'false', 'aria-label': label,
				style: { left: r.cx - r.w / 2, top: r.cy - r.h / 2, width: r.w, height: r.h, transform: 'rotate(' + r.rot + 'deg)', borderWidth: 1.5 / scale + 'px', zIndex: on ? 3 : 2 },
				onPointerDown: function ( ev ) { down( ev, r.i, 'move' ); }, onPointerMove: move, onPointerUp: up, onPointerCancel: up,
				onFocus: function () { props.onSelect( r.i ); }, onKeyDown: function ( ev ) { onKey( ev, r.i ); },
			}, on ? el( Fragment, null,
				handle( 'w', 'sc-h--w', 'ew-resize', 'left' ), handle( 'e', 'sc-h--e', 'ew-resize', 'right' ),
				el( 'span', { className: 'sc-h sc-h--rot', 'aria-hidden': 'true', style: { width: hs, height: hs, top: -28 / scale - hs, marginLeft: -hs / 2, cursor: 'grab' }, onPointerDown: function ( ev ) { down( ev, r.i, 'rotate' ); }, onPointerMove: move, onPointerUp: up, onPointerCancel: up } ) ) : null );
		} ) : null;
		var gl = guides.map( function ( g, k ) {
			return el( 'div', { key: 'g' + k, className: 'sc-guide ' + ( g.v ? 'is-v' : 'is-h' ), style: g.v ? { left: g.at, height: size[ 1 ], width: 1 / scale } : { top: g.at, width: size[ 0 ], height: 1 / scale }, 'aria-hidden': 'true' } );
		} );

		return el( 'div', { ref: wrapRef, className: 'sc-fs' },
			note ? el( 'p', { className: 'sc-fs__note', role: 'status' }, note ) : null,
			el( 'div', { className: 'sc-fs__crop', style: { width: size[ 0 ] * scale, height: size[ 1 ] * scale } },
				el( 'div', { ref: innerRef, className: 'sc-fs__inner' + ( editMode ? ' is-editing' : '' ), style: { width: size[ 0 ], height: size[ 1 ], transform: 'scale(' + scale + ')' } },
					el( 'div', { ref: hostRef, className: 'sc-fs__frame', style: { width: size[ 0 ], height: size[ 1 ] } } ),
					el( 'div', { className: 'sc-ov', style: { width: size[ 0 ], height: size[ 1 ], pointerEvents: editMode ? 'auto' : 'none' }, onPointerDown: function ( e ) { if ( e.target === e.currentTarget ) { props.onSelect( -1 ); } } }, boxes, gl ) ) ) );
	}

	/** Layout and position of the selected piece: the same numbers the handles on the preview change. */
	function LayoutPanel( props ) {
		var ctx = props.ctx;
		var layers = ctx.layers;
		var i = ctx.selected;
		var l = layers[ i ];
		var dev = ctx.device;
		if ( ! l ) { return null; }
		var free = isFree( ctx.scene );
		var g = geo( l, dev );
		var text = l.type !== 'image';
		function setGeoPatch( patch ) {
			var copy = layers.slice();
			copy[ i ] = withGeo( l, dev, patch );
			ctx.setLayers( copy );
		}
		function reorder( to ) {
			var copy = layers.slice();
			var piece = copy.splice( i, 1 )[ 0 ];
			copy.splice( to, 0, piece );
			ctx.setLayers( copy );
			ctx.setSelected( to );
		}
		if ( ! free ) {
			return el( 'section', { className: 'sc-sec sc-lay' }, el( 'h3', { className: 'sc-sec__title' }, __( 'Layout and position', 'scroll-craft-wp' ) ),
				el( 'p', { className: 'sc-sec__help' }, __( 'This scene uses a ready-made layout, which decides where things go. To drag pieces anywhere, resize and turn them, switch to free placement.', 'scroll-craft-wp' ) ),
				el( c.Button, { variant: 'primary', onClick: function () { ctx.update( toFreeLayout( ctx.scene ) ); props.notify( __( 'Free placement is on. Drag pieces in the preview. Press Undo to go back to the ready-made layout.', 'scroll-craft-wp' ) ); } }, __( 'Place pieces freely', 'scroll-craft-wp' ) ) );
		}
		var field = function ( label, key, min, max, unit ) {
			return el( c.RangeControl, { label: label + ( unit ? ' (' + unit + ')' : '' ), value: g[ key ], min: min, max: max, step: 1, onChange: function ( v ) { if ( typeof v === 'number' ) { var p = {}; p[ key ] = v; setGeoPatch( p ); } } } );
		};
		var devName = { desktop: __( 'Desktop', 'scroll-craft-wp' ), tablet: __( 'Tablet', 'scroll-craft-wp' ), mobile: __( 'Mobile', 'scroll-craft-wp' ) }[ dev ];
		var NAMES = { tl: __( 'top left', 'scroll-craft-wp' ), tc: __( 'top centre', 'scroll-craft-wp' ), tr: __( 'top right', 'scroll-craft-wp' ), ml: __( 'middle left', 'scroll-craft-wp' ), c: __( 'centre', 'scroll-craft-wp' ), mr: __( 'middle right', 'scroll-craft-wp' ), bl: __( 'bottom left', 'scroll-craft-wp' ), bc: __( 'bottom centre', 'scroll-craft-wp' ), br: __( 'bottom right', 'scroll-craft-wp' ) };
		return el( 'section', { className: 'sc-sec sc-lay', 'aria-label': __( 'Layout and position', 'scroll-craft-wp' ) },
			el( 'h3', { className: 'sc-sec__title' }, __( 'Layout and position', 'scroll-craft-wp' ) ),
			el( 'p', { className: 'sc-scope' + ( dev === 'desktop' ? '' : ' is-device' ), role: 'status' },
				dev === 'desktop' ? __( 'You are editing the Desktop layout. Tablet and mobile follow it until you change them there.', 'scroll-craft-wp' )
					: sprintf( /* translators: %s: Tablet or Mobile */ __( 'You are editing the %s layout. Position, width, size and turn changes here affect only this screen size.', 'scroll-craft-wp' ), devName ) ),
			dev !== 'desktop' ? el( 'p', { className: 'sc-sec__help' }, hasOverride( l, dev ) ? __( 'This piece has its own layout on this screen size.', 'scroll-craft-wp' ) : __( 'This piece still follows the larger screen.', 'scroll-craft-wp' ), ' ',
				hasOverride( l, dev ) ? el( c.Button, { variant: 'link', onClick: function () { var copy = layers.slice(); var n = Object.assign( {}, l ); delete n[ dev ]; copy[ i ] = n; ctx.setLayers( copy ); props.notify( __( 'This piece follows the larger screen again.', 'scroll-craft-wp' ) ); } }, __( 'Reset this piece', 'scroll-craft-wp' ) ) : null ) : null,
			dev !== 'desktop' && layers.some( function ( p ) { return hasOverride( p, dev ); } ) ? el( c.Button, { variant: 'tertiary', size: 'small', onClick: function () {
				if ( ! window.confirm( sprintf( /* translators: %s: Tablet or Mobile */ __( 'Reset every piece on the %s layout so it follows the larger screen again?', 'scroll-craft-wp' ), devName ) ) ) { return; }
				ctx.setLayers( layers.map( function ( p ) { var n = Object.assign( {}, p ); delete n[ dev ]; return n; } ) );
				props.notify( __( 'All pieces follow the larger screen again. Press Undo to bring the layout back.', 'scroll-craft-wp' ) );
			} }, sprintf( /* translators: %s: Tablet or Mobile */ __( 'Reset the whole %s layout', 'scroll-craft-wp' ), devName ) ) : null,
			field( __( 'Across: distance from the left', 'scroll-craft-wp' ), 'x', 0, 100, '%' ),
			field( __( 'Down: distance from the top', 'scroll-craft-wp' ), 'y', 0, 100, '%' ),
			field( __( 'Width', 'scroll-craft-wp' ), 'w', 8, 100, '% of the screen' ),
			field( __( 'Turn', 'scroll-craft-wp' ), 'rot', -180, 180, 'degrees' ),
			el( 'fieldset', { className: 'sc-anchor' },
				el( 'legend', { className: 'sc-label' }, __( 'Anchor: the point of the piece that the position and turning refer to (set separately for each screen size)', 'scroll-craft-wp' ) ),
				el( 'div', { className: 'sc-anchor__grid' }, ANCHORS.map( function ( a ) {
					return el( 'button', { key: a, type: 'button', className: 'sc-anchor__btn' + ( g.anchor === a ? ' is-on' : '' ), 'aria-pressed': g.anchor === a ? 'true' : 'false', 'aria-label': sprintf( /* translators: %s: for example "top left" */ __( 'Anchor at the %s', 'scroll-craft-wp' ), NAMES[ a ] ), onClick: function () { setGeoPatch( { anchor: a === 'c' ? undefined : a } ); } }, el( 'span', { 'aria-hidden': 'true' } ) );
				} ) ) ),
			el( c.RangeControl, { label: __( 'Opacity (%)', 'scroll-craft-wp' ), value: typeof l.opacity === 'number' ? Math.round( l.opacity * 100 ) : 100, min: 5, max: 100, onChange: function ( v ) { setGeoPatch( { opacity: ! v || v >= 100 ? undefined : v / 100 } ); } } ),
			text ? el( Fragment, null,
				el( c.RangeControl, { label: __( 'Text size (% of normal)', 'scroll-craft-wp' ), value: Math.round( eff( l, dev, 'textSize', 1 ) * 100 ), min: 50, max: 250, onChange: function ( v ) { setGeoPatch( { textSize: ! v || v === 100 ? undefined : v / 100 } ); } } ),
				el( 'p', { className: 'sc-label' }, __( 'Text alignment', 'scroll-craft-wp' ) ),
				el( Seg, { label: __( 'Text alignment', 'scroll-craft-wp' ), value: l.align || '', onChange: function ( v ) { setGeoPatch( { align: v || undefined } ); }, options: [ { value: '', label: __( 'Auto', 'scroll-craft-wp' ) }, { value: 'left', label: __( 'Left', 'scroll-craft-wp' ), icon: 'dashicons-align-left' }, { value: 'center', label: __( 'Centre', 'scroll-craft-wp' ), icon: 'dashicons-align-center' }, { value: 'right', label: __( 'Right', 'scroll-craft-wp' ), icon: 'dashicons-align-right' } ] } ),
				el( 'p', { className: 'sc-label' }, __( 'Colour of this piece', 'scroll-craft-wp' ) ),
				el( c.ColorPalette, { colors: ctx.swatches, value: l.color, enableAlpha: false, clearable: true, onChange: function ( v ) { setGeoPatch( { color: /^#[0-9a-fA-F]{6}$/.test( v || '' ) ? v.toLowerCase() : undefined } ); } } ) ) : null,
			el( 'div', { className: 'sc-stackrow', role: 'group', 'aria-label': __( 'Stacking order: which piece is in front when they overlap', 'scroll-craft-wp' ) },
				el( 'p', { className: 'sc-label' }, __( 'Stacking order (when pieces overlap)', 'scroll-craft-wp' ) ),
				el( c.Button, { variant: 'secondary', size: 'small', disabled: i === layers.length - 1, onClick: function () { reorder( layers.length - 1 ); } }, __( 'Bring to front', 'scroll-craft-wp' ) ),
				el( c.Button, { variant: 'secondary', size: 'small', disabled: i === layers.length - 1, onClick: function () { reorder( i + 1 ); } }, __( 'Forward', 'scroll-craft-wp' ) ),
				el( c.Button, { variant: 'secondary', size: 'small', disabled: i === 0, onClick: function () { reorder( i - 1 ); } }, __( 'Backward', 'scroll-craft-wp' ) ),
				el( c.Button, { variant: 'secondary', size: 'small', disabled: i === 0, onClick: function () { reorder( 0 ); } }, __( 'Send to back', 'scroll-craft-wp' ) ) ),
			el( c.Button, { variant: 'link', onClick: function () {
				var copy = layers.slice();
				var n = Object.assign( {}, l );
				[ 'x', 'y', 'w', 'rot', 'anchor', 'opacity', 'tablet', 'mobile' ].forEach( function ( k ) { delete n[ k ]; } );
				copy[ i ] = n;
				ctx.setLayers( copy );
				props.notify( __( 'Position reset to the middle of the screen, on every screen size.', 'scroll-craft-wp' ) );
			} }, __( 'Reset position and size on every screen', 'scroll-craft-wp' ) ) );
	}

	/* ---------------------------------------------------------------------------------------------------- advanced: layer list */

	var KIND_ICON = { heading: 'dashicons-heading', text: 'dashicons-editor-paragraph', button: 'dashicons-button', image: 'dashicons-format-image', stat: 'dashicons-chart-bar' };
	function LayerList( props ) {
		var ctx = props.ctx;
		var layers = ctx.layers;
		function add( type ) {
			var row = type === 'heading' ? { type: 'heading', text: __( 'New heading', 'scroll-craft-wp' ), level: 2 } : type === 'button' ? { type: 'button', text: __( 'Button', 'scroll-craft-wp' ), url: '#top' } : type === 'image' ? { type: 'image', hidden: true, text: '' } : type === 'stat' ? { type: 'stat', value: 100, text: __( 'What it counts', 'scroll-craft-wp' ) } : { type: 'text', text: __( 'New text', 'scroll-craft-wp' ) };			if ( isFree( ctx.scene ) ) {
				// New pieces land near the middle, each a little lower than the last, so they never hide one another completely.
				var k = layers.length;
				row.x = 50; row.y = clampN( 30 + ( k % 6 ) * 10, 10, 90 );
				if ( type === 'image' ) { row.w = 30; }
			}
			ctx.setLayers( layers.concat( [ row ] ) );
			ctx.setSelected( layers.length );
		}
		function move( i, dir ) {
			var copy = layers.slice();
			var t = copy[ i ]; copy[ i ] = copy[ i + dir ]; copy[ i + dir ] = t;
			ctx.setLayers( copy ); ctx.setSelected( i + dir );
		}
		return el( 'div', { className: 'sc-layers' },
			el( 'h3', { className: 'sc-sec__title' }, __( 'Pieces in this scene', 'scroll-craft-wp' ) ),
			el( 'p', { className: 'sc-sec__help' }, __( 'Each heading, text, button, picture or number is a piece. Select one to see its settings.', 'scroll-craft-wp' ) ),
			layers.length === 0 ? el( 'p', { className: 'sc-empty' }, __( 'Nothing here yet. Add a piece below.', 'scroll-craft-wp' ) ) : null,
			el( 'ol', { className: 'sc-layers__list' }, layers.map( function ( l, i ) {
				var on = i === ctx.selected;
				var name = l.name || P.plainLabel( l ) || __( 'Empty piece', 'scroll-craft-wp' );
				return el( 'li', { key: i, className: 'sc-layer' + ( on ? ' is-on' : '' ) + ( l.hidden ? ' is-hidden' : '' ) },
					el( 'button', { type: 'button', className: 'sc-layer__main', 'aria-pressed': on ? 'true' : 'false', onClick: function () { ctx.setSelected( i ); } },
						el( 'span', { className: 'dashicons ' + ( KIND_ICON[ l.type ] || 'dashicons-editor-paragraph' ), 'aria-hidden': 'true' } ),
						el( 'span', { className: 'sc-layer__name' }, name ), l.hidden ? el( 'span', { className: 'sc-layer__tag' }, __( 'hidden', 'scroll-craft-wp' ) ) : null ),
					el( 'span', { className: 'sc-layer__tools' },
						el( c.Button, { icon: l.hidden ? 'hidden' : 'visibility', label: l.hidden ? __( 'Show this piece on the page', 'scroll-craft-wp' ) : __( 'Hide this piece from the page', 'scroll-craft-wp' ), onClick: function () { ctx.onTimeline( { kind: 'hidden', index: i, hidden: ! l.hidden }, true ); } } ),
						el( c.Button, { icon: 'arrow-up-alt2', label: isFree( ctx.scene ) ? __( 'Send backward (behind the piece below it in the stack)', 'scroll-craft-wp' ) : __( 'Move earlier', 'scroll-craft-wp' ), disabled: i === 0, onClick: function () { move( i, -1 ); } } ),
						el( c.Button, { icon: 'arrow-down-alt2', label: isFree( ctx.scene ) ? __( 'Bring forward (in front of the piece above it)', 'scroll-craft-wp' ) : __( 'Move later', 'scroll-craft-wp' ), disabled: i === layers.length - 1, onClick: function () { move( i, 1 ); } } ),
						el( c.Button, { icon: 'admin-page', label: __( 'Duplicate this piece', 'scroll-craft-wp' ), disabled: layers.length >= 12, onClick: function () { ctx.duplicateLayer( i ); } } ),
						el( c.Button, { icon: 'trash', isDestructive: true, label: __( 'Delete this piece', 'scroll-craft-wp' ), title: layers.length <= 1 ? __( 'A scene needs at least one piece. Add another first, then delete this one.', 'scroll-craft-wp' ) : undefined, disabled: layers.length <= 1, onClick: function () { ctx.removeLayer( i ); props.notify( __( 'Piece deleted. Press Undo to bring it back.', 'scroll-craft-wp' ) ); } } ) ) );
			} ) ),
			layers.length < 12 ? el( 'div', { className: 'sc-addrow', role: 'group', 'aria-label': __( 'Add a piece', 'scroll-craft-wp' ) },
				[ [ 'heading', __( 'Heading', 'scroll-craft-wp' ) ], [ 'text', __( 'Text', 'scroll-craft-wp' ) ], [ 'button', __( 'Button', 'scroll-craft-wp' ) ], [ 'image', __( 'Picture', 'scroll-craft-wp' ) ], [ 'stat', __( 'Number', 'scroll-craft-wp' ) ] ].map( function ( a ) {
					return el( c.Button, { key: a[ 0 ], variant: 'secondary', size: 'small', onClick: function () { add( a[ 0 ] ); } }, '+ ' + a[ 1 ] );
				} ) ) : el( 'p', { className: 'sc-sec__help' }, __( 'This is the most pieces one scene can hold (12).', 'scroll-craft-wp' ) ) );
	}

	/* ---------------------------------------------------------------------------------------------------- help and use dialogs */

	function Dialog( props ) {
		var ref = useRef( null );
		useEffect( function () {
			var prev = document.activeElement;
			if ( ref.current ) { var f = ref.current.querySelector( 'button, [href], input, select, textarea' ); if ( f ) { f.focus(); } }
			function key( e ) {
				if ( e.key === 'Escape' ) { props.onClose(); return; }
				if ( e.key !== 'Tab' || ! ref.current ) { return; }
				var f = ref.current.querySelectorAll( 'a[href], button:not([disabled]), input:not([disabled]), select, textarea' );
				if ( ! f.length ) { return; }
				var first = f[ 0 ]; var last = f[ f.length - 1 ];
				if ( e.shiftKey && document.activeElement === first ) { e.preventDefault(); last.focus(); }
				else if ( ! e.shiftKey && document.activeElement === last ) { e.preventDefault(); first.focus(); }
			}
			document.addEventListener( 'keydown', key );
			return function () { document.removeEventListener( 'keydown', key ); if ( prev && prev.focus ) { prev.focus(); } };
		}, [] );
		return el( 'div', { className: 'sc-modal', onMouseDown: function ( e ) { if ( e.target === e.currentTarget ) { props.onClose(); } } },
			el( 'div', { className: 'sc-modal__box', role: 'dialog', 'aria-modal': 'true', 'aria-label': props.title, ref: ref },
				el( 'div', { className: 'sc-modal__head' }, el( 'h2', null, props.title ), el( c.Button, { icon: 'no-alt', label: __( 'Close', 'scroll-craft-wp' ), onClick: props.onClose } ) ),
				el( 'div', { className: 'sc-modal__body' }, props.children ) ) );
	}

	function HelpDialog( props ) {
		return el( Dialog, { title: __( 'Help', 'scroll-craft-wp' ), onClose: props.onClose },
			el( 'h3', null, __( 'What you are looking at', 'scroll-craft-wp' ) ),
			el( 'ul', { className: 'sc-help' },
				el( 'li', null, __( 'The big picture in the middle is a live preview of your scene. Drag "Scroll position" to see it move.', 'scroll-craft-wp' ) ),
				el( 'li', null, __( 'The panel on the right is where you change words, pictures, colours and movement.', 'scroll-craft-wp' ) ),
				el( 'li', null, __( 'Desktop, Tablet and Mobile above the preview show how it looks on each screen size.', 'scroll-craft-wp' ) ),
				el( 'li', null, __( 'Undo and Redo are at the top. Drafts save by themselves; "Publish" makes it visible to visitors.', 'scroll-craft-wp' ) ),
				el( 'li', null, __( 'Advanced, free placement: click a piece in the preview to select it, then drag it, pull the handles on its sides to resize it, or the round handle to turn it. The panel on the right shows the same numbers.', 'scroll-craft-wp' ) ) ),
			el( 'h3', null, __( 'Beginner and Advanced', 'scroll-craft-wp' ) ),
			el( 'p', null, __( 'Beginner shows only what most people need. Advanced adds the list of pieces, the timeline, layout, fonts and per-screen settings. It is the same scene either way, so you can switch back and forth without losing anything.', 'scroll-craft-wp' ) ),
			el( 'h3', null, __( 'Keyboard', 'scroll-craft-wp' ) ),
			el( 'p', null, __( 'Ctrl+Z undo, Ctrl+Y redo, Ctrl+S save (Cmd on a Mac). Tab moves between controls.', 'scroll-craft-wp' ) ),
				el( 'p', null, __( 'With a piece selected in the preview: arrow keys move it by 1% (Shift: 5%), Alt with the left or right arrow makes it narrower or wider, [ and ] turn it (Shift: 15 degrees). Hold Alt while dragging to turn snapping off.', 'scroll-craft-wp' ) ),
			el( 'p', null, el( 'a', { href: urls.learn }, __( 'Open the lessons', 'scroll-craft-wp' ) ) ) );
	}

	function download( filename, type, text ) {
		var blob = new Blob( [ text ], { type: type } );
		var a = document.createElement( 'a' );
		a.href = URL.createObjectURL( blob );
		a.download = filename;
		document.body.appendChild( a );
		a.click();
		setTimeout( function () { URL.revokeObjectURL( a.href ); document.body.removeChild( a ); }, 500 );
	}

	function CopyBox( props ) {
		var st = useState( false );
		return el( 'div', { className: 'sc-copybox' },
			el( 'code', null, props.text ),
			el( c.Button, { variant: 'secondary', onClick: function () {
				var done = function () { st[ 1 ]( true ); setTimeout( function () { st[ 1 ]( false ); }, 2000 ); };
				if ( navigator.clipboard && navigator.clipboard.writeText ) { navigator.clipboard.writeText( props.text ).then( done, done ); }
				else { var t = document.createElement( 'textarea' ); t.value = props.text; document.body.appendChild( t ); t.select(); try { document.execCommand( 'copy' ); } catch ( e ) { /* the text is selectable on screen */ } document.body.removeChild( t ); done(); }
			} }, st[ 0 ] ? __( 'Copied', 'scroll-craft-wp' ) : __( 'Copy', 'scroll-craft-wp' ) ),
			el( 'span', { className: 'screen-reader-text', role: 'status' }, st[ 0 ] ? __( 'Copied to the clipboard', 'scroll-craft-wp' ) : '' ) );
	}

	function UseDialog( props ) {
		var live = props.status === 'publish';
		var code = '[scroll_craft id="' + cfg.id + '"]';
		var info = useState( '' );
		function fail( e ) { info[ 1 ]( messageOf( e ) ); }
		return el( Dialog, { title: __( 'Use this scene on your website', 'scroll-craft-wp' ), onClose: props.onClose },
			el( 'p', { className: live ? 'sc-state is-live' : 'sc-state' }, live ? __( 'Published: visitors see this scene wherever you use it.', 'scroll-craft-wp' ) : __( 'Draft: visitors cannot see this scene yet. Publish it first.', 'scroll-craft-wp' ) ),
			! live ? el( 'p', null, cfg.canPublish
				? el( c.Button, { variant: 'primary', isBusy: props.busy, onClick: props.onPublish }, __( 'Publish now', 'scroll-craft-wp' ) )
				: __( 'You do not have permission to publish. Ask an editor or administrator to publish it.', 'scroll-craft-wp' ) ) : null,
			props.dirty ? el( 'p', { className: 'sc-warn', role: 'status' }, __( 'You have changes that are not saved yet. Save them first so the page shows the latest version.', 'scroll-craft-wp' ) ) : null,
			el( 'h3', null, __( 'The easy way: a shortcode (works everywhere)', 'scroll-craft-wp' ) ),
			el( 'p', null, __( 'Paste this into a Shortcode block, a text widget, or Elementor\'s Shortcode widget. The page always shows the latest published version, so you can change the scene here and every page that uses it updates.', 'scroll-craft-wp' ) ),
			el( CopyBox, { text: code } ),
			el( 'h3', null, __( 'In Elementor', 'scroll-craft-wp' ) ),
			props.scene && props.scene.layout === 'free'
				? el( 'p', null, __( 'This scene uses free placement, which the Scroll Craft Section widget\'s own controls cannot hold. In Elementor, add a Shortcode widget and paste the shortcode above: the scene looks exactly as it does here.', 'scroll-craft-wp' ) )
				: cfg.elementor
				? el( 'ol', null,
					el( 'li', null, __( 'Open the page in Elementor and add the "Scroll Craft Section" widget (search the widgets for "Scroll Craft").', 'scroll-craft-wp' ) ),
					el( 'li', null, __( 'In the widget panel open "Presets, reuse and export". Under "Reuse a scene made in the block editor or with a shortcode", choose this scene and press Load.', 'scroll-craft-wp' ) ),
					el( 'li', null, __( 'This copies the scene into that widget, so you can still change it there. For one scene shared by many pages, use the shortcode above in Elementor\'s Shortcode widget.', 'scroll-craft-wp' ) ) )
				: el( 'p', null, __( 'Elementor is not active on this site. If you use it, add the "Scroll Craft Section" widget, or paste the shortcode into Elementor\'s Shortcode widget.', 'scroll-craft-wp' ) ),
			el( 'h3', null, __( 'In the block editor', 'scroll-craft-wp' ) ),
			el( 'ol', null,
				el( 'li', null, __( 'Open the page, press the + button, search for "Scroll Craft Section" and add it.', 'scroll-craft-wp' ) ),
				el( 'li', null, __( 'In the block settings open "Reuse, export and import", and under "Replace this section with a saved scene" choose this scene. This copies the scene into the block.', 'scroll-craft-wp' ) ) ),
			el( 'p', null, el( 'a', { className: 'button', href: urls.newPage }, __( 'Start a new page', 'scroll-craft-wp' ) ), ' ', el( 'a', { className: 'button', href: urls.scenes }, __( 'My scenes', 'scroll-craft-wp' ) ) ),
			el( 'h3', null, __( 'Keep a copy or move it to another site', 'scroll-craft-wp' ) ),
			el( 'p', { className: 'sc-sec__help' }, __( 'JSON can be imported on another site that has Scroll Craft. HTML is a standalone page that needs no WordPress. Pictures and videos are listed, not included.', 'scroll-craft-wp' ) ),
			el( c.Button, { variant: 'secondary', onClick: function () { api( { path: NS + '/scenes/export', method: 'POST', data: { scene: props.scene } } ).then( function ( r ) { download( r.filename, 'application/json', r.json ); info[ 1 ]( __( 'Scene file downloaded.', 'scroll-craft-wp' ) ); } ).catch( fail ); } }, __( 'Download scene file (JSON)', 'scroll-craft-wp' ) ), ' ',
			el( c.Button, { variant: 'secondary', onClick: function () { api( { path: NS + '/scenes/export-html', method: 'POST', data: { scene: props.scene } } ).then( function ( r ) { download( r.filename, 'text/html', r.html ); info[ 1 ]( ( r.notes || [] ).join( ' ' ) || __( 'Page downloaded.', 'scroll-craft-wp' ) ); } ).catch( fail ); } }, __( 'Download as a web page (HTML)', 'scroll-craft-wp' ) ),
			info[ 0 ] ? el( 'p', { role: 'status', className: 'sc-sec__help' }, info[ 0 ] ) : null );
	}

	/* ---------------------------------------------------------------------------------------------------- the app */

	function Studio( props ) {
		var hist = useHistory( props.scene );
		var tl = useState( props.title );
		var title = tl[ 0 ];
		var ps = useState( props.status );
		var postStatus = ps[ 0 ];
		var ss = useState( 'saved' );
		var saveState = ss[ 0 ];
		var sm = useState( '' );
		var saveNote = sm[ 0 ];
		var ms = useState( cfg.mode || 'beginner' );
		var mode = ms[ 0 ];
		var dlg = useState( cfg.isNew ? 'name' : '' );
		var dialog = dlg[ 0 ];
		var nt = useState( '' );
		var toast = nt[ 0 ];
		var hs = useState( window.innerHeight );
		var em = useState( true );
		var editMode = em[ 0 ];
		var vh = hs[ 0 ];
		var nameRef = useRef( null );
		var timer = useRef( 0 );
		var latest = useRef( {} );
		var dirty = saveState === 'dirty' || saveState === 'error';
		latest.current = { title: title, status: postStatus, scene: hist.scene, saveState: saveState };

		var scene = hist.scene;
		var ctx = P.useSceneEditor( { scene: scene }, function ( a ) { hist.commit( a.scene, true ); markDirty(); } );
		ctx = Object.assign( {}, ctx, { hideTimeline: true, hideShare: true } );

		function onGeo( i, patch ) {
			var l = ctx.layers[ i ];
			if ( ! l ) { return; }
			var copy = ctx.layers.slice();
			copy[ i ] = withGeo( l, ctx.device, patch );
			ctx.setLayers( copy );
		}
		function onSelectPiece( i ) { if ( i >= 0 ) { ctx.setSelected( i ); } }
		var free = isFree( scene );
		var editing = free && mode === 'advanced' && editMode;
		/* Selecting a piece brings its Layout and position to the top of the settings, where people look first. */
		useEffect( function () { var a = document.querySelector( '.sc-right' ); if ( a && free && mode === 'advanced' ) { a.scrollTop = 0; } }, [ ctx.selected, free, mode ] );

		function notify( msg ) { nt[ 1 ]( msg ); clearTimeout( notify.t ); notify.t = setTimeout( function () { nt[ 1 ]( '' ); }, 6000 ); }

		/* Save: validate with the plugin's own validator first, then write the scene post through the REST API. */
		function save( opts ) {
			opts = opts || {};
			var cur = latest.current;
			ss[ 1 ]( 'saving' );
			sm[ 1 ]( '' );
			return api( { path: NS + '/scenes/validate', method: 'POST', data: { scene: cur.scene } } ).then( function ( v ) {
				if ( v && v.ok === false ) { throw { errors: v.errors }; }
				var content = blockMarkup( cur.scene );
				var data = { title: cur.title || __( 'Untitled scene', 'scroll-craft-wp' ), content: content };
				if ( opts.status ) { data.status = opts.status; }
				return api( { path: '/wp/v2/scroll-craft-scenes/' + cfg.id, method: 'POST', data: data } );
			} ).then( function ( r ) {
				if ( r && r.status ) { ps[ 1 ]( r.status ); }
				// Anything changed while the request was in flight stays "unsaved".
				if ( latest.current.scene === cur.scene && latest.current.title === cur.title ) { ss[ 1 ]( 'saved' ); } else { ss[ 1 ]( 'dirty' ); }
				return r;
			} ).catch( function ( e ) {
				ss[ 1 ]( 'error' );
				sm[ 1 ]( messageOf( e ) );
				throw e;
			} );
		}
		function markDirty() {
			ss[ 1 ]( 'dirty' );
			clearTimeout( timer.current );
			// A draft saves itself. A published scene never does: visitors would see half-finished edits.
			if ( latest.current.status !== 'publish' ) { timer.current = setTimeout( function () { save().catch( function () {} ); }, 1600 ); }
		}
		useEffect( function () {
			function before( e ) { if ( latest.current.saveState === 'dirty' || latest.current.saveState === 'error' ) { e.preventDefault(); e.returnValue = ''; } }
			function key( e ) {
				var mod = e.ctrlKey || e.metaKey;
				if ( ! mod ) { return; }
				var k = ( e.key || '' ).toLowerCase();
				if ( k === 's' ) { e.preventDefault(); save().catch( function () {} ); }
				else if ( ! isTyping() && k === 'z' && ! e.shiftKey ) { e.preventDefault(); hist.undo(); markDirty(); }
				else if ( ! isTyping() && ( k === 'y' || ( k === 'z' && e.shiftKey ) ) ) { e.preventDefault(); hist.redo(); markDirty(); }
			}
			window.addEventListener( 'beforeunload', before );
			window.addEventListener( 'keydown', key );
			function size() { hs[ 1 ]( window.innerHeight ); }
			size();
			var rt = 0;
			function onResize() { clearTimeout( rt ); rt = setTimeout( size, 250 ); }
			window.addEventListener( 'resize', onResize );
			return function () { window.removeEventListener( 'beforeunload', before ); window.removeEventListener( 'keydown', key ); window.removeEventListener( 'resize', onResize ); };
		}, [] );
		useEffect( function () { if ( dialog === 'name' && nameRef.current ) { nameRef.current.focus(); nameRef.current.select(); } }, [ dialog ] );

		function setTitle( v ) { tl[ 1 ]( v ); markDirty(); }
		function setMode( m ) {
			ms[ 1 ]( m );
			api( { path: NS + '/studio/prefs', method: 'POST', data: { mode: m } } ).catch( function () {} );
		}
		function publish() {
			save( { status: 'publish' } ).then( function () { notify( __( 'Published. Visitors can now see this scene wherever you have used it.', 'scroll-craft-wp' ) ); } ).catch( function () {} );
		}
		function unpublish() {
			if ( ! window.confirm( __( 'Take this scene off your website? Pages that use it will stop showing it until you publish it again. Nothing is deleted.', 'scroll-craft-wp' ) ) ) { return; }
			save( { status: 'draft' } ).then( function () { notify( __( 'Back to draft. Visitors no longer see it.', 'scroll-craft-wp' ) ); } ).catch( function () {} );
		}

		var statusText = saveState === 'saving' ? __( 'Saving…', 'scroll-craft-wp' )
			: saveState === 'error' ? __( 'Not saved: see the message below', 'scroll-craft-wp' )
			: saveState === 'dirty' ? ( postStatus === 'publish' ? __( 'Unsaved changes', 'scroll-craft-wp' ) : __( 'Saving soon…', 'scroll-craft-wp' ) )
			: ( postStatus === 'publish' ? __( 'All changes saved', 'scroll-craft-wp' ) : __( 'All changes saved (draft)', 'scroll-craft-wp' ) );
		/* The preview takes the height left over: the Advanced timeline needs room underneath. */
		var previewH = mode === 'advanced' ? Math.max( 240, Math.min( 520, vh - 600 ) ) : Math.max( 380, Math.min( 760, vh - 330 ) );
		var sizes = { desktop: [ '100%', previewH ], tablet: [ '820px', previewH ], mobile: [ '390px', previewH ] };
		var live = postStatus === 'publish';

		return el( 'div', { className: 'sc-app sc-mode-' + mode },
			el( 'header', { className: 'sc-bar' },
				el( 'a', { className: 'sc-bar__back', href: urls.scenes }, el( 'span', { className: 'dashicons dashicons-arrow-left-alt2', 'aria-hidden': 'true' } ), el( 'span', null, __( 'My scenes', 'scroll-craft-wp' ) ) ),
				el( 'div', { className: 'sc-bar__name' }, el( 'label', { className: 'screen-reader-text', htmlFor: 'sc-name' }, __( 'Scene name', 'scroll-craft-wp' ) ),
					el( 'input', { id: 'sc-name', ref: nameRef, type: 'text', value: title, maxLength: 120, placeholder: __( 'Name your scene', 'scroll-craft-wp' ), onChange: function ( e ) { setTitle( e.target.value ); } } ) ),
				el( 'span', { className: 'sc-bar__status is-' + saveState, role: 'status', 'aria-live': 'polite' }, statusText ),
				el( 'div', { className: 'sc-bar__group' },
					el( c.Button, { icon: 'undo', label: __( 'Undo', 'scroll-craft-wp' ), disabled: ! hist.canUndo, onClick: function () { hist.undo(); markDirty(); } } ),
					el( c.Button, { icon: 'redo', label: __( 'Redo', 'scroll-craft-wp' ), disabled: ! hist.canRedo, onClick: function () { hist.redo(); markDirty(); } } ) ),
				el( Seg, { label: __( 'Editing level', 'scroll-craft-wp' ), value: mode, onChange: setMode, options: [ { value: 'beginner', label: __( 'Beginner', 'scroll-craft-wp' ) }, { value: 'advanced', label: __( 'Advanced', 'scroll-craft-wp' ) } ] } ),
				el( c.Button, { icon: 'editor-help', label: __( 'Help', 'scroll-craft-wp' ), onClick: function () { dlg[ 1 ]( 'help' ); } } ),
				live ? el( c.Button, { variant: 'secondary', onClick: function () { save().catch( function () {} ); }, disabled: saveState === 'saving' || saveState === 'saved' }, __( 'Save changes', 'scroll-craft-wp' ) ) : null,
				live ? el( c.Button, { variant: 'tertiary', onClick: unpublish }, __( 'Unpublish', 'scroll-craft-wp' ) ) : null,
				! live && cfg.canPublish ? el( c.Button, { variant: 'primary', onClick: publish, isBusy: saveState === 'saving' }, __( 'Publish', 'scroll-craft-wp' ) ) : null,
				el( c.Button, { variant: live ? 'primary' : 'secondary', onClick: function () { dlg[ 1 ]( 'use' ); } }, __( 'Use this scene', 'scroll-craft-wp' ) ) ),
			saveNote ? el( 'p', { className: 'sc-bar__error', role: 'alert' }, __( 'This scene was not saved: ', 'scroll-craft-wp' ) + saveNote ) : null,
			toast ? el( 'p', { className: 'sc-toast', role: 'status' }, toast ) : null,
			el( 'div', { className: 'sc-body' },
				mode === 'advanced' ? el( 'aside', { className: 'sc-left', 'aria-label': __( 'Pieces', 'scroll-craft-wp' ) }, el( LayerList, { ctx: ctx, notify: notify } ) ) : null,
				el( 'main', { className: 'sc-center' },
					el( 'div', { className: 'sc-center__tools' },
						el( Seg, { label: __( 'Preview screen size', 'scroll-craft-wp' ), value: ctx.device, onChange: ctx.setDevice, options: [ { value: 'desktop', label: __( 'Desktop', 'scroll-craft-wp' ), icon: 'dashicons-desktop' }, { value: 'tablet', label: __( 'Tablet', 'scroll-craft-wp' ), icon: 'dashicons-tablet' }, { value: 'mobile', label: __( 'Mobile', 'scroll-craft-wp' ), icon: 'dashicons-smartphone' } ] } ),
						free && mode === 'advanced' ? el( Seg, { label: __( 'What the preview shows', 'scroll-craft-wp' ), value: editMode ? 'edit' : 'play', onChange: function ( v ) { ctx.setPlaying( false ); em[ 1 ]( v === 'edit' ); }, options: [ { value: 'edit', label: __( 'Edit layout', 'scroll-craft-wp' ), icon: 'dashicons-move' }, { value: 'play', label: __( 'Preview animation', 'scroll-craft-wp' ), icon: 'dashicons-controls-play' } ] } ) : null,
						free && mode === 'advanced' && ctx.device !== 'desktop' ? el( 'span', { className: 'sc-devtag', role: 'status' }, sprintf( /* translators: %s: Tablet or Mobile */ __( 'Editing the %s layout only', 'scroll-craft-wp' ), ctx.device === 'tablet' ? __( 'Tablet', 'scroll-craft-wp' ) : __( 'Mobile', 'scroll-craft-wp' ) ) ) : null ),
					el( 'div', { className: 'sc-stage' + ( free ? ' sc-stage--free' : '' ), 'data-device': ctx.device },
						free
							? el( FreeStage, { maxH: previewH, scene: scene, layers: ctx.layers, device: ctx.device, position: ctx.position, editMode: editing, selected: ctx.selected, onSelect: onSelectPiece, onGeo: onGeo } )
							: el( P.LiveFrame, { key: ctx.device + ':' + previewH, scene: scene, position: ctx.position, device: ctx.device, sizes: sizes } ) ),
					editing
						? el( 'div', { className: 'sc-scrub sc-scrub--edit' }, el( 'p', { className: 'sc-hint', role: 'status' }, __( 'Editing the layout: every piece is shown finished and still. Drag a piece, pull its side handles to resize it, or use the round handle to turn it. Alt keeps it from snapping. Choose "Preview animation" to watch it move.', 'scroll-craft-wp' ) ),
							el( 'button', { type: 'button', className: 'button', onClick: function () { em[ 1 ]( false ); ctx.setPosition( 0 ); ctx.setPlaying( true ); } }, __( 'Play the animation', 'scroll-craft-wp' ) ) )
						: el( 'div', { className: 'sc-scrub' },
							el( 'button', { type: 'button', className: 'button', onClick: function () { ctx.setPlaying( ! ctx.playing ); } }, ctx.playing ? __( 'Pause', 'scroll-craft-wp' ) : __( 'Play', 'scroll-craft-wp' ) ),
							mode === 'advanced'
								? el( 'span', { className: 'sc-scrub__pos' }, __( 'Scroll position', 'scroll-craft-wp' ), ' ', el( 'output', null, Math.round( ctx.position * 100 ) + '%' ), ' ', el( 'span', { className: 'sc-sec__help' }, __( '(drag the playhead in the timeline below)', 'scroll-craft-wp' ) ) )
								: el( Fragment, null,
									el( 'label', { htmlFor: 'sc-pos' }, __( 'Scroll position', 'scroll-craft-wp' ) ),
									el( 'input', { id: 'sc-pos', type: 'range', min: 0, max: 100, value: Math.round( ctx.position * 100 ), onChange: function ( e ) { ctx.setPlaying( false ); ctx.setPosition( parseInt( e.target.value, 10 ) / 100 ); } } ),
									el( 'output', { htmlFor: 'sc-pos' }, Math.round( ctx.position * 100 ) + '%' ) ) ),
					! editing ? el( 'p', { className: 'sc-hint' }, mode === 'advanced' ? __( 'This is the real animation. Drag the playhead in the timeline below to scroll through it, or press Play.', 'scroll-craft-wp' ) : __( 'This is the real animation. Drag the slider to scroll through it, or press Play.', 'scroll-craft-wp' ) ) : null ),
				el( 'aside', { className: 'sc-right', 'aria-label': __( 'Settings', 'scroll-craft-wp' ) },
					mode === 'beginner'
						? el( BeginnerPanel, { ctx: ctx, notify: notify, goAdvanced: function () { setMode( 'advanced' ); } } )
						: el( 'div', { className: 'sc-advanced' }, el( LayoutPanel, { ctx: ctx, notify: notify } ), el( P.Inspector, { ctx: ctx } ) ) ) ),
			mode === 'advanced' ? el( 'footer', { className: 'sc-timeline', 'aria-label': __( 'Timeline', 'scroll-craft-wp' ) },
				el( P.Timeline, { layers: ctx.layers, span: ctx.spanFor( ctx.device ), device: ctx.device, selected: ctx.selected, position: ctx.position, onChange: ctx.onTimeline, onSeek: function ( p ) { ctx.setPlaying( false ); ctx.setPosition( p ); if ( free && editMode ) { em[ 1 ]( false ); } }, onSelect: ctx.setSelected } ) ) : null,
			dialog === 'help' ? el( HelpDialog, { onClose: function () { dlg[ 1 ]( '' ); } } ) : null,
			dialog === 'use' ? el( UseDialog, { onClose: function () { dlg[ 1 ]( '' ); }, status: postStatus, busy: saveState === 'saving', dirty: dirty, scene: scene, onPublish: publish } ) : null,
			dialog === 'name' ? el( Dialog, { title: __( 'Welcome to the Studio', 'scroll-craft-wp' ), onClose: function () { dlg[ 1 ]( '' ); } },
				el( 'p', null, __( 'Your scene is ready to change. Click any words on the right and type your own. The preview updates as you type, and your work saves itself while it is a draft.', 'scroll-craft-wp' ) ),
				el( 'p', null, __( 'Start by giving it a name, so you can find it later. Only you see the name.', 'scroll-craft-wp' ) ),
				el( c.Button, { variant: 'primary', onClick: function () { dlg[ 1 ]( '' ); if ( nameRef.current ) { nameRef.current.focus(); } } }, __( 'Got it', 'scroll-craft-wp' ) ) ) : null );
	}

	/* ---------------------------------------------------------------------------------------------------- load */

	function Loader() {
		var st = useState( { state: 'loading' } );
		useEffect( function () {
			var live = true;
			Promise.all( [
				api( { path: NS + '/scenes/get', method: 'POST', data: { scene_id: cfg.id } } ),
				api( { path: '/wp/v2/scroll-craft-scenes/' + cfg.id + '?context=edit&_fields=status,title' } ),
			] ).then( function ( r ) {
				if ( live ) { st[ 1 ]( { state: 'ready', scene: r[ 0 ].scene, title: ( r[ 1 ].title && r[ 1 ].title.raw ) || r[ 0 ].name || '', status: r[ 1 ].status } ); }
			} ).catch( function ( e ) { if ( live ) { st[ 1 ]( { state: 'error', message: messageOf( e ) } ); } } );
			return function () { live = false; };
		}, [] );
		var s = st[ 0 ];
		if ( s.state === 'loading' ) { return el( 'p', { className: 'scroll-craft-studio__loading', role: 'status' }, __( 'Opening the Studio…', 'scroll-craft-wp' ) ); }
		if ( s.state === 'error' ) {
			return el( 'div', { className: 'sc-fail', role: 'alert' },
				el( 'h2', null, __( 'This scene cannot be opened in the Studio', 'scroll-craft-wp' ) ),
				el( 'p', null, s.message ),
				el( 'p', null, __( 'Nothing has been changed. You can still open it in the block editor to see what needs fixing.', 'scroll-craft-wp' ) ),
				el( 'p', null, el( 'a', { className: 'button button-primary', href: urls.blocks }, __( 'Open in the block editor', 'scroll-craft-wp' ) ), ' ', el( 'a', { className: 'button', href: urls.scenes }, __( 'Back to my scenes', 'scroll-craft-wp' ) ) ) );
		}
		return el( Studio, { scene: s.scene, title: s.title, status: s.status } );
	}

	root.innerHTML = '';
	if ( wp.element.createRoot ) { wp.element.createRoot( root ).render( el( Loader ) ); } else { wp.element.render( el( Loader ), root ); }
}( window.wp ) );
