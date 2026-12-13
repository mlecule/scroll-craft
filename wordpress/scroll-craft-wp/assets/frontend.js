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
 */
( function () {
	'use strict';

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

	function init() {
		var SC = window.ScrollCraft;
		if ( ! SC || typeof SC.mountAll !== 'function' ) { return; }
		try { SC.mountAll(); } catch ( e ) { /* sections stay as plain content */ }

		var cfg = window.ScrollCraftWP;
		if ( ! cfg || ! cfg.diagnostics || typeof SC.diagnose !== 'function' ) { return; }
		var sections = document.querySelectorAll( '.scroll-craft' );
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
