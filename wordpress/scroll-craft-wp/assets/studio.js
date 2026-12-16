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
		}
		return el( Fragment, null, layers.map( function ( l, i ) {
			var key = 'l' + i;
			var onSel = function () { ctx.setSelected( i ); };
			if ( l.type === 'image' ) {
				return el( 'div', { key: key, className: 'sc-field', onFocus: onSel },
					el( P.MediaPicker, { label: l.name || __( 'Picture', 'scroll-craft-wp' ), value: l.image, allowedTypes: [ 'image' ], onChange: function ( id ) { patch( i, { image: id } ); } } ),
					l.image ? el( c.TextControl, { label: __( 'Describe the picture', 'scroll-craft-wp' ), help: __( 'Read aloud to people who cannot see it. Say what it shows.', 'scroll-craft-wp' ), value: l.alt || '', maxLength: 200, onChange: function ( v ) { patch( i, { alt: v } ); } } ) : null,
					el( c.TextControl, { label: __( 'Caption', 'scroll-craft-wp' ), value: l.text || '', maxLength: 120, onChange: function ( v ) { patch( i, { text: v } ); } } ) );
			}
			if ( l.type === 'stat' ) {
				return el( 'div', { key: key, className: 'sc-field', onFocus: onSel },
					el( c.TextControl, { label: l.name || __( 'Number', 'scroll-craft-wp' ), type: 'number', value: typeof l.value === 'number' ? l.value : 0, onChange: function ( v ) { var n = parseFloat( v ); patch( i, { value: isNaN( n ) ? 0 : n } ); } } ),
					el( c.TextControl, { label: __( 'What it counts', 'scroll-craft-wp' ), value: l.text || '', maxLength: 80, onChange: function ( v ) { patch( i, { text: v } ); } } ) );
			}
			var label = l.type === 'heading' ? __( 'Headline', 'scroll-craft-wp' ) : l.type === 'button' ? __( 'Button text', 'scroll-craft-wp' ) : __( 'Text', 'scroll-craft-wp' );
			if ( l.name && l.type !== 'button' ) { label = l.name; }
			var tagged = typeof l.text === 'string' && /<\s*\/?\s*[a-zA-Z!?]/.test( l.text );
			return el( 'div', { key: key, className: 'sc-field', onFocus: onSel },
				l.type === 'text'
					? el( c.TextareaControl, { label: label, rows: 3, value: l.text || '', onChange: function ( v ) { patch( i, { text: v } ); } } )
					: el( c.TextControl, { label: label, value: l.text || '', maxLength: 300, onChange: function ( v ) { patch( i, { text: v } ); } } ),
				tagged ? el( 'p', { className: 'sc-warn', role: 'alert' }, __( 'Web code (HTML) is not allowed here, so this text will not show. Remove the < and > parts.', 'scroll-craft-wp' ) ) : null,
				l.type === 'button' ? el( c.TextControl, { label: __( 'Where the button goes', 'scroll-craft-wp' ), help: __( 'A web address (https://…), a page (/contact), a spot on this page (#order), mailto: or tel:', 'scroll-craft-wp' ), value: l.url || '', onChange: function ( v ) { patch( i, { url: v } ); } } ) : null );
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
				} ) ),
			el( Section, { title: __( 'Text position', 'scroll-craft-wp' ) },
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

	/* ---------------------------------------------------------------------------------------------------- advanced: layer list */

	var KIND_ICON = { heading: 'dashicons-heading', text: 'dashicons-editor-paragraph', button: 'dashicons-button', image: 'dashicons-format-image', stat: 'dashicons-chart-bar' };
	function LayerList( props ) {
		var ctx = props.ctx;
		var layers = ctx.layers;
		function add( type ) {
			var row = type === 'heading' ? { type: 'heading', text: __( 'New heading', 'scroll-craft-wp' ), level: 2 } : type === 'button' ? { type: 'button', text: __( 'Button', 'scroll-craft-wp' ), url: '#' } : type === 'image' ? { type: 'image', hidden: true, text: '' } : type === 'stat' ? { type: 'stat', value: 100, text: __( 'What it counts', 'scroll-craft-wp' ) } : { type: 'text', text: __( 'New text', 'scroll-craft-wp' ) };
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
						el( c.Button, { icon: 'arrow-up-alt2', label: __( 'Move earlier', 'scroll-craft-wp' ), disabled: i === 0, onClick: function () { move( i, -1 ); } } ),
						el( c.Button, { icon: 'arrow-down-alt2', label: __( 'Move later', 'scroll-craft-wp' ), disabled: i === layers.length - 1, onClick: function () { move( i, 1 ); } } ),
						el( c.Button, { icon: 'admin-page', label: __( 'Duplicate this piece', 'scroll-craft-wp' ), disabled: layers.length >= 12, onClick: function () { ctx.duplicateLayer( i ); } } ),
						el( c.Button, { icon: 'trash', isDestructive: true, label: __( 'Delete this piece', 'scroll-craft-wp' ), disabled: layers.length <= 1, onClick: function () { ctx.removeLayer( i ); props.notify( __( 'Piece deleted. Press Undo to bring it back.', 'scroll-craft-wp' ) ); } } ) ) );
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
				el( 'li', null, __( 'Undo and Redo are at the top. Drafts save by themselves; "Publish" makes it visible to visitors.', 'scroll-craft-wp' ) ) ),
			el( 'h3', null, __( 'Beginner and Advanced', 'scroll-craft-wp' ) ),
			el( 'p', null, __( 'Beginner shows only what most people need. Advanced adds the list of pieces, the timeline, layout, fonts and per-screen settings. It is the same scene either way, so you can switch back and forth without losing anything.', 'scroll-craft-wp' ) ),
			el( 'h3', null, __( 'Keyboard', 'scroll-craft-wp' ) ),
			el( 'p', null, __( 'Ctrl+Z undo, Ctrl+Y redo, Ctrl+S save (Cmd on a Mac). Tab moves between controls.', 'scroll-craft-wp' ) ),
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
			cfg.elementor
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
		var vh = hs[ 0 ];
		var nameRef = useRef( null );
		var timer = useRef( 0 );
		var latest = useRef( {} );
		var dirty = saveState === 'dirty' || saveState === 'error';
		latest.current = { title: title, status: postStatus, scene: hist.scene, saveState: saveState };

		var scene = hist.scene;
		var ctx = P.useSceneEditor( { scene: scene }, function ( a ) { hist.commit( a.scene, true ); markDirty(); } );
		ctx = Object.assign( {}, ctx, { hideTimeline: true, hideShare: true } );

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
						el( Seg, { label: __( 'Preview screen size', 'scroll-craft-wp' ), value: ctx.device, onChange: ctx.setDevice, options: [ { value: 'desktop', label: __( 'Desktop', 'scroll-craft-wp' ), icon: 'dashicons-desktop' }, { value: 'tablet', label: __( 'Tablet', 'scroll-craft-wp' ), icon: 'dashicons-tablet' }, { value: 'mobile', label: __( 'Mobile', 'scroll-craft-wp' ), icon: 'dashicons-smartphone' } ] } ) ),
					el( 'div', { className: 'sc-stage', 'data-device': ctx.device }, el( P.LiveFrame, { key: ctx.device + ':' + previewH, scene: scene, position: ctx.position, device: ctx.device, sizes: sizes } ) ),
					el( 'div', { className: 'sc-scrub' },
						el( 'button', { type: 'button', className: 'button', onClick: function () { ctx.setPlaying( ! ctx.playing ); } }, ctx.playing ? __( 'Pause', 'scroll-craft-wp' ) : __( 'Play', 'scroll-craft-wp' ) ),
						el( 'label', { htmlFor: 'sc-pos' }, __( 'Scroll position', 'scroll-craft-wp' ) ),
						el( 'input', { id: 'sc-pos', type: 'range', min: 0, max: 100, value: Math.round( ctx.position * 100 ), onChange: function ( e ) { ctx.setPlaying( false ); ctx.setPosition( parseInt( e.target.value, 10 ) / 100 ); } } ),
						el( 'output', { htmlFor: 'sc-pos' }, Math.round( ctx.position * 100 ) + '%' ) ),
					el( 'p', { className: 'sc-hint' }, __( 'This is the real animation. Drag the slider to scroll through it, or press Play.', 'scroll-craft-wp' ) ) ),
				el( 'aside', { className: 'sc-right', 'aria-label': __( 'Settings', 'scroll-craft-wp' ) },
					mode === 'beginner'
						? el( BeginnerPanel, { ctx: ctx, notify: notify, goAdvanced: function () { setMode( 'advanced' ); } } )
						: el( 'div', { className: 'sc-advanced' }, el( P.Inspector, { ctx: ctx } ) ) ) ),
			mode === 'advanced' ? el( 'footer', { className: 'sc-timeline', 'aria-label': __( 'Timeline', 'scroll-craft-wp' ) },
				el( P.Timeline, { layers: ctx.layers, span: ctx.spanFor( ctx.device ), device: ctx.device, selected: ctx.selected, onChange: ctx.onTimeline, onSeek: ctx.setPosition, onSelect: ctx.setSelected, onDevice: ctx.setDevice } ) ) : null,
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
