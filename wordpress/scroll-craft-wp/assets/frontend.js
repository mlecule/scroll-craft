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
 *
 * 0.4.0: sections mount lazily (the engine reserves their height first, so
 * nothing shifts), responsive scroll lengths follow matchMedia change events
 * instead of a resize timer, and the optional "Pause animation" switch drives
 * ScrollCraft.setMotion.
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
		var pin = root.querySelector( '[data-sc-act="pin"],[data-sc-act="pan"]' );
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
		if ( root && root.__scLazy && typeof root.__scLazy.destroy === 'function' ) {
			try { root.__scLazy.destroy(); } catch ( e ) { /* already gone */ }
		}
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
		// Engine 1.0 cleans up after itself and can prune on demand.
		if ( typeof SC.prune === 'function' ) { return SC.prune(); }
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

	/*
	 * Responsive scroll length. A breakpoint is a media query, so the browser tells
	 * us exactly when it is crossed: no resize listener, no timer, no polling. The
	 * section is not torn down and re-mounted; the engine re-reads the new length
	 * (api.refresh) or, for a section that has not mounted yet, the reserved height
	 * is updated.
	 */
	var lastDevice = new WeakMap();
	function onDeviceChange( roots ) {
		roots.forEach( function ( r ) {
			if ( ! r.hasAttribute( 'data-sc-span-tablet' ) ) { return; }
			var d = deviceOf( r );
			if ( lastDevice.get( r ) === d ) { return; }
			lastDevice.set( r, d );
			if ( ! applySpan( r ) ) { return; }
			var act = r.querySelector( '[data-sc-act="pin"],[data-sc-act="pan"]' );
			if ( r.__scApi && ! r.__scApi.dead && typeof r.__scApi.refresh === 'function' ) {
				r.__scApi.refresh();
			} else if ( act ) {
				act.style.height = ( parseFloat( act.getAttribute( 'data-sc-span' ) ) * 100 ) + 'vh';
			}
		} );
	}
	function watchBreakpoints( roots ) {
		var queries = {};
		roots.forEach( function ( r ) {
			if ( ! r.hasAttribute( 'data-sc-span-tablet' ) ) { return; }
			lastDevice.set( r, deviceOf( r ) );
			[ 'data-sc-bp-mobile', 'data-sc-bp-tablet' ].forEach( function ( a ) {
				var px = parseInt( r.getAttribute( a ), 10 ) || 0;
				if ( px ) { queries[ '(max-width: ' + px + 'px)' ] = true; }
			} );
		} );
		var handler = function () { onDeviceChange( roots ); };
		Object.keys( queries ).forEach( function ( q ) {
			var mq = window.matchMedia( q );
			if ( mq.addEventListener ) { mq.addEventListener( 'change', handler ); } else if ( mq.addListener ) { mq.addListener( handler ); }
		} );
	}

	/*
	 * The optional "Pause animation" switch. State lives in sessionStorage (this
	 * tab only, no cookie, nothing sent anywhere) so it survives a page change.
	 */
	var MOTION_KEY = 'scroll-craft-motion';
	function motionOff() {
		try { return window.sessionStorage.getItem( MOTION_KEY ) === 'off'; } catch ( e ) { return false; }
	}
	function syncMotionButtons( off ) {
		Array.prototype.forEach.call( document.querySelectorAll( '[data-sc-motion-toggle]' ), function ( b ) {
			b.setAttribute( 'aria-pressed', off ? 'true' : 'false' );
			b.textContent = b.getAttribute( off ? 'data-label-on' : 'data-label-off' ) || b.textContent;
		} );
	}
	function initMotionControl() {
		var SC = engine();
		if ( ! SC || typeof SC.setMotion !== 'function' ) { return; }
		if ( motionOff() ) { SC.setMotion( 'off' ); }
		syncMotionButtons( motionOff() );
		document.addEventListener( 'click', function ( e ) {
			var b = e.target && e.target.closest ? e.target.closest( '[data-sc-motion-toggle]' ) : null;
			if ( ! b ) { return; }
			var off = b.getAttribute( 'aria-pressed' ) !== 'true';
			SC.setMotion( off ? 'off' : 'auto' );
			try { window.sessionStorage.setItem( MOTION_KEY, off ? 'off' : 'auto' ); } catch ( err ) { /* storage blocked: the switch still works for this page */ }
			syncMotionButtons( off );
		} );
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
		// One broken section must not stop the others from mounting. Each mounts when it is
		// near the viewport (the engine reserves its height first, so the page does not move).
		auto.forEach( function ( root ) {
			try {
				applySpan( root );
				if ( typeof SC.mountLazy === 'function' ) { SC.mountLazy( root ); } else { mountTracked( root ); }
			} catch ( e ) {
				if ( window.console && console.error ) { console.error( 'ScrollCraft: a section failed to mount and was left as plain content.', e ); }
			}
		} );
		watchBreakpoints( auto );
		initMotionControl();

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
