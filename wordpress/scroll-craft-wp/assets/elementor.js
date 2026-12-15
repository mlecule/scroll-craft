/**
 * Scroll Craft: Elementor handler.
 *
 * On the live site the sections are mounted by frontend.js, exactly as for the
 * block and shortcode, so this file does nothing there.
 *
 * In the Elementor editor it:
 *  - leaves the section as readable static content unless "Play the animation
 *    in this editor" is on, so pinned sections never trap scrolling while editing;
 *  - mounts the engine exactly once per rendered widget, and destroys instances
 *    whose widget was re-rendered, deleted or replaced, so refreshes and edits
 *    never stack engine instances;
 *  - tells the editor, in plain words, when a container or theme setting stops
 *    the section from pinning;
 *  - lets the timeline in the panel preview a position with the real engine on one
 *    widget (scrubTo) and always lets the editor return to the static view;
 *  - makes the shown text editable in place (plain text only) and reports each
 *    edit to the panel's undoable command, so the canvas and the list never disagree.
 */
( function ( $ ) {
	'use strict';

	var WIDGET = 'frontend/element_ready/scroll-craft-section.default';

	function sc() { return window.ScrollCraftWP && window.ScrollCraftWP.api; }
	function cfg() { return window.ScrollCraftElementor || { i18n: {} }; }

	/* Pick the most helpful message for whatever is clipping scrolling. */
	function messageFor( el ) {
		var t = cfg().i18n;
		var api = sc();
		if ( el.classList.contains( 'e-con' ) || el.classList.contains( 'e-con-inner' ) ) { return t.container; }
		if ( el.classList.contains( 'elementor-section' ) || el.classList.contains( 'elementor-column' ) ||
			el.classList.contains( 'elementor-container' ) || el.classList.contains( 'elementor-widget-wrap' ) ) { return t.legacy; }
		return ( t.theme || '' ).replace( '%s', api ? api.describe( el ) : el.tagName.toLowerCase() );
	}

	function diagnose( root ) {
		var SC = window.ScrollCraft;
		var old = root.querySelector( ':scope > .scroll-craft__notice--live' );
		var issues = [];
		if ( SC && typeof SC.diagnose === 'function' ) {
			try { issues = SC.diagnose( root ); } catch ( e ) { issues = []; }
		}
		if ( ! issues.length ) {
			if ( old ) { old.remove(); }
			return;
		}
		var text = messageFor( issues[ 0 ].element );
		// Re-checks run after every layout change; only touch the DOM when the message changes,
		// and never bring back a notice the editor dismissed for this same message.
		if ( old && old.firstChild.textContent === text ) { return; }
		if ( ! old && root.__scDismissed === text ) { return; }
		if ( old ) { old.remove(); }
		sc().notice( root, text, cfg().i18n.dismiss );
		var box = root.firstChild;
		box.classList.add( 'scroll-craft__notice--live' );
		box.querySelector( 'button' ).addEventListener( 'click', function () { root.__scDismissed = text; } );
	}

	function widgetId( root ) {
		var w = root.closest( '[data-id]' );
		return w ? w.getAttribute( 'data-id' ) : '';
	}

	/* Mount the real engine on this one section and scroll the preview to progress p (0..1) of its pinned stage. */
	function scrubTo( root, p ) {
		var api = sc();
		if ( ! api ) { return; }
		api.pruneDetached();
		api.mount( root );
		function go() {
			var pin = root.querySelector( '[data-sc-act="pin"]' );
			if ( ! pin ) { return; }
			var top = pin.getBoundingClientRect().top + window.scrollY;
			var travel = Math.max( 0, pin.offsetHeight - window.innerHeight );
			window.scrollTo( 0, Math.round( top + Math.max( 0, Math.min( 1, p ) ) * travel ) );
		}
		// The engine sizes the pinned act on its first layout; measure after that.
		requestAnimationFrame( function () { requestAnimationFrame( go ); } );
	}

	var STYLE_ID = 'scroll-craft-editor-style';
	function injectStyle() {
		if ( document.getElementById( STYLE_ID ) ) { return; }
		var st = document.createElement( 'style' );
		st.id = STYLE_ID;
		st.textContent = '.sc-root [data-sc-selected]{outline:2px dashed #3858e9;outline-offset:4px}.scroll-craft__editor-toggle{position:absolute;top:8px;left:8px;z-index:60;padding:6px 12px;border:0;border-radius:999px;background:#3858e9;color:#fff;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.35)}.scroll-craft__editor-toggle:focus-visible{outline:3px solid #fff;outline-offset:2px}.sc-root [contenteditable]{cursor:text}.sc-root [contenteditable]:focus{outline:2px solid #3858e9;outline-offset:4px}';
		document.head.appendChild( st );
	}

	/* Type directly on the canvas. Plain text only: pasted formatting is dropped, and every commit is one undo step. */
	function enableInline( root ) {
		var parentEl = window.parent && window.parent.elementor;
		var parentE = window.parent && window.parent.$e;
		if ( ! parentEl || ! parentE ) { return; }
		var id = widgetId( root );
		var map = ( root.getAttribute( 'data-sc-map' ) || '' ).split( ',' ).filter( function ( x ) { return x !== ''; } ).map( Number );
		var cues = root.querySelectorAll( '[data-sc-cue]' );
		Array.prototype.forEach.call( cues, function ( cue, k ) {
			var idx = map[ k ];
			if ( idx === undefined ) { return; }
			var target = cue.classList.contains( 'scroll-craft__action' ) ? cue.querySelector( 'a' ) : cue;
			if ( ! target || target.isContentEditable ) { return; }
			var multiline = cue.classList.contains( 'sc-body' );
			var before = '';
			target.setAttribute( 'contenteditable', 'plaintext-only' );
			if ( target.contentEditable !== 'plaintext-only' ) { target.setAttribute( 'contenteditable', 'true' ); }
			target.setAttribute( 'role', 'textbox' );
			target.setAttribute( 'spellcheck', 'true' );
			target.addEventListener( 'click', function ( e ) { e.preventDefault(); } );
			target.addEventListener( 'focus', function () {
				before = target.innerText;
				var bridge = window.parent.ScrollCraftBridge;
				if ( bridge && bridge.views[ id ] ) { bridge.views[ id ].select( idx ); }
			} );
			target.addEventListener( 'keydown', function ( e ) {
				e.stopPropagation(); // typing here must not trigger editor shortcuts (Delete would remove the widget)
				if ( e.key === 'Enter' && ! multiline ) { e.preventDefault(); target.blur(); }
				if ( e.key === 'Escape' ) { target.innerText = before; target.blur(); }
			} );
			target.addEventListener( 'paste', function ( e ) {
				e.preventDefault();
				var text = ( e.clipboardData || window.clipboardData ).getData( 'text/plain' ).replace( /[<>]/g, '' );
				document.execCommand( 'insertText', false, multiline ? text : text.replace( /\s+/g, ' ' ) );
			} );
			target.addEventListener( 'blur', function () {
				var text = target.innerText.replace( /[<>]/g, '' ).replace( /\u00a0/g, ' ' );
				text = multiline ? text.replace( /\n+$/, '' ) : text.replace( /\s+/g, ' ' ).trim();
				if ( text === before.replace( /\n+$/, '' ) || text === '' ) { if ( text === '' ) { target.innerText = before; } return; }
				var container = parentEl.getContainer( id );
				var rep = container && container.repeaters && container.repeaters.layers;
				var row = rep && rep.children && rep.children[ idx ];
				if ( row ) { parentE.run( 'document/elements/settings', { container: row, settings: { layer_text: text } } ); }
			} );
		} );
	}

	/* The preview choice is a preference of the person editing, not of the page, so it is kept in this browser only. */
	var PREF = 'scroll-craft-editor-live';
	function prefLive() { try { return window.localStorage.getItem( PREF ) === '1'; } catch ( e ) { return false; } }
	function setPref( on ) { try { window.localStorage.setItem( PREF, on ? '1' : '0' ); } catch ( e ) { /* private mode: the choice just is not remembered */ } }

	/* Re-render every Scroll Craft widget so each picks up the new preview state. */
	function rerenderAll() {
		var parentEl = window.parent && window.parent.elementor;
		if ( ! parentEl ) { window.location.reload(); return; }
		Array.prototype.forEach.call( document.querySelectorAll( '.sc-root[data-sc-manual]' ), function ( r ) {
			var c = parentEl.getContainer( widgetId( r ) );
			if ( c && c.view && c.view.renderHTML ) { c.view.renderHTML(); } else if ( c && c.render ) { c.render(); }
		} );
	}

	/* A visible, labelled switch on the canvas: easy to find, explains itself, and the way out of a pinned preview. */
	function addToggle( root, live ) {
		var t = cfg().i18n;
		if ( root.querySelector( ':scope > .scroll-craft__editor-toggle' ) ) { return; }
		var b = document.createElement( 'button' );
		b.type = 'button';
		b.className = 'scroll-craft__editor-toggle';
		b.setAttribute( 'title', live ? t.stopHelp : t.playHelp );
		b.textContent = ( live ? '\u25A0 ' : '\u25B6 ' ) + ( live ? t.stop : t.play );
		b.addEventListener( 'click', function ( e ) { e.preventDefault(); e.stopPropagation(); setPref( ! live ); rerenderAll(); } );
		root.insertBefore( b, root.firstChild );
	}

	var escBound = false;
	function bindEscape() {
		if ( escBound ) { return; }
		escBound = true;
		document.addEventListener( 'keydown', function ( e ) {
			if ( e.key === 'Escape' && prefLive() && ! ( e.target && e.target.isContentEditable ) ) { setPref( false ); rerenderAll(); }
		} );
	}

	function setup( root, editMode ) {
		var api = sc();
		if ( ! api ) { return; }
		// A widget re-render replaces the DOM, so instances of the old DOM are now orphans.
		api.pruneDetached();
		var scrub = editMode && window.ScrollCraftWP.scrub;
		var scrubbing = scrub && scrub.id === widgetId( root );
		var live = ! editMode || root.getAttribute( 'data-sc-live' ) === 'yes' || prefLive();
		if ( live ) {
			api.mount( root );
		}
		if ( editMode ) {
			if ( ! live || scrubbing ) { root.classList.add( 'scroll-craft--frame' ); }
			if ( ! scrubbing ) { addToggle( root, live ); }
			bindEscape();
			injectStyle();
			if ( scrubbing ) { scrubTo( root, scrub.p ); }
			else if ( ! live ) { enableInline( root ); }
			diagnose( root );
		}
	}

	function watchEditor() {
		var timer = 0;
		function sweep() {
			var api = sc();
			if ( ! api ) { return; }
			api.pruneDetached();
			Array.prototype.forEach.call( document.querySelectorAll( '.sc-root[data-sc-manual]' ), diagnose );
		}
		// Containers can be changed (Overflow, widths) without re-rendering this widget,
		// so re-check, debounced, whenever the page structure or classes change.
		new MutationObserver( function () {
			clearTimeout( timer );
			timer = setTimeout( sweep, 400 );
		} ).observe( document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [ 'class', 'style' ] } );
	}

	$( window ).on( 'elementor/frontend/init', function () {
		var ef = window.elementorFrontend;
		if ( ! ef || ! ef.hooks ) { return; }
		var editMode = typeof ef.isEditMode === 'function' && ef.isEditMode();
		if ( editMode && sc() ) { sc().scrubTo = scrubTo; }
		ef.hooks.addAction( WIDGET, function ( $scope ) {
			var root = $scope && $scope[ 0 ] && $scope[ 0 ].querySelector( '.sc-root' );
			if ( root ) { setup( root, editMode ); }
		} );
		if ( editMode ) { watchEditor(); }
	} );
}( window.jQuery ) );
