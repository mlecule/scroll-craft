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
 *    the section from pinning.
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

	function setup( root, editMode ) {
		var api = sc();
		if ( ! api ) { return; }
		// A widget re-render replaces the DOM, so instances of the old DOM are now orphans.
		api.pruneDetached();
		if ( ! editMode || root.getAttribute( 'data-sc-live' ) === 'yes' ) {
			api.mount( root );
		}
		if ( editMode ) { diagnose( root ); }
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
		ef.hooks.addAction( WIDGET, function ( $scope ) {
			var root = $scope && $scope[ 0 ] && $scope[ 0 ].querySelector( '.sc-root' );
			if ( root ) { setup( root, editMode ); }
		} );
		if ( editMode ) { watchEditor(); }
	} );
}( window.jQuery ) );
