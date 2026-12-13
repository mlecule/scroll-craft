/**
 * Scroll Craft: visual timeline.
 *
 * One component, used by the Gutenberg block and the Elementor widget, so both
 * editors behave the same. It edits the shared scene schema's layer timing
 * (`from` and `to`, as fractions 0..1 of the section's scroll) and reports every
 * change to its host, which owns the data. It contains no animation code: the host
 * previews a position by moving the page under the canonical engine (Elementor) or
 * by showing the same cue windows (Gutenberg's static preview).
 *
 * Everything draggable is also reachable without a mouse: handles are keyboard
 * sliders (arrows, Shift for big steps, Home/End), every layer has number fields,
 * and the playhead is a normal range input.
 *
 *   var t = ScrollCraftTimeline.create( element, {
 *     layers: [ { name, type, from, to, hidden } ],   // to === null: stays until the end
 *     span: 3, device: 'desktop',
 *     i18n: { ... },
 *     onChange: function ( change, final ) {},        // see "Changes" below
 *     onSeek: function ( progress ) {},               // 0..1
 *     onSelect: function ( index ) {}
 *   } );
 *   t.update( { layers, span } ); t.setProgress( 0.4 ); t.destroy();
 *
 * Changes (one object per user action; `final` is false while a drag is in progress):
 *   { kind: 'timing',    index, from, to }
 *   { kind: 'hidden',    index, hidden }
 *   { kind: 'name',      index, name }
 *   { kind: 'move',      index, to }          reorder: new position
 *   { kind: 'duplicate', index }
 *   { kind: 'delete',    index }
 *   { kind: 'span',      value }
 *   { kind: 'reset',     index }              restore the automatic timing
 */
