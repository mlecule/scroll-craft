/**
 * Scroll Craft: front-end start-up.
 *
 * Mounts every section on the page with the shared engine. Everything here is
 * defensive: if the engine is missing or a section fails, the server-rendered
 * content simply stays as plain, readable HTML.
 *
 * People who can edit the page also get a visible notice when the theme or page
 * builder is clipping scrolling (the one thing that stops a pinned section from
 * pinning). Visitors never see it.
 *
 * Also exposes a small API (window.ScrollCraftWP) that the Elementor handler
 * uses to mount, remount and clean up sections inside the editor.
 *
 * Sections marked data-sc-manual are left alone here: the Elementor editor
 * decides when (and whether) to animate them.
 */
( function () {
	'use strict';

	var cfg = window.ScrollCraftWP = window.ScrollCraftWP || {};

	function describe( el ) {
		var s = el.tagName.toLowerCase();
		if ( el.id ) { s += '#' + el.id; }
		if ( typeof el.className === 'string' && el.className.trim() ) {
			s += '.' + el.className.trim().split( /\s+/ ).slice( 0, 3 ).join( '.' );
		}
		return s;
	}

	function notice( section, text, dismissLabel ) {
		var box = document.createElement( 'div' );
		box.className = 'scroll-craft__notice';
		box.setAttribute( 'role', 'status' );
		var p = document.createElement( 'span' );
		p.textContent = text;
		var b = document.createElement( 'button' );
		b.type = 'button';
		b.textContent = dismissLabel;
		b.addEventListener( 'click', function () { box.remove(); } );
		box.appendChild( p );
		box.appendChild( b );
		section.insertBefore( box, section.firstChild );
	}

	/* Which device class the window is in, from the breakpoints the widget printed. */
	function deviceOf( root ) {
		var w = window.innerWidth;
		var m = parseInt( root.getAttribute( 'data-sc-bp-mobile' ), 10 ) || 0;
		var t = parseInt( root.getAttribute( 'data-sc-bp-tablet' ), 10 ) || 0;
		if ( m && w <= m ) { return 'mobile'; }
		if ( t && w <= t ) { return 'tablet'; }
		return 'desktop';
	}

	/* Per-device scroll length: copy the right number onto the element the engine reads. */
	function applySpan( root ) {
		var v = root.getAttribute( 'data-sc-span-' + deviceOf( root ) );
		if ( ! v ) { return false; }
		var pin = root.querySelector( '[data-sc-act="pin"]' );
		if ( ! pin || pin.getAttribute( 'data-sc-span' ) === v ) { return false; }
		pin.setAttribute( 'data-sc-span', v );
		return true;
	}

	function engine() {
		var SC = window.ScrollCraft;
		return SC && typeof SC.mount === 'function' ? SC : null;
	}

	/* Mount one section (idempotent). Returns the instance or null. */
	function mountRoot( root ) {
		var SC = engine();
		if ( ! SC || ! root ) { return null; }
		try {
			applySpan( root );
			return SC.mount( root );
		} catch ( e ) {
			if ( window.console && console.error ) { console.error( 'ScrollCraft: a section failed to mount and was left as plain content.', e ); }
			return null;
		}
	}

	/* Stop one section and release everything it holds. Safe to call twice. */
	function unmountRoot( root ) {
		if ( root && root.__scApi && typeof root.__scApi.destroy === 'function' ) {
			try { root.__scApi.destroy(); } catch ( e ) { /* already gone */ }
		}
	}

	/*
	 * Destroy engine instances whose section is no longer in the page (deleted or
	 * re-rendered by the Elementor editor). Without this every edit would leave a
	 * running instance behind. Returns how many were cleaned up.
	 */
	function pruneDetached() {
		var SC = engine();
		if ( ! SC || ! SC.instances ) { return 0; }
		var n = 0;
		SC.instances.slice().forEach( function ( api ) {
			var el = api && api.__root;
			if ( el && ! el.isConnected ) {
				try { api.destroy(); n++; } catch ( e ) { /* ignore */ }
			}
		} );
		return n;
	}

	/* Mount, remembering the root so detached instances can be found later. */
	function mountTracked( root ) {
		var api = mountRoot( root );
		if ( api ) { api.__root = root; }
		return api;
	}

	/* Re-mount sections whose device class changed (window resized across a breakpoint). */
	var lastDevice = new WeakMap();
	function watchBreakpoints( roots ) {
		var timer = 0;
		roots.forEach( function ( r ) {
			if ( r.hasAttribute( 'data-sc-span-tablet' ) ) { lastDevice.set( r, deviceOf( r ) ); }
		} );
		window.addEventListener( 'resize', function () {
			clearTimeout( timer );
			timer = setTimeout( function () {
				roots.forEach( function ( r ) {
					if ( ! r.hasAttribute( 'data-sc-span-tablet' ) || ! r.__scApi ) { return; }
					var d = deviceOf( r );
					if ( lastDevice.get( r ) === d ) { return; }
					lastDevice.set( r, d );
					if ( applySpan( r ) ) {
						unmountRoot( r );
						mountTracked( r );
					}
				} );
			}, 200 );
		}, { passive: true } );
	}

	cfg.api = {
		deviceOf: deviceOf,
		applySpan: applySpan,
		mount: mountTracked,
		unmount: unmountRoot,
		pruneDetached: pruneDetached,
		describe: describe,
		notice: notice
	};

	function init() {
		var SC = window.ScrollCraft;
		if ( ! SC || typeof SC.mount !== 'function' ) { return; }

		var all = Array.prototype.slice.call( document.querySelectorAll( '.sc-root' ) );
		var auto = all.filter( function ( r ) { return ! r.hasAttribute( 'data-sc-manual' ); } );
		// One broken section must not stop the others from mounting.
		auto.forEach( mountTracked );
		watchBreakpoints( auto );

		if ( ! cfg.diagnostics || typeof SC.diagnose !== 'function' ) { return; }
		var sections = document.querySelectorAll( '.scroll-craft:not([data-sc-manual])' );
		Array.prototype.forEach.call( sections, function ( section ) {
			var issues = [];
			try { issues = SC.diagnose( section ); } catch ( e ) { return; }
			if ( issues.length ) {
				notice( section, cfg.i18n.stickyBlocked.replace( '%s', describe( issues[ 0 ].element ) ), cfg.i18n.dismiss );
			}
		} );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
}() );