( function ( root ) {
	'use strict';

	var MIN_GAP = 0.02;
	var MAX_FROM = 0.95;
	var SPAN_MIN = 1.5;
	var SPAN_MAX = 8;

	var DEFAULT_I18N = {
		timeline: 'Timeline',
		hint: 'Drag a bar to move it, drag its ends to change when it appears and when it goes. Or use the arrow keys on a selected end, or the number boxes below.',
		empty: 'No text pieces yet. Add one to see it here.',
		position: 'Position in the scroll',
		playhead: 'Playhead',
		appears: 'Appears at (%)',
		gone: 'Gone at (%)',
		stays: 'Stays until the end',
		show: 'Show',
		hide: 'Hide',
		hidden: 'hidden',
		up: 'Move earlier in the list',
		down: 'Move later in the list',
		duplicate: 'Duplicate',
		remove: 'Delete',
		reset: 'Reset timing',
		name: 'Name',
		length: 'Scroll length (screens)',
		overlap: 'Overlapping',
		noOverlap: 'Nothing overlaps.',
		overlapSummary: 'Pieces overlap from %1 to %2 (up to %3 at once).',
		piece: 'Piece',
		selected: 'Selected',
		startHandle: 'Appears at',
		endHandle: 'Gone at',
		device: 'Preview device',
		desktop: 'Desktop',
		tablet: 'Tablet',
		mobile: 'Mobile',
		confirmDelete: 'Delete this piece?'
	};

	function clamp( v, lo, hi ) { return Math.max( lo, Math.min( hi, v ) ); }
	function pct( f ) { return Math.round( f * 100 ); }
	function frac( p ) { return Math.round( p ) / 100; }
	function el( tag, attrs, children ) {
		var n = document.createElement( tag );
		Object.keys( attrs || {} ).forEach( function ( k ) {
			if ( k === 'text' ) { n.textContent = attrs[ k ]; }
			else if ( k === 'class' ) { n.className = attrs[ k ]; }
			else if ( attrs[ k ] !== null && attrs[ k ] !== undefined && attrs[ k ] !== false ) { n.setAttribute( k, attrs[ k ] === true ? '' : attrs[ k ] ); }
		} );
		( children || [] ).forEach( function ( c ) { if ( c ) { n.appendChild( c ); } } );
		return n;
	}
	function fmt( s, a ) {
		return String( s ).replace( /%(\d)/g, function ( m, i ) { return a[ i - 1 ] !== undefined ? a[ i - 1 ] : m; } );
	}

	/* The automatic start time the validator would pick for a layer at this position. */
	function autoFrom( i ) { return Math.min( Math.round( ( 0.05 + i * 0.15 ) * 10000 ) / 10000, 0.9 ); }

	function create( host, opts ) {
		var i18n = Object.assign( {}, DEFAULT_I18N, opts.i18n || {} );
		var state = {
			layers: ( opts.layers || [] ).map( normalise ),
			span: opts.span || 3,
			device: opts.device || 'desktop',
			progress: 0,
			selected: Math.min( Math.max( opts.selected || 0, 0 ), Math.max( 0, ( opts.layers || [] ).length - 1 ) )
		};
		var uid = 'sct-' + Math.random().toString( 36 ).slice( 2, 8 );
		var dead = false;
		var drag = null;
		var live = el( 'div', { class: 'sct__live', 'aria-live': 'polite', role: 'status' } );
		var ui = {};

		function normalise( l ) {
			return {
				name: l.name || '',
				type: l.type || 'text',
				label: l.label || '',
				from: clamp( Number( l.from ) || 0, 0, MAX_FROM ),
				to: l.to === null || l.to === undefined || Number( l.to ) >= 1 ? null : clamp( Number( l.to ), 0.02, 1 ),
				hidden: !! l.hidden
			};
		}
		function end( l ) { return l.to === null ? 1 : l.to; }
		function title( l, i ) {
			var base = l.name || l.label || ( i18n.piece + ' ' + ( i + 1 ) );
			return l.hidden ? base + ' (' + i18n.hidden + ')' : base;
		}
		function say( msg ) { live.textContent = ''; setTimeout( function () { if ( ! dead ) { live.textContent = msg; } }, 30 ); }

		// ------------------------------------------------------------- overlap map.
		function overlap() {
			var counts = [];
			var max = 0;
			for ( var s = 0; s < 100; s++ ) {
				var c = 0;
				var mid = ( s + 0.5 ) / 100;
				state.layers.forEach( function ( l ) { if ( ! l.hidden && mid >= l.from && mid < end( l ) ) { c++; } } );
				counts.push( c );
				if ( c > max ) { max = c; }
			}
			var first = -1;
			var last = -1;
			counts.forEach( function ( c, s ) { if ( c > 1 ) { if ( first < 0 ) { first = s; } last = s; } } );
			return { counts: counts, max: max, first: first, last: last };
		}

		// ------------------------------------------------------------------ build.
		function build() {
			host.innerHTML = '';
			host.classList.add( 'sct' );
			ui.root = el( 'div', { class: 'sct__root', role: 'group', 'aria-label': i18n.timeline } );

			// Top bar: scroll length and device.
			var lenId = uid + '-len';
			ui.len = el( 'input', { id: lenId, type: 'number', min: SPAN_MIN, max: SPAN_MAX, step: '0.5', value: state.span, class: 'sct__num' } );
			ui.len.addEventListener( 'change', function () {
				var v = clamp( parseFloat( ui.len.value ) || state.span, SPAN_MIN, SPAN_MAX );
				ui.len.value = v;
				state.span = v;
				emit( { kind: 'span', value: v }, true );
			} );
			var devices = el( 'div', { class: 'sct__devices', role: 'group', 'aria-label': i18n.device } );
			[ 'desktop', 'tablet', 'mobile' ].forEach( function ( d ) {
				var b = el( 'button', { type: 'button', class: 'sct__btn sct__device', 'data-device': d, 'aria-pressed': d === state.device ? 'true' : 'false', text: i18n[ d ] } );
				b.addEventListener( 'click', function () {
					state.device = d;
					Array.prototype.forEach.call( devices.children, function ( x ) { x.setAttribute( 'aria-pressed', x === b ? 'true' : 'false' ); } );
					if ( opts.onDevice ) { opts.onDevice( d ); }
				} );
				devices.appendChild( b );
			} );
			var bar = el( 'div', { class: 'sct__bar' }, [
				el( 'label', { for: lenId, class: 'sct__label', text: i18n.length } ), ui.len,
				opts.onDevice ? devices : null
			] );

			// Playhead scrubber (a real range input: keyboard, touch and screen reader friendly).
			ui.scrub = el( 'input', { type: 'range', min: 0, max: 100, step: 1, value: pct( state.progress ), class: 'sct__scrub', 'aria-label': i18n.position } );
			ui.scrubOut = el( 'output', { class: 'sct__scrub-out', text: pct( state.progress ) + '%' } );
			ui.scrub.addEventListener( 'input', function () { seek( Number( ui.scrub.value ) / 100, true ); } );
			var scrubRow = el( 'div', { class: 'sct__scrubrow' }, [ el( 'span', { class: 'sct__label', text: i18n.playhead } ), ui.scrub, ui.scrubOut ] );

			ui.hint = el( 'p', { class: 'sct__hint', text: i18n.hint } );
			ui.ruler = el( 'div', { class: 'sct__ruler', 'aria-hidden': 'true' } );
			[ 0, 25, 50, 75, 100 ].forEach( function ( t ) { ui.ruler.appendChild( el( 'span', { style: 'left:' + t + '%', text: t + '%' } ) ); } );
			ui.density = el( 'div', { class: 'sct__density', 'aria-hidden': 'true', title: i18n.overlap } );
			ui.rows = el( 'ol', { class: 'sct__rows' } );
			ui.playhead = el( 'div', { class: 'sct__playhead', 'aria-hidden': 'true' } );
			ui.lanes = el( 'div', { class: 'sct__lanes' }, [ ui.rows, ui.playhead ] );
			ui.summary = el( 'p', { class: 'sct__summary' } );
			ui.detail = el( 'div', { class: 'sct__detail' } );

			ui.lanes.addEventListener( 'pointerdown', function ( e ) {
				// Clicking empty track space moves the playhead there.
				if ( e.target.closest( '.sct__piece, .sct__h, button, input' ) ) { return; }
				var tr = e.target.closest( '.sct__track' );
				if ( ! tr ) { return; }
				var r = tr.getBoundingClientRect();
				seek( clamp( ( e.clientX - r.left ) / r.width, 0, 1 ), true );
			} );

			ui.root.appendChild( bar );
			ui.root.appendChild( scrubRow );
			ui.root.appendChild( ui.hint );
			ui.root.appendChild( el( 'div', { class: 'sct__head' }, [ el( 'div', { class: 'sct__names-gap' } ), el( 'div', { class: 'sct__axis' }, [ ui.ruler, ui.density ] ) ] ) );
			ui.root.appendChild( ui.lanes );
			ui.root.appendChild( ui.summary );
			ui.root.appendChild( ui.detail );
			ui.root.appendChild( live );
			host.appendChild( ui.root );
			render();
		}

		// ----------------------------------------------------------------- render.
		function render() {
			ui.rows.innerHTML = '';
			if ( ! state.layers.length ) {
				ui.rows.appendChild( el( 'li', { class: 'sct__empty', text: i18n.empty } ) );
			}
			var map = overlap();
			state.layers.forEach( function ( l, i ) { ui.rows.appendChild( row( l, i, map ) ); } );
			paintDensity( map );
			paintSummary( map );
			paintDetail();
			paintPlayhead();
		}

		function row( l, i, map ) {
			var sel = i === state.selected;
			var overlapping = ! l.hidden && ( function () {
				for ( var s = Math.floor( l.from * 100 ); s < Math.ceil( end( l ) * 100 ); s++ ) { if ( map.counts[ s ] > 1 ) { return true; } }
				return false;
			}() );
			var li = el( 'li', { class: 'sct__row' + ( sel ? ' is-selected' : '' ) + ( l.hidden ? ' is-hidden' : '' ), 'data-index': i } );

			var name = el( 'button', { type: 'button', class: 'sct__name', 'aria-pressed': sel ? 'true' : 'false', text: title( l, i ) } );
			name.addEventListener( 'click', function () { select( i, true ); } );

			var tools = el( 'span', { class: 'sct__tools' } );
			tools.appendChild( tool( l.hidden ? i18n.show : i18n.hide, l.hidden ? '○' : '●', function () { emit( { kind: 'hidden', index: i, hidden: ! l.hidden }, true ); }, { 'aria-pressed': l.hidden ? 'false' : 'true', 'data-act': 'visible' } ) );
			tools.appendChild( tool( i18n.up, '↑', function () { if ( i > 0 ) { emit( { kind: 'move', index: i, to: i - 1 }, true ); } }, { 'data-act': 'up', disabled: i === 0 } ) );
			tools.appendChild( tool( i18n.down, '↓', function () { if ( i < state.layers.length - 1 ) { emit( { kind: 'move', index: i, to: i + 1 }, true ); } }, { 'data-act': 'down', disabled: i === state.layers.length - 1 } ) );
			tools.appendChild( tool( i18n.duplicate, '⧉', function () { emit( { kind: 'duplicate', index: i }, true ); }, { 'data-act': 'duplicate' } ) );
			tools.appendChild( tool( i18n.remove, '✕', function () { emit( { kind: 'delete', index: i }, true ); }, { 'data-act': 'delete' } ) );

			var left = el( 'div', { class: 'sct__left' }, [ name, tools ] );

			var piece = el( 'div', {
				class: 'sct__piece sct__piece--' + l.type + ( overlapping ? ' is-overlap' : '' ) + ( l.to === null ? ' is-open' : '' ),
				style: 'left:' + ( l.from * 100 ) + '%;width:' + ( ( end( l ) - l.from ) * 100 ) + '%',
				title: title( l, i ) + ': ' + pct( l.from ) + '% → ' + ( l.to === null ? i18n.stays.toLowerCase() : pct( l.to ) + '%' )
			} );
			var h1 = handle( i, 'from' );
			var h2 = handle( i, 'to' );
			piece.appendChild( h1 );
			piece.appendChild( h2 );
			piece.addEventListener( 'pointerdown', function ( e ) { if ( e.target === piece ) { select( i, false, true ); startDrag( e, i, 'move', piece ); } } );
			var track = el( 'div', { class: 'sct__track' }, [ piece ] );
			li.appendChild( left );
			li.appendChild( track );
			return li;
		}

		function tool( label, glyph, fn, extra ) {
			var attrs = Object.assign( { type: 'button', class: 'sct__btn sct__tool', 'aria-label': label, title: label }, extra || {} );
			var b = el( 'button', attrs, [ el( 'span', { 'aria-hidden': 'true', text: glyph } ) ] );
			b.addEventListener( 'click', function ( e ) { e.stopPropagation(); fn(); } );
			return b;
		}

		function handle( i, which ) {
			var l = state.layers[ i ];
			var isFrom = which === 'from';
			var val = isFrom ? l.from : end( l );
			var h = el( 'div', {
				class: 'sct__h sct__h--' + which,
				role: 'slider',
				tabindex: '0',
				'aria-label': ( isFrom ? i18n.startHandle : i18n.endHandle ) + ': ' + title( l, i ),
				'aria-valuemin': isFrom ? 0 : pct( l.from ) + 2,
				'aria-valuemax': isFrom ? pct( end( l ) ) - 2 : 100,
				'aria-valuenow': pct( val ),
				'aria-valuetext': ( ! isFrom && l.to === null ) ? i18n.stays : pct( val ) + '%',
				'data-handle': which
			} );
			h.addEventListener( 'pointerdown', function ( e ) { e.stopPropagation(); select( i, false, true ); startDrag( e, i, which, h ); } );
			h.addEventListener( 'focus', function () { if ( state.selected !== i ) { select( i, false, true ); } } );
			h.addEventListener( 'keydown', function ( e ) {
				var step = e.shiftKey ? 0.05 : 0.01;
				var d = 0;
				if ( e.key === 'ArrowRight' || e.key === 'ArrowUp' ) { d = step; }
				else if ( e.key === 'ArrowLeft' || e.key === 'ArrowDown' ) { d = -step; }
				else if ( e.key === 'PageUp' ) { d = 0.1; }
				else if ( e.key === 'PageDown' ) { d = -0.1; }
				else if ( e.key === 'Home' ) { d = -1; }
				else if ( e.key === 'End' ) { d = 1; }
				else { return; }
				e.preventDefault();
				var cur = state.layers[ i ];
				var next = { from: cur.from, to: cur.to };
				if ( isFrom ) { next.from = clamp( frac( ( cur.from + d ) * 100 ), 0, Math.min( MAX_FROM, end( cur ) - MIN_GAP ) ); }
				else {
					var t = clamp( frac( ( end( cur ) + d ) * 100 ), cur.from + MIN_GAP, 1 );
					next.to = t >= 1 ? null : t;
				}
				apply( i, next, true );
				seek( isFrom ? next.from : ( next.to === null ? 1 : next.to ), true );
				// Re-focus the same handle after the re-render so keyboard users keep their place.
				var again = ui.rows.querySelector( '[data-index="' + i + '"] [data-handle="' + which + '"]' );
				if ( again ) { again.focus(); }
				say( ( isFrom ? i18n.startHandle : i18n.endHandle ) + ' ' + ( ( ! isFrom && next.to === null ) ? i18n.stays : pct( isFrom ? next.from : next.to ) + '%' ) );
			} );
			return h;
		}

		function paintDensity( map ) {
			ui.density.innerHTML = '';
			if ( map.max < 2 ) { return; }
			var s = 0;
			while ( s < 100 ) {
				var c = map.counts[ s ];
				var e = s;
				while ( e < 100 && map.counts[ e ] === c ) { e++; }
				if ( c > 1 ) {
					ui.density.appendChild( el( 'i', { style: 'left:' + s + '%;width:' + ( e - s ) + '%;opacity:' + Math.min( 1, 0.35 + 0.2 * ( c - 1 ) ), text: '' } ) );
				}
				s = e;
			}
		}

		function paintSummary( map ) {
			ui.summary.textContent = map.max < 2 ? i18n.noOverlap : fmt( i18n.overlapSummary, [ map.first + '%', ( map.last + 1 ) + '%', map.max ] );
		}

		function paintPlayhead() {
			ui.playhead.style.left = 'calc(var(--sct-name-w) + ( 100% - var(--sct-name-w) ) * ' + state.progress + ')';
			ui.scrub.value = pct( state.progress );
			ui.scrubOut.textContent = pct( state.progress ) + '%';
		}

		function paintDetail() {
			ui.detail.innerHTML = '';
			var i = state.selected;
			var l = state.layers[ i ];
			if ( ! l ) { return; }
			var id = uid + '-d';
			var nameIn = el( 'input', { id: id + 'n', type: 'text', class: 'sct__text', value: l.name, maxlength: 60, placeholder: l.label || ( i18n.piece + ' ' + ( i + 1 ) ) } );
			nameIn.addEventListener( 'change', function () { emit( { kind: 'name', index: i, name: nameIn.value.replace( /[<>]/g, '' ).trim() }, true ); } );
			var fromIn = el( 'input', { id: id + 'f', type: 'number', class: 'sct__num', min: 0, max: pct( MAX_FROM ), step: 1, value: pct( l.from ) } );
			var toIn = el( 'input', { id: id + 't', type: 'number', class: 'sct__num', min: 2, max: 100, step: 1, value: pct( end( l ) ), disabled: l.to === null } );
			var stays = el( 'input', { id: id + 's', type: 'checkbox', checked: l.to === null } );
			function commit() {
				var f = clamp( frac( Number( fromIn.value ) || 0 ), 0, MAX_FROM );
				var t = stays.checked ? null : clamp( frac( Number( toIn.value ) || 100 ), f + MIN_GAP, 1 );
				if ( t !== null && t >= 1 ) { t = null; }
				apply( i, { from: f, to: t }, true );
				seek( f, true );
			}
			fromIn.addEventListener( 'change', commit );
			toIn.addEventListener( 'change', commit );
			stays.addEventListener( 'change', function () { toIn.disabled = stays.checked; commit(); } );
			var reset = el( 'button', { type: 'button', class: 'sct__btn', 'data-act': 'reset', text: i18n.reset } );
			reset.addEventListener( 'click', function () {
				apply( i, { from: autoFrom( i ), to: null }, true );
				emit( { kind: 'reset', index: i }, true );
				say( i18n.reset );
			} );
			ui.detail.appendChild( el( 'div', { class: 'sct__field' }, [ el( 'label', { for: id + 'n', text: i18n.name } ), nameIn ] ) );
			ui.detail.appendChild( el( 'div', { class: 'sct__field' }, [ el( 'label', { for: id + 'f', text: i18n.appears } ), fromIn ] ) );
			ui.detail.appendChild( el( 'div', { class: 'sct__field' }, [ el( 'label', { for: id + 't', text: i18n.gone } ), toIn, el( 'label', { class: 'sct__check', for: id + 's' }, [ stays, el( 'span', { text: ' ' + i18n.stays } ) ] ) ] ) );
			ui.detail.appendChild( el( 'div', { class: 'sct__field' }, [ reset ] ) );
		}

		// ------------------------------------------------------------ interaction.
		function select( i, announce, keepFocus ) {
			if ( i === state.selected && ! announce ) { return; }
			state.selected = i;
			if ( opts.onSelect ) { opts.onSelect( i ); }
			if ( ! keepFocus ) { render(); }
			else {
				ui.rows.querySelectorAll( '.sct__row' ).forEach( function ( r ) { r.classList.toggle( 'is-selected', Number( r.getAttribute( 'data-index' ) ) === i ); } );
				paintDetail();
			}
		}

		function seek( p, notify ) {
			state.progress = clamp( p, 0, 1 );
			paintPlayhead();
			if ( notify && opts.onSeek ) { opts.onSeek( state.progress ); }
		}

		function emit( change, final ) {
			if ( opts.onChange ) { opts.onChange( change, final !== false ); }
		}

		/* Apply a timing change to local state, redraw and tell the host. */
		function apply( i, next, final ) {
			var l = state.layers[ i ];
			l.from = next.from;
			l.to = next.to;
			if ( final ) { render(); }
			emit( { kind: 'timing', index: i, from: l.from, to: l.to }, final );
		}

		function startDrag( e, i, which, node ) {
			if ( e.button !== undefined && e.button !== 0 ) { return; }
			var track = node.closest( '.sct__track' );
			var rect = track.getBoundingClientRect();
			var l = state.layers[ i ];
			drag = { i: i, which: which, rect: rect, start: { from: l.from, to: l.to }, x0: e.clientX, piece: node.closest( '.sct__piece' ), moved: false };
			try { node.setPointerCapture( e.pointerId ); } catch ( err ) { /* not capturable */ }
			e.preventDefault();
			var move = function ( ev ) {
				var dx = ( ev.clientX - drag.x0 ) / drag.rect.width;
				var from = drag.start.from;
				var to = drag.start.to === null ? 1 : drag.start.to;
				if ( drag.which === 'from' ) { from = clamp( frac( ( drag.start.from + dx ) * 100 ), 0, Math.min( MAX_FROM, to - MIN_GAP ) ); }
				else if ( drag.which === 'to' ) { to = clamp( frac( ( to + dx ) * 100 ), from + MIN_GAP, 1 ); }
				else {
					var w = to - from;
					from = clamp( frac( ( from + dx ) * 100 ), 0, Math.min( MAX_FROM, 1 - w ) );
					to = Math.min( 1, from + w );
				}
				var openEnd = drag.start.to === null && drag.which === 'move' ? ( to >= 1 ) : to >= 1;
				l.from = from;
				l.to = openEnd ? null : to;
				drag.moved = true;
				drag.piece.style.left = ( from * 100 ) + '%';
				drag.piece.style.width = ( ( to - from ) * 100 ) + '%';
				seek( drag.which === 'to' ? to : from, true );
				emit( { kind: 'timing', index: i, from: l.from, to: l.to }, false );
			};
			var up = function () {
				node.removeEventListener( 'pointermove', move );
				node.removeEventListener( 'pointerup', up );
				node.removeEventListener( 'pointercancel', up );
				var d = drag;
				drag = null;
				if ( d && d.moved ) {
					render();
					emit( { kind: 'timing', index: i, from: l.from, to: l.to }, true );
					say( title( l, i ) + ': ' + pct( l.from ) + '% → ' + ( l.to === null ? i18n.stays : pct( l.to ) + '%' ) );
				}
			};
			node.addEventListener( 'pointermove', move );
			node.addEventListener( 'pointerup', up );
			node.addEventListener( 'pointercancel', up );
		}

		// ------------------------------------------------------------------- API.
		var api = {
			update: function ( next ) {
				if ( dead || drag ) { return; }
				if ( next.layers ) {
					state.layers = next.layers.map( normalise );
					if ( state.selected >= state.layers.length ) { state.selected = Math.max( 0, state.layers.length - 1 ); }
				}
				if ( next.device && next.device !== state.device ) {
					state.device = next.device;
					Array.prototype.forEach.call( host.querySelectorAll( '.sct__device' ), function ( x ) { x.setAttribute( 'aria-pressed', x.getAttribute( 'data-device' ) === next.device ? 'true' : 'false' ); } );
				}
				if ( typeof next.span === 'number' ) { state.span = next.span; ui.len.value = next.span; }
				if ( typeof next.selected === 'number' ) { state.selected = clamp( next.selected, 0, Math.max( 0, state.layers.length - 1 ) ); }
				var active = document.activeElement;
				var keep = active && ui.root.contains( active ) && active.closest( '.sct__row' ) ? { i: active.closest( '.sct__row' ).getAttribute( 'data-index' ), h: active.getAttribute( 'data-handle' ), act: active.getAttribute( 'data-act' ) } : null;
				render();
				if ( keep ) {
					var sel = '[data-index="' + keep.i + '"] ' + ( keep.h ? '[data-handle="' + keep.h + '"]' : ( keep.act ? '[data-act="' + keep.act + '"]' : '.sct__name' ) );
					var again = ui.rows.querySelector( sel );
					if ( again ) { again.focus(); }
				}
			},
			setProgress: function ( p ) { seek( p, false ); },
			getProgress: function () { return state.progress; },
			getSelected: function () { return state.selected; },
			destroy: function () { dead = true; host.innerHTML = ''; host.classList.remove( 'sct' ); }
		};

		build();
		return api;
	}

	root.ScrollCraftTimeline = { create: create, autoFrom: autoFrom, version: 1 };
}( typeof window !== 'undefined' ? window : this ) );
